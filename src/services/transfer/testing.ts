import type { Transport } from "./link";

type Tamper = (data: Uint8Array, index: number) => Uint8Array | null;

/** In-memory Transport with simulated bufferedAmount, for tests. */
class MemTransport implements Transport {
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  onMessage: ((d: Uint8Array) => void) | null = null;
  onBufferedAmountLow: (() => void) | null = null;
  onClose: (() => void) | null = null;
  peer!: MemTransport;
  sentCount = 0;
  maxBuffered = 0;
  constructor(private tamper?: Tamper) {}
  send(data: Uint8Array): void {
    const idx = this.sentCount++;
    this.bufferedAmount += data.length;
    this.maxBuffered = Math.max(this.maxBuffered, this.bufferedAmount);
    const out = this.tamper ? this.tamper(data, idx) : data;
    setTimeout(() => {
      this.bufferedAmount -= data.length;
      if (out) this.peer.onMessage?.(out.slice());
      if (this.bufferedAmount <= this.bufferedAmountLowThreshold) this.onBufferedAmountLow?.();
    }, 0);
  }
  close(): void { this.onClose?.(); this.peer.onClose?.(); }
}

export function transportPair(tamperSenderToReceiver?: Tamper): [MemTransport, MemTransport] {
  const a = new MemTransport(tamperSenderToReceiver);
  const b = new MemTransport();
  a.peer = b; b.peer = a;
  return [a, b];
}
