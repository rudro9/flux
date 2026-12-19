/**
 * Pure session logic (no Cloudflare APIs) so it can be unit-tested in Node.
 * The Durable Object (room.ts) only wires sockets and storage around these functions.
 * The server never sees file data, encryption keys or file names: it relays opaque {k, d} blobs.
 */
export type Role = "sender" | "receiver";
export type SessionState =
  | "waiting" | "receiver-connected" | "connected" | "transferring"
  | "completed" | "cancelled" | "failed" | "expired" | "destroyed";
export type ClientState = "connected" | "transferring" | "completed" | "cancelled" | "failed";

export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 symbols, no I/O/0/1
export const CODE_LENGTH = 8; // 40 bits, protected by rate limits and a short lifetime
export const MAX_MESSAGE_BYTES = 16 * 1024;
export const MAX_SIGNAL_DATA = 8192;
export const CLOSE = { ENDED: 1000, UNAUTHORIZED: 4001, FULL: 4002, BAD_MESSAGE: 4003, RATE_LIMITED: 4004, EXPIRED: 4005, TIMEOUT: 4006, REPLACED: 4007 } as const;

const NEXT: Record<SessionState, SessionState[]> = {
  waiting: ["receiver-connected", "cancelled", "failed", "expired"],
  "receiver-connected": ["connected", "cancelled", "failed", "expired"],
  connected: ["transferring", "cancelled", "failed", "expired"],
  transferring: ["completed", "cancelled", "failed", "expired"],
  completed: ["destroyed"], cancelled: ["destroyed"], failed: ["destroyed"], expired: ["destroyed"], destroyed: [],
};
export const canTransition = (from: SessionState, to: SessionState) => NEXT[from].includes(to);
export const isTerminal = (s: SessionState) => s === "completed" || s === "cancelled" || s === "failed" || s === "expired" || s === "destroyed";
export const otherRole = (r: Role): Role => (r === "sender" ? "receiver" : "sender");

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = (): string => b64url(crypto.getRandomValues(new Uint8Array(16)));

export function generateCode(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (x) => CODE_ALPHABET[x & 31]).join("");
}
export function normalizeCode(input: string): string | null {
  const c = String(input).toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : null;
}
export async function hashToken(t: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  return Array.from(d, (x) => x.toString(16).padStart(2, "0")).join("");
}

/** Only token HASHES are stored, never the tokens themselves. */
export interface SessionRecord {
  sessionId: string; state: SessionState; senderTokenHash: string; receiverTokenHash: string | null; createdAt: number; expiresAt: number;
}
export async function createRecord(now: number, ttlMs: number): Promise<{ record: SessionRecord; senderToken: string }> {
  const senderToken = randomToken();
  return {
    senderToken,
    record: {
      sessionId: randomToken(), state: "waiting", senderTokenHash: await hashToken(senderToken),
      receiverTokenHash: null, createdAt: now, expiresAt: now + ttlMs,
    },
  };
}

export type ClientMsg =
  | { t: "hello"; role: Role; token?: string }
  | { t: "signal"; k: string; d: string }
  | { t: "state"; s: ClientState }
  | { t: "ping" };

export type ServerMsg =
  | { t: "welcome"; role: Role; state: SessionState; expiresAt: number; peerPresent: boolean; receiverToken?: string }
  | { t: "peer"; present: boolean }
  | { t: "signal"; k: string; d: string }
  | { t: "state"; s: SessionState }
  | { t: "ice"; servers: unknown[] }
  | { t: "error"; code: string }
  | { t: "pong" };

const CLIENT_STATES = ["connected", "transferring", "completed", "cancelled", "failed"];

/** Strict validation of untrusted input. Returns null for anything malformed. */
export function parseClientMessage(text: string): ClientMsg | null {
  if (text.length > MAX_MESSAGE_BYTES) return null;
  let m: unknown;
  try { m = JSON.parse(text); } catch { return null; }
  if (typeof m !== "object" || m === null || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case "hello":
      if (o.role !== "sender" && o.role !== "receiver") return null;
      if (o.token !== undefined && (typeof o.token !== "string" || !/^[A-Za-z0-9_-]{16,64}$/.test(o.token))) return null;
      return { t: "hello", role: o.role, token: o.token as string | undefined };
    case "signal":
      if (typeof o.k !== "string" || !/^[a-z0-9-]{1,32}$/.test(o.k)) return null;
      if (typeof o.d !== "string" || o.d.length > MAX_SIGNAL_DATA) return null;
      return { t: "signal", k: o.k, d: o.d };
    case "state":
      return typeof o.s === "string" && CLIENT_STATES.includes(o.s) ? { t: "state", s: o.s as ClientState } : null;
    case "ping": return { t: "ping" };
    default: return null;
  }
}

