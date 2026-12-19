import type { Transport } from "../transfer";

/** Adapts an RTCDataChannel to the transfer engine's Transport. Buffers messages until a handler is attached. */
export class RtcTransport implements Transport {
  onBufferedAmountLow: (() => void) | null = null;
  onClose: (() => void) | null = null;
  private handler: ((d: Uint8Array) => void) | null = null;
  private queue: Uint8Array[] = [];

  constructor(private ch: RTCDataChannel) {
    ch.binaryType = "arraybuffer";
    ch.onmessage = (e) => {
      const d = new Uint8Array(e.data as ArrayBuffer);
      if (this.handler) this.handler(d); else this.queue.push(d);
    };
    ch.onbufferedamountlow = () => this.onBufferedAmountLow?.();
    ch.onclose = () => this.onClose?.();
  }

  get onMessage(): ((d: Uint8Array) => void) | null { return this.handler; }
  set onMessage(h: ((d: Uint8Array) => void) | null) {
    this.handler = h;
    if (h) for (const d of this.queue.splice(0)) h(d);
  }
  get bufferedAmount(): number { return this.ch.bufferedAmount; }
  get bufferedAmountLowThreshold(): number { return this.ch.bufferedAmountLowThreshold; }
  set bufferedAmountLowThreshold(v: number) { this.ch.bufferedAmountLowThreshold = v; }
  send(data: Uint8Array): void { this.ch.send(data as unknown as ArrayBuffer); }
  close(): void { this.ch.close(); }
}
