import { ReceiverHandshake, type SecureChannel } from "../crypto";
import { FileReceiver, SecureLink, TransferError, type FileMeta, type SinkFactory } from "../transfer";
import { deferred } from "../transfer/errors";
import type { Signaling } from "../signaling/client";
import type { PeerFactory, PeerHandle } from "../webrtc/peer";
import { b64d, b64e } from "./codec";
import { SessionError, type SessionEvents, type SessionStatus } from "./types";

export interface ReceiverDeps {
  signaling: Signaling; createPeer: PeerFactory; relayOnly?: boolean; events?: SessionEvents;
  /** Called once the user has confirmed the SAS and the sender has offered files. */
  onOffer: (files: FileMeta[]) => void;
}

export class ReceiverSession {
  private hs = new ReceiverHandshake();
  private channel: SecureChannel | null = null;
  private peer: PeerHandle | null = null;
  private rx: FileReceiver | null = null;
  private link: SecureLink | null = null;
  private keys = deferred<void>();
  private sasDecision = deferred<boolean>();
  private sasOk = false;
  private offer: FileMeta[] | null = null;
  private sinkFactory: SinkFactory | null = null;
  private aborted = deferred<never>();
  private queue: Promise<void> = Promise.resolve();
  private finished = false;
  private peerCancelled = false;

  constructor(private d: ReceiverDeps) {}

  private status(s: SessionStatus, detail?: string) { this.d.events?.onStatus?.(s, detail); }

  confirmSas(match: boolean): void {
    this.sasOk = match;
    this.sasDecision.resolve(match);
    this.flushOffer();
  }
  private flushOffer() {
    if (!this.sasOk || !this.offer) return;
    const o = this.offer;
    this.offer = null;
    this.status("awaiting-accept");
    this.d.onOffer(o);
  }

  /** Call from a click handler (file pickers need a user gesture); the sink factory comes from createBrowserSinkFactory. */
  async accept(sinkFactory: SinkFactory): Promise<void> {
    if (!this.sasOk || !this.rx) throw new SessionError("handshake-failed");
    this.sinkFactory = sinkFactory;
    await this.rx.accept();
    this.d.signaling.sendState("transferring");
    this.status("transferring");
  }
  decline(): void { this.rx?.decline(); }
  cancel(): void { if (this.rx) this.rx.cancel(); else this.aborted.reject(new SessionError("cancelled")); }

  async run(): Promise<void> {
    const sig = this.d.signaling;
    this.status("waiting-for-peer");
    try {
      const ice = await sig.waitForIce(3000);
      this.peer = this.d.createPeer("receiver", (k, v) => sig.sendSignal(k, v), { iceServers: ice, relayOnly: !!this.d.relayOnly });
      sig.onSignal = (k, v) => { this.queue = this.queue.then(() => this.onSignal(k, v)).catch(() => this.aborted.reject(new SessionError("handshake-failed"))); };
      sig.onState = (s) => {
        if (s === "cancelled") this.peerCancelled = true;
        if (s === "cancelled" || s === "failed" || s === "expired") this.aborted.reject(new SessionError(s === "cancelled" ? "cancelled" : "peer-failed"));
      };
      sig.onClose = () => { if (!this.finished) this.aborted.reject(new SessionError("signaling-closed")); };
      sig.sendSignal("commit", b64e(await this.hs.start()));

      const [transport] = await Promise.race([Promise.all([this.peer.open, this.keys.promise] as const), this.aborted.promise]);
      sig.sendState("connected");
      void this.peer.route().then((r) => this.d.events?.onRoute?.(r));
      this.link = new SecureLink(this.channel!, transport);
      this.rx = new FileReceiver(this.link, {
        createSink: (m, i) => this.sinkFactory!(m, i),
        onOffer: (files) => { this.offer = files; this.flushOffer(); },
        onProgress: (p) => this.d.events?.onProgress?.(p),
      });
      const done = this.rx.start();
      if (!(await Promise.race([this.sasDecision.promise, this.aborted.promise]))) throw new SessionError("sas-mismatch");
      await Promise.race([done, this.aborted.promise]);
      sig.sendState("completed");
      this.finish("completed");
    } catch (e) {
      // A closing connection often races with the peer's "cancelled" notice: give the notice a moment to arrive.
      if (e instanceof TransferError && e.code === "peer-closed") await Promise.race([this.aborted.promise.catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
      const cancelled = this.peerCancelled || (e instanceof SessionError ? e.code === "cancelled" || e.code === "sas-mismatch" : e instanceof TransferError && (e.code === "cancelled" || e.code === "declined"));
      const code = e instanceof Error ? e.message : "failed"; // SessionError/TransferError messages are their codes
      if (!this.peerCancelled) this.rx?.cancel(); // tell the sender in-band as well (no-op if already finished)
      await this.rx?.settled(); // make sure our Cancel message was sent
      sig.sendState(cancelled ? "cancelled" : "failed");
      this.finish(cancelled ? "cancelled" : "failed", code);
    }
  }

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
    if (k === "pub") {
      const res = await this.hs.receivePublicKey(b64d(v));
      this.d.signaling.sendSignal("reveal", JSON.stringify({ k: b64e(res.reveal.publicKey), n: b64e(res.reveal.nonce) }));
      this.channel = res.channel;
      this.keys.resolve();
      this.status("verifying");
      this.d.events?.onSas?.(res.sas);
    } else this.peer?.handleSignal(k, v);
  }
}
