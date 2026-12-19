import { CryptoError } from "./errors";
import { bs, concat, randomBytes } from "./bytes";

const IV_LEN = 12;
const TAG_LEN = 16;
const MAX_MESSAGES = 2 ** 40; // far below the AES-GCM safe limit for a counter-based IV

/**
 * One-directional keys (send = encrypt-only, receive = decrypt-only).
 * IV = 4 random bytes (per channel) || 8-byte big-endian message counter.
 * Counter guarantees IV uniqueness; the receiver requires strictly sequential
 * counters, so replayed, dropped or reordered packets are rejected.
 * Assumes a reliable, ordered transport (the DataChannel default).
 */
export class SecureChannel {
  private sendKey: CryptoKey | null;
  private recvKey: CryptoKey | null;
  private readonly sendPrefix = randomBytes(4);
  private recvPrefix: Uint8Array | null = null;
  private sendCounter = 0n;
  private recvCounter = 0n;

  constructor(sendKey: CryptoKey, recvKey: CryptoKey) {
    this.sendKey = sendKey;
    this.recvKey = recvKey;
  }

  async encrypt(plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
    if (!this.sendKey) throw new CryptoError("channel-closed");
    if (this.sendCounter >= BigInt(MAX_MESSAGES)) throw new CryptoError("counter-exhausted");
    // Reserve the counter synchronously so concurrent calls can never share an IV.
    const counter = this.sendCounter;
    this.sendCounter += 1n;
    const iv = new Uint8Array(IV_LEN);
    iv.set(this.sendPrefix, 0);
    new DataView(iv.buffer).setBigUint64(4, counter);
    const ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv: bs(iv), additionalData: bs(aad), tagLength: 128 }, this.sendKey, bs(plaintext)),
    );
    return concat(iv, ct);
  }

  async decrypt(packet: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
    if (!this.recvKey) throw new CryptoError("channel-closed");
    if (packet.length < IV_LEN + TAG_LEN) throw new CryptoError("invalid-message");
    const iv = packet.slice(0, IV_LEN);
    const counter = new DataView(iv.buffer).getBigUint64(4);
    const prefix = iv.slice(0, 4);
    if (this.recvPrefix && !this.recvPrefix.every((b, i) => b === prefix[i])) throw new CryptoError("replay-or-reorder");
    if (counter !== this.recvCounter) throw new CryptoError("replay-or-reorder");
    let pt: ArrayBuffer;
    try {
      pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bs(iv), additionalData: bs(aad), tagLength: 128 }, this.recvKey, bs(packet.slice(IV_LEN)));
    } catch {
      throw new CryptoError("auth-failed");
    }
    this.recvPrefix = prefix;
    this.recvCounter += 1n;
    return new Uint8Array(pt);
  }

  /** Drops key references so they can be garbage collected. Memory is not guaranteed to be wiped. */
  close(): void {
    this.sendKey = null;
    this.recvKey = null;
    this.recvPrefix = null;
  }
}
