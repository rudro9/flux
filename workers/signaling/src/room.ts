import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env";
import {
  CLOSE, FixedWindow, MAX_MESSAGE_BYTES, applyClientMessage, authenticate, createRecord, expire, isTerminal, otherRole, parseClientMessage,
  type ClientMsg, type Effect, type Result, type Role, type ServerMsg, type SessionRecord,
} from "./logic";

const KEY = "session";
const GRACE_MS = 60_000; // abandoned sessions (no sockets) are removed after this
const FALLBACK_ICE = [{ urls: "stun:stun.cloudflare.com:3478" }];
interface Attachment { role: Role | null }

/** One Durable Object per pairing code. Holds only temporary session metadata; never files, keys or names. */
export class SessionRoom extends DurableObject<Env> {
  private limiters = new WeakMap<WebSocket, FixedWindow>();

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/init" && request.method === "POST") return this.init();
    if (path === "/ws") return this.upgrade(request);
    return new Response("not found", { status: 404 });
  }

  private load = () => this.ctx.storage.get<SessionRecord>(KEY);

  private async init(): Promise<Response> {
    if (await this.load()) return Response.json({ error: "exists" }, { status: 409 });
    const ttl = Math.min(3600, Math.max(60, Number(this.env.SESSION_TTL_SECONDS) || 600));
    const { record, senderToken } = await createRecord(Date.now(), ttl * 1000);
    await this.ctx.storage.put(KEY, record);
    await this.ctx.storage.setAlarm(record.expiresAt);
    return Response.json({ senderToken, sessionId: record.sessionId, expiresAt: record.expiresAt }, { status: 201 });
  }

  private async upgrade(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
    const rec = await this.load();
    if (!rec || isTerminal(rec.state) || Date.now() >= rec.expiresAt) return Response.json({ error: "not-found" }, { status: 404 });
    if (this.ctx.getWebSockets().length >= 6) return Response.json({ error: "busy" }, { status: 429 });
    const pair = new WebSocketPair();
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: null } satisfies Attachment);
    setTimeout(() => {
      try { if (!(server.deserializeAttachment() as Attachment | null)?.role) server.close(CLOSE.TIMEOUT, "hello-timeout"); } catch { /* already closed */ }
    }, 5000);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  private roleOf = (ws: WebSocket) => (ws.deserializeAttachment() as Attachment | null)?.role ?? null;
  private socketFor(role: Role, exclude?: WebSocket): WebSocket | null {
    return this.ctx.getWebSockets().find((s) => s !== exclude && s.readyState === 1 && this.roleOf(s) === role) ?? null;
  }
  private sendTo(ws: WebSocket | null, msg: ServerMsg) { try { ws?.send(JSON.stringify(msg)); } catch { /* socket gone */ } }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    let lim = this.limiters.get(ws);
    if (!lim) { lim = new FixedWindow(300, 60_000); this.limiters.set(ws, lim); }
    if (!lim.hit(Date.now()).ok) return ws.close(CLOSE.RATE_LIMITED, "rate-limited");
    if (typeof message !== "string" || message.length > MAX_MESSAGE_BYTES) return ws.close(CLOSE.BAD_MESSAGE, "bad-message");
    const msg = parseClientMessage(message);
    if (!msg) return ws.close(CLOSE.BAD_MESSAGE, "bad-message");
    const rec = await this.load();
    if (!rec) return ws.close(CLOSE.EXPIRED, "expired");
    const role = this.roleOf(ws);
    if (!role) return this.hello(ws, rec, msg);
    if (msg.t === "hello") return ws.close(CLOSE.BAD_MESSAGE, "bad-message");
    await this.commit(applyClientMessage(rec, role, msg, Date.now()));
  }

  private async hello(ws: WebSocket, rec: SessionRecord, msg: ClientMsg): Promise<void> {
    if (msg.t !== "hello") return ws.close(CLOSE.UNAUTHORIZED, "hello-required");
    const auth = await authenticate(rec, msg, Date.now());
    if (!auth.ok) { this.sendTo(ws, { t: "error", code: auth.code }); return ws.close(auth.close, auth.code); }
    for (const s of this.ctx.getWebSockets()) if (s !== ws && this.roleOf(s) === auth.role) s.close(CLOSE.REPLACED, "replaced");
    ws.serializeAttachment({ role: auth.role } satisfies Attachment);
    if (auth.record !== rec) await this.ctx.storage.put(KEY, auth.record);
    await this.ctx.storage.setAlarm(auth.record.expiresAt);
    const peer = this.socketFor(otherRole(auth.role), ws);
    this.sendTo(ws, { t: "welcome", role: auth.role, state: auth.record.state, expiresAt: auth.record.expiresAt, peerPresent: !!peer, receiverToken: auth.receiverToken });
    this.sendTo(peer, { t: "peer", present: true });
    this.sendTo(ws, { t: "ice", servers: await this.iceServers() });
  }

  private async commit(res: Result): Promise<void> {
    const destroying = res.effects.some((e: Effect) => e.type === "destroy");
    if (!destroying) await this.ctx.storage.put(KEY, res.record);
    for (const e of res.effects) {
      if (e.type === "send") {
        for (const r of e.to === "both" ? (["sender", "receiver"] as Role[]) : [e.to]) this.sendTo(this.socketFor(r), e.msg);
      } else await this.destroy(e.code, e.reason);
    }
  }

  /** Closes sockets and wipes all session data, which also invalidates the pairing code and tokens. */
  private async destroy(code: number, reason: string): Promise<void> {
    for (const s of this.ctx.getWebSockets()) { try { s.close(code, reason); } catch { /* ignore */ } }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async webSocketClose(ws: WebSocket): Promise<void> { await this.onGone(ws); }
  async webSocketError(ws: WebSocket): Promise<void> { await this.onGone(ws); }

  private async onGone(ws: WebSocket): Promise<void> {
    const role = this.roleOf(ws);
    if (!role || this.socketFor(role, ws)) return; // not authenticated, or replaced by a newer socket
    this.sendTo(this.socketFor(otherRole(role), ws), { t: "peer", present: false });
    const rec = await this.load();
    if (rec && !this.socketFor(otherRole(role), ws)) await this.ctx.storage.setAlarm(Math.min(rec.expiresAt, Date.now() + GRACE_MS));
  }

  async alarm(): Promise<void> {
    const rec = await this.load();
    if (!rec) return;
    const anyone = this.ctx.getWebSockets().some((s) => this.roleOf(s));
    if (Date.now() >= rec.expiresAt || !anyone) return this.commit(expire(rec));
    await this.ctx.storage.setAlarm(rec.expiresAt);
  }

  /** Short-lived TURN credentials from Cloudflare, or STUN only if TURN isn't configured. */
  private async iceServers(): Promise<unknown[]> {
    const { TURN_KEY_ID: id, TURN_API_TOKEN: token } = this.env;
    if (!id || !token) return FALLBACK_ICE;
    try {
      const ttl = Math.min(86400, Math.max(300, Number(this.env.TURN_TTL_SECONDS) || 3600));
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
        method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ttl }),
      });
      if (!res.ok) return FALLBACK_ICE;
      const data = (await res.json()) as { iceServers?: unknown };
      return Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : FALLBACK_ICE;
    } catch { return FALLBACK_ICE; }
  }
}
