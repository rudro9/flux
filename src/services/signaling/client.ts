export type Role = "sender" | "receiver";
export interface Welcome { role: Role; state: string; expiresAt: number; peerPresent: boolean; receiverToken?: string }

/** What the session layer needs from signaling (a fake implements this in tests). */
export interface Signaling {
  onPeer: ((present: boolean) => void) | null;
  onSignal: ((k: string, d: string) => void) | null;
  onState: ((s: string) => void) | null;
  onClose: ((code: number, reason: string) => void) | null;
  sendSignal(k: string, d: string): void;
  sendState(s: "connected" | "transferring" | "completed" | "cancelled" | "failed"): void;
  waitForIce(timeoutMs: number): Promise<RTCIceServer[]>;
  close(): void;
}

const FALLBACK_ICE: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];
const wsUrl = (base: string, code: string) => `${base.replace(/^http/, "ws").replace(/\/$/, "")}/api/sessions/${encodeURIComponent(code)}/ws`;

export class SignalingError extends Error {
  constructor(public readonly code: string) { super(code); this.name = "SignalingError"; }
}

export class SignalingClient implements Signaling {
  onPeer: ((present: boolean) => void) | null = null;
  onSignal: ((k: string, d: string) => void) | null = null;
  onState: ((s: string) => void) | null = null;
  onClose: ((code: number, reason: string) => void) | null = null;
  private ice: RTCIceServer[] | null = null;
  private iceWaiters: Array<(s: RTCIceServer[]) => void> = [];

  private constructor(private ws: WebSocket) {}

  /** Creates a temporary session. Keep senderToken in memory only: never in storage or URLs. */
  static async createSession(baseUrl: string): Promise<{ code: string; senderToken: string; sessionId: string; expiresAt: number }> {
    let res: Response;
    try { res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/sessions`, { method: "POST" }); }
    catch { throw new SignalingError("unreachable"); }
    if (!res.ok) throw new SignalingError(res.status === 429 ? "rate-limited" : res.status === 403 ? "forbidden-origin" : "create-failed");
    return res.json();
  }

  /** True if the pairing server answers. Used to show a clear message instead of a confusing failure. */
  static async checkHealth(baseUrl: string): Promise<boolean> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    try { return (await fetch(`${baseUrl.replace(/\/$/, "")}/api/health`, { signal: ctl.signal })).ok; }
    catch { return false; }
    finally { clearTimeout(t); }
  }

  static connect(baseUrl: string, code: string, role: Role, token?: string): Promise<{ client: SignalingClient; welcome: Welcome }> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl(baseUrl, code));
      const client = new SignalingClient(ws);
      let welcomed = false;
      const timer = setTimeout(() => { reject(new SignalingError("timeout")); ws.close(); }, 10_000);
      ws.onopen = () => ws.send(JSON.stringify({ t: "hello", role, token }));
      ws.onmessage = (e) => {
        let m: { t?: string; [k: string]: unknown };
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (!welcomed) {
          if (m.t === "welcome") { welcomed = true; clearTimeout(timer); resolve({ client, welcome: m as unknown as Welcome }); }
          else if (m.t === "error") { clearTimeout(timer); reject(new SignalingError(String(m.code))); }
          return;
        }
        client.dispatch(m);
      };
      ws.onclose = (e) => {
        clearTimeout(timer);
        if (!welcomed) reject(new SignalingError(e.code === 4001 ? "unauthorized" : e.code === 4002 ? "session-full" : e.code === 4005 ? "expired" : e.code === 4004 ? "rate-limited" : "unavailable"));
        else client.onClose?.(e.code, e.reason);
      };
    });
  }

  private dispatch(m: { t?: string; [k: string]: unknown }): void {
    switch (m.t) {
      case "peer": this.onPeer?.(m.present === true); break;
      case "signal": if (typeof m.k === "string" && typeof m.d === "string") this.onSignal?.(m.k, m.d); break;
      case "state": if (typeof m.s === "string") this.onState?.(m.s); break;
      case "ice": this.ice = Array.isArray(m.servers) ? (m.servers as RTCIceServer[]) : FALLBACK_ICE; this.iceWaiters.splice(0).forEach((w) => w(this.ice!)); break;
    }
  }

  sendSignal(k: string, d: string): void { this.ws.send(JSON.stringify({ t: "signal", k, d })); }
  sendState(s: "connected" | "transferring" | "completed" | "cancelled" | "failed"): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "state", s }));
  }
  waitForIce(timeoutMs: number): Promise<RTCIceServer[]> {
    if (this.ice) return Promise.resolve(this.ice);
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(FALLBACK_ICE), timeoutMs);
      this.iceWaiters.push((s) => { clearTimeout(t); resolve(s); });
    });
  }
  close(): void { this.onClose = null; this.ws.close(1000, "done"); }
}
