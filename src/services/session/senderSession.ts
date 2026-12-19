import { SenderHandshake, type SecureChannel } from "../crypto";
import { FileSender, SecureLink, TransferError, chooseChunkSize, type SendableFile } from "../transfer";
import { deferred } from "../transfer/errors";
import type { Signaling } from "../signaling/client";
import type { PeerFactory, PeerHandle } from "../webrtc/peer";
import { b64d, b64e } from "./codec";
import { SessionError, type SessionEvents, type SessionStatus } from "./types";

export interface SenderDeps { signaling: Signaling; createPeer: PeerFactory; files: SendableFile[]; relayOnly?: boolean; events?: SessionEvents }

/**
 * Sender side of a session. Order of events:
 * receiver commits -> sender sends key -> receiver reveals -> both compute the SAS ->
 * (in parallel) WebRTC connects -> user confirms the SAS -> files are offered, encrypted, sent.
 * Nothing is offered to the receiver until the sender's user has confirmed the SAS.
 */
export class SenderSession {
  private hs = new SenderHandshake();
  private channel: SecureChannel | null = null;
  private peer: PeerHandle | null = null;
  private tx: FileSender | null = null;
  private link: SecureLink | null = null;
  private sasDecision = deferred<boolean>();
  private aborted = deferred<never>();
  private queue: Promise<void> = Promise.resolve();
  private finished = false;
  private peerCancelled = false;

  constructor(private d: SenderDeps) {}

  private status(s: SessionStatus, detail?: string) { this.d.events?.onStatus?.(s, detail); }
  confirmSas(match: boolean): void { this.sasDecision.resolve(match); }
  cancel(): void {
    if (this.tx) this.tx.cancel(); else this.aborted.reject(new SessionError("cancelled"));
  }

  async run(): Promise<void> {
    const sig = this.d.signaling;
    this.status("waiting-for-peer");
    try {
      await this.hs.start();
      const ice = await sig.waitForIce(3000);
      this.peer = this.d.createPeer("sender", (k, v) => sig.sendSignal(k, v), { iceServers: ice, relayOnly: !!this.d.relayOnly });
      sig.onSignal = (k, v) => { this.queue = this.queue.then(() => this.onSignal(k, v)).catch(() => this.aborted.reject(new SessionError("handshake-failed"))); };
      sig.onState = (s) => {
        if (s === "cancelled") this.peerCancelled = true;
        if (s === "cancelled" || s === "failed" || s === "expired") this.aborted.reject(new SessionError(s === "cancelled" ? "cancelled" : "peer-failed"));
      };
      sig.onClose = () => { if (!this.finished) this.aborted.reject(new SessionError("signaling-closed")); };

      const [transport, match] = await Promise.race([Promise.all([this.peer.open, this.sasDecision.promise] as const), this.aborted.promise]);
      if (!match) throw new SessionError("sas-mismatch");
      this.status("connecting");
      sig.sendState("connected");
      void this.peer.route().then((r) => this.d.events?.onRoute?.(r));

      this.link = new SecureLink(this.channel!, transport);
      this.tx = new FileSender(this.link, this.d.files, {
        chunkSize: chooseChunkSize(this.peer.maxMessageSize()),
        onProgress: (p) => { this.status("transferring"); this.d.events?.onProgress?.(p); },
      });
      sig.sendState("transferring");
      this.status("awaiting-accept");
      await Promise.race([this.tx.run(), this.aborted.promise]);
      sig.sendState("completed");
      this.finish("completed");
    } catch (e) {
      // A closing connection often races with the peer's "cancelled" notice: give the notice a moment to arrive.
      if (e instanceof TransferError && e.code === "peer-closed") await Promise.race([this.aborted.promise.catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
      const cancelled = this.peerCancelled || (e instanceof SessionError ? e.code === "cancelled" || e.code === "sas-mismatch" : e instanceof TransferError && (e.code === "cancelled" || e.code === "declined"));
      const code = e instanceof Error ? e.message : "failed"; // SessionError/TransferError messages are their codes
      sig.sendState(cancelled ? "cancelled" : "failed");
      this.finish(cancelled ? "cancelled" : "failed", code);
    }
  }

  /** Drops keys, closes the connection and signaling. */
  private finish(s: SessionStatus, detail?: string): void {
    if (this.finished) return;
    this.finished = true;
    this.status(s, detail);
    void (async () => {
      await this.link?.closeGracefully(); // let the final message (Complete/Cancel) leave first
      this.channel?.close(); // drop key references
      this.peer?.close();
      this.d.signaling.close();
    })();
  }

  private async onSignal(k: string, v: string): Promise<void> {
    const sig = this.d.signaling;
    if (k === "commit") {
      sig.sendSignal("pub", b64e(this.hs.receiveCommitment(b64d(v))));
      this.peer?.start();
    } else if (k === "reveal") {
      const r = JSON.parse(v) as { k: string; n: string };
      const res = await this.hs.receiveReveal(b64d(r.k), b64d(r.n));
      this.channel = res.channel;
      this.status("verifying");
      this.d.events?.onSas?.(res.sas);
    } else this.peer?.handleSignal(k, v);
  }
}
