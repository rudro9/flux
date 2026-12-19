import type { Env } from "./env";
import { generateCode, normalizeCode, resolveOrigin } from "./logic";
export { SessionRoom } from "./room";
export { RateLimiter } from "./limiter";

const sha = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");

function allowedOrigin(request: Request, env: Env): string | null {
  return resolveOrigin(request.headers.get("Origin"), env.ALLOWED_ORIGIN ?? "", new URL(request.url).hostname);
}

function reply(body: unknown, status: number, origin: string | null, extra: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff", ...(origin ? { "access-control-allow-origin": origin, vary: "Origin" } : {}), ...extra },
  });
}

async function limited(env: Env, request: Request, action: string, limit: number, windowSec: number): Promise<number | null> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const stub = env.LIMITERS.get(env.LIMITERS.idFromName(`${action}:${await sha(ip)}`));
  const r = (await (await stub.fetch(`https://limiter/hit?limit=${limit}&window=${windowSec}`)).json()) as { ok: boolean; retryAfter: number };
  return r.ok ? null : r.retryAfter;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: origin ? { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "600", vary: "Origin" } : {} });
    }
    // Health check reveals nothing, so it also answers direct visits (which send no Origin header).
    if (url.pathname === "/api/health" && request.method === "GET") return reply({ ok: true }, 200, origin);
    if (!origin) return reply({ error: "forbidden-origin" }, 403, null);

    if (url.pathname === "/api/sessions" && request.method === "POST") {
      const retry = await limited(env, request, "create", 10, 60);
      if (retry !== null) return reply({ error: "rate-limited" }, 429, origin, { "retry-after": String(retry) });
      for (let i = 0; i < 5; i++) {
        const code = generateCode();
        const res = await env.SESSIONS.get(env.SESSIONS.idFromName(code)).fetch("https://room/init", { method: "POST" });
        if (res.status === 201) return reply({ code, ...((await res.json()) as object) }, 201, origin);
        if (res.status !== 409) break;
      }
      return reply({ error: "unavailable" }, 503, origin);
    }

    const m = url.pathname.match(/^\/api\/sessions\/([^/]+)\/ws$/);
    if (m && request.headers.get("Upgrade") === "websocket") {
      const retry = await limited(env, request, "join", 20, 60); // pairing brute-force protection
      if (retry !== null) return reply({ error: "rate-limited" }, 429, origin, { "retry-after": String(retry) });
      const code = normalizeCode(decodeURIComponent(m[1]));
      if (!code) return reply({ error: "bad-code" }, 400, origin);
      const target = new URL(request.url);
      target.pathname = "/ws";
      return env.SESSIONS.get(env.SESSIONS.idFromName(code)).fetch(new Request(target, request));
    }
    return reply({ error: "not-found" }, 404, origin);
  },
} satisfies ExportedHandler<Env>;
