import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";
import { FixedWindow } from "./logic";

/** One instance per (action, hashed IP). In-memory fixed window; resetting on eviction only loosens the limit briefly. */
export class RateLimiter extends DurableObject<Env> {
  private win: FixedWindow | null = null;
  async fetch(request: Request): Promise<Response> {
    const u = new URL(request.url);
    const limit = Math.min(1000, Math.max(1, Number(u.searchParams.get("limit")) || 10));
    const windowMs = Math.min(3_600_000, Math.max(1000, (Number(u.searchParams.get("window")) || 60) * 1000));
    this.win ??= new FixedWindow(limit, windowMs);
    const r = this.win.hit(Date.now());
    return Response.json({ ok: r.ok, retryAfter: Math.ceil(r.retryAfterMs / 1000) });
  }
}
