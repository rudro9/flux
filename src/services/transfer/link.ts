import { SecureChannel, encodeAad, Kind, CryptoError } from "../crypto";
import { concat } from "../crypto/bytes";
import { TransferError } from "./errors";
import { MAX_WIRE } from "./limits";

/** Minimal surface of an RTCDataChannel, so the engine is testable without WebRTC. */
export interface Transport {
  send(data: Uint8Array): void;
  readonly bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  onMessage: ((data: Uint8Array) => void) | null;
  onBufferedAmountLow: (() => void) | null;
  onClose: (() => void) | null;
  close(): void;
}

export interface Incoming { kind: Kind; fileIndex: number; chunkIndex: number; total: number; payload: Uint8Array }

const HEADER = 13;
const MIN_WIRE = HEADER + 12 + 16;

/**
 * Wire message = 13-byte header (also used as AES-GCM AAD) || IV || ciphertext+tag.
 * Sends are serialised (counter order == wire order) and apply DataChannel backpressure.
 * Receives are processed one at a time, in arrival order.
 */
export class SecureLink {
  onError: ((e: unknown) => void) | null = null;
  private handler: ((m: Incoming) => Promise<void> | void) | null = null;
  private sendChain: Promise<void> = Promise.resolve();
  private recvChain: Promise<void> = Promise.resolve();
  private rxDead = false; // stop processing incoming data after an error
  private closed = false; // transport gone: nothing more can be sent
  private releaseDrain: ((e: unknown) => void) | null = null;

  constructor(
    private channel: SecureChannel,
    private transport: Transport,
    private high = 1 << 20,
    private low = 1 << 18,
  ) {
    transport.bufferedAmountLowThreshold = low;
    transport.onMessage = (d) => {
      this.recvChain = this.recvChain.then(() => this.handle(d)).catch((e) => this.fail(e));
    };
    transport.onClose = () => {
      const e = new TransferError("peer-closed");
      this.closed = true;
      this.releaseDrain?.(e);
      this.fail(e);
    };
  }

  setHandler(h: (m: Incoming) => Promise<void> | void): void { this.handler = h; }

  private fail(e: unknown): void {
    if (this.rxDead) return;
    this.rxDead = true;
    this.onError?.(e); // sending stays possible so a Cancel can still reach the peer
  }

  private async handle(d: Uint8Array): Promise<void> {
    if (this.rxDead) return;
    if (d.length < MIN_WIRE || d.length > MAX_WIRE) throw new TransferError("protocol-error");
    const header = d.slice(0, HEADER);
    const v = new DataView(header.buffer);
    const kind = v.getUint8(0) as Kind;
    if (kind < Kind.Meta || kind > Kind.Complete) throw new TransferError("protocol-error");
    const payload = await this.channel.decrypt(d.slice(HEADER), header); // throws CryptoError on tamper/replay
    await this.handler?.({ kind, fileIndex: v.getUint32(1), chunkIndex: v.getUint32(5), total: v.getUint32(9), payload });
  }

  send(kind: Kind, fileIndex: number, chunkIndex: number, total: number, plain: Uint8Array): Promise<void> {
    const p = this.sendChain.then(async () => {
      if (this.closed) throw new TransferError("peer-closed");
      const header = encodeAad(kind, fileIndex, chunkIndex, total);
      const packet = await this.channel.encrypt(plain, header);
      await this.drain();
      this.transport.send(concat(header, packet));
    });
    this.sendChain = p.catch(() => {});
    return p;
  }

  private drain(): Promise<void> {
    const t = this.transport;
    if (t.bufferedAmount <= this.high) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const done = () => { t.onBufferedAmountLow = null; this.releaseDrain = null; resolve(); };
      this.releaseDrain = (e) => { t.onBufferedAmountLow = null; reject(e); };
      t.onBufferedAmountLow = done;
      if (t.bufferedAmount <= this.low) done();
    });
  }

  /** Waits for queued messages to leave the buffer (max 2 s), then closes. Use after the final message. */
  async closeGracefully(timeoutMs = 2000): Promise<void> {
    await this.sendChain;
    const end = Date.now() + timeoutMs;
    while (this.transport.bufferedAmount > 0 && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
    this.close();
  }

  /** Drops key references and closes the transport. */
  close(): void {
    this.closed = true;
    this.rxDead = true;
    this.channel.close();
    this.transport.onMessage = null;
    this.transport.onBufferedAmountLow = null;
    this.transport.close();
  }
}
export { CryptoError };
