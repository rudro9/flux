import { RtcTransport } from "./transport";
import type { Transport } from "../transfer";

export type Route = "direct" | "relay" | "unknown";
export type PeerRole = "sender" | "receiver";
export interface PeerOptions { iceServers: RTCIceServer[]; relayOnly: boolean; connectTimeoutMs?: number }

/** What the session layer needs from a peer connection (a fake implements this in tests). */
export interface PeerHandle {
  /** Resolves when the DataChannel is open; rejects on timeout or failure. */
  open: Promise<Transport>;
  /** Sender only: begin offering. Call once the receiver is listening. */
  start(): void;
  handleSignal(k: string, d: string): void;
  maxMessageSize(): number;
  route(): Promise<Route>;
  close(): void;
}
export type PeerFactory = (role: PeerRole, send: (k: string, d: string) => void, opts: PeerOptions) => PeerHandle;

/**
 * Sender creates the reliable, ordered DataChannel and the offers; receiver answers.
 * Candidates arriving before the remote description are queued. If the link drops, the sender
 * restarts ICE (up to 3 times) before giving up. relayOnly forces TURN so the peer never sees your IP.
 */
export const createPeer: PeerFactory = (role, send, opts) => {
  const pc = new RTCPeerConnection({ iceServers: opts.iceServers, iceTransportPolicy: opts.relayOnly ? "relay" : "all" });
  let remoteSet = false;
  let restarts = 0;
  let disconnectTimer: ReturnType<typeof setTimeout> | undefined;
  const pending: RTCIceCandidateInit[] = [];
  let resolveOpen!: (t: Transport) => void;
  let rejectOpen!: (e: Error) => void;
  const open = new Promise<Transport>((res, rej) => { resolveOpen = res; rejectOpen = rej; });
  open.catch(() => {});
  const timeout = setTimeout(() => rejectOpen(new Error("connect-timeout")), opts.connectTimeoutMs ?? 25_000);

  const attach = (ch: RTCDataChannel) => {
    ch.bufferedAmountLowThreshold = 256 * 1024;
    if (ch.readyState === "open") { clearTimeout(timeout); resolveOpen(new RtcTransport(ch)); }
    else ch.onopen = () => { clearTimeout(timeout); resolveOpen(new RtcTransport(ch)); };
  };
  if (role === "sender") attach(pc.createDataChannel("flux", { ordered: true }));
  else pc.ondatachannel = (e) => attach(e.channel);

  pc.onicecandidate = (e) => { if (e.candidate) send("candidate", JSON.stringify(e.candidate.toJSON())); };

  const negotiate = async (iceRestart = false) => {
    await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
    send("offer", JSON.stringify(pc.localDescription));
  };

  pc.onconnectionstatechange = () => {
    clearTimeout(disconnectTimer);
    if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
      const wait = pc.connectionState === "failed" ? 0 : 5000;
      disconnectTimer = setTimeout(() => {
        if (role === "sender" && restarts < 3 && pc.connectionState !== "connected" && pc.connectionState !== "closed") {
          restarts += 1;
          void negotiate(true);
        } else if (pc.connectionState === "failed") rejectOpen(new Error("connection-failed"));
      }, wait);
    }
  };

  return {
    open,
    start: () => { if (role === "sender") void negotiate(); },
    handleSignal: (k, d) => {
      void (async () => {
        try {
          if (k === "offer" && role === "receiver") {
            await pc.setRemoteDescription(JSON.parse(d));
            remoteSet = true;
            for (const c of pending.splice(0)) await pc.addIceCandidate(c);
            await pc.setLocalDescription(await pc.createAnswer());
            send("answer", JSON.stringify(pc.localDescription));
          } else if (k === "answer" && role === "sender") {
            await pc.setRemoteDescription(JSON.parse(d));
            remoteSet = true;
            for (const c of pending.splice(0)) await pc.addIceCandidate(c);
          } else if (k === "candidate") {
            const c = JSON.parse(d) as RTCIceCandidateInit;
            if (remoteSet) await pc.addIceCandidate(c); else pending.push(c);
          }
        } catch { rejectOpen(new Error("negotiation-failed")); }
      })();
    },
    maxMessageSize: () => pc.sctp?.maxMessageSize || 16384,
    route: async () => {
      try {
        const stats = await pc.getStats();
        const byId = new Map<string, Record<string, unknown>>();
        stats.forEach((r) => byId.set(r.id, r as unknown as Record<string, unknown>));
        let pair: Record<string, unknown> | undefined;
        byId.forEach((r) => {
          if (r.type === "transport" && typeof r.selectedCandidatePairId === "string") pair = byId.get(r.selectedCandidatePairId);
        });
        pair ??= [...byId.values()].find((r) => r.type === "candidate-pair" && r.nominated && r.state === "succeeded");
        if (!pair) return "unknown";
        const types = [pair.localCandidateId, pair.remoteCandidateId].map((id) => byId.get(String(id))?.candidateType);
        return types.includes("relay") ? "relay" : "direct";
      } catch { return "unknown"; }
    },
    close: () => { clearTimeout(timeout); clearTimeout(disconnectTimer); pc.close(); },
  };
};