export type AuthResult =
  | { ok: true; role: Role; record: SessionRecord; receiverToken?: string }
  | { ok: false; close: number; code: string };

/** First message on a socket. The first receiver claims the single receiver slot and gets a reconnect token. */
export async function authenticate(rec: SessionRecord, hello: { role: Role; token?: string }, now: number): Promise<AuthResult> {
  if (isTerminal(rec.state) || now >= rec.expiresAt) return { ok: false, close: CLOSE.EXPIRED, code: "expired" };
  const hash = hello.token ? await hashToken(hello.token) : null;
  if (hello.role === "sender") {
    return hash !== null && hash === rec.senderTokenHash
      ? { ok: true, role: "sender", record: rec }
      : { ok: false, close: CLOSE.UNAUTHORIZED, code: "unauthorized" };
  }
  if (rec.receiverTokenHash === null) {
    if (hello.token) return { ok: false, close: CLOSE.UNAUTHORIZED, code: "unauthorized" };
    const receiverToken = randomToken();
    return { ok: true, role: "receiver", receiverToken, record: { ...rec, receiverTokenHash: await hashToken(receiverToken), state: "receiver-connected" } };
  }
  return hash !== null && hash === rec.receiverTokenHash
    ? { ok: true, role: "receiver", record: rec }
    : { ok: false, close: CLOSE.FULL, code: "session-full" };
}

export type Effect =
  | { type: "send"; to: Role | "both"; msg: ServerMsg }
  | { type: "destroy"; code: number; reason: string };
export interface Result { record: SessionRecord; effects: Effect[] }

export function applyClientMessage(rec: SessionRecord, role: Role, msg: ClientMsg, now: number): Result {
  const err = (code: string): Result => ({ record: rec, effects: [{ type: "send", to: role, msg: { t: "error", code } }] });
  if (now >= rec.expiresAt && !isTerminal(rec.state)) return expire(rec);
  switch (msg.t) {
    case "ping": return { record: rec, effects: [{ type: "send", to: role, msg: { t: "pong" } }] };
    case "signal":
      if (rec.state !== "receiver-connected" && rec.state !== "connected" && rec.state !== "transferring") return err("no-peer");
      return { record: rec, effects: [{ type: "send", to: otherRole(role), msg: { t: "signal", k: msg.k, d: msg.d } }] };
    case "state": {
      const target: SessionState = msg.s;
      if (rec.state === target) return { record: rec, effects: [] };
      if (!canTransition(rec.state, target)) return err("invalid-transition");
      const effects: Effect[] = [{ type: "send", to: "both", msg: { t: "state", s: target } }];
      if (isTerminal(target)) effects.push({ type: "destroy", code: CLOSE.ENDED, reason: target });
      return { record: { ...rec, state: target }, effects };
    }
    default: return err("unexpected-message");
  }
}

export function expire(rec: SessionRecord): Result {
  return {
    record: { ...rec, state: "expired" },
    effects: [{ type: "send", to: "both", msg: { t: "state", s: "expired" } }, { type: "destroy", code: CLOSE.EXPIRED, reason: "expired" }],
  };
}

export class FixedWindow {
  private count = 0;
  private start = 0;
  constructor(private limit: number, private windowMs: number) {}
  hit(now: number): { ok: boolean; retryAfterMs: number } {
    if (now - this.start >= this.windowMs) { this.start = now; this.count = 0; }
    this.count += 1;
    return this.count <= this.limit ? { ok: true, retryAfterMs: 0 } : { ok: false, retryAfterMs: this.start + this.windowMs - now };
  }
}

/**
 * Decides which web origin may call the API (returns the origin to echo, or null to refuse).
 * When the Worker itself runs on localhost (wrangler dev), any localhost/127.0.0.1 port is accepted,
 * so a changed dev port can't silently break pairing. Deployed Workers only accept the configured list.
 */
export function resolveOrigin(origin: string | null, allowed: string, requestHostname: string): string | null {
  const list = allowed.split(",").map((s) => s.trim()).filter(Boolean);
  if (!origin) return list.length === 0 ? "*" : null;
  if (list.includes(origin)) return origin;
  if (requestHostname === "localhost" || requestHostname === "127.0.0.1") {
    try {
      const h = new URL(origin).hostname;
      if (h === "localhost" || h === "127.0.0.1") return origin;
    } catch { /* malformed origin */ }
  }
  return list.length === 0 ? origin : null;
}
