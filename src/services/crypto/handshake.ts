import { CryptoError } from "./errors";
import { bs, bytesEqual, randomBytes, sha256, utf8 } from "./bytes";
import { SecureChannel } from "./secureChannel";

export const PUBLIC_KEY_LENGTH = 65;
export const NONCE_LENGTH = 16;
const P = "flux/v1";
const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

type Role = "sender" | "receiver";
export interface HandshakeResult { sas: string; channel: SecureChannel }

const newKeyPair = () => crypto.subtle.generateKey(ECDH, false, ["deriveBits"]) as Promise<CryptoKeyPair>;
const exportPublic = async (k: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey("raw", k));

async function importPublic(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.length !== PUBLIC_KEY_LENGTH || raw[0] !== 0x04) throw new CryptoError("invalid-public-key");
  try { return await crypto.subtle.importKey("raw", bs(raw), ECDH, false, []); } // rejects points not on the curve
  catch { throw new CryptoError("invalid-public-key"); }
}

const commitmentOf = (pubB: Uint8Array, nonceB: Uint8Array) => sha256(utf8(`${P}/commit`), pubB, nonceB);

/** 6-digit short authentication string, shown as "123 456". */
async function sasOf(pubA: Uint8Array, pubB: Uint8Array, nonceB: Uint8Array): Promise<string> {
  const h = await sha256(utf8(`${P}/sas`), pubA, pubB, nonceB);
  const n = new DataView(h.buffer).getUint32(0) % 1_000_000;
  const s = String(n).padStart(6, "0");
  return `${s.slice(0, 3)} ${s.slice(3)}`;
}

async function deriveChannel(role: Role, priv: CryptoKey, peerPub: CryptoKey, pubA: Uint8Array, pubB: Uint8Array, nonceB: Uint8Array) {
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: peerPub }, priv, 256);
  const ikm = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const salt = await sha256(utf8(`${P}/transcript`), pubA, pubB, nonceB);
  const key = (dir: string, usage: KeyUsage) =>
    crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: bs(salt), info: bs(utf8(`${P}/key/${dir}`)) }, ikm, { name: "AES-GCM", length: 256 }, false, [usage]);
  const [s2r, r2s] = await Promise.all([
    key("sender-to-receiver", role === "sender" ? "encrypt" : "decrypt"),
    key("receiver-to-sender", role === "sender" ? "decrypt" : "encrypt"),
  ]);
  return role === "sender" ? new SecureChannel(s2r, r2s) : new SecureChannel(r2s, s2r);
}

/**
 * Commit-then-reveal key agreement (ZRTP-style) so a short SAS is meaningful:
 *   1. receiver -> sender : commitment = H(pubB || nonceB)
 *   2. sender   -> receiver: pubA
 *   3. receiver -> sender : pubB, nonceB   (sender checks the commitment)
 * Both users then compare the SAS out of band. Messages travel via signaling,
 * which therefore sees only public values.
 */
export class SenderHandshake {
  private state: "init" | "await-commit" | "await-reveal" | "done" = "init";
  private kp!: CryptoKeyPair;
  private pubA!: Uint8Array;
  private commitment!: Uint8Array;

  async start(): Promise<void> {
    if (this.state !== "init") throw new CryptoError("invalid-state");
    this.kp = await newKeyPair();
    this.pubA = await exportPublic(this.kp.publicKey);
    this.state = "await-commit";
  }

  /** Returns message 2 (sender public key). */
  receiveCommitment(commitment: Uint8Array): Uint8Array {
    if (this.state !== "await-commit") throw new CryptoError("invalid-state");
    if (commitment.length !== 32) throw new CryptoError("invalid-message");
    this.commitment = commitment;
    this.state = "await-reveal";
    return this.pubA;
  }

  async receiveReveal(pubB: Uint8Array, nonceB: Uint8Array): Promise<HandshakeResult> {
    if (this.state !== "await-reveal") throw new CryptoError("invalid-state");
    if (nonceB.length !== NONCE_LENGTH) throw new CryptoError("invalid-message");
    if (!bytesEqual(await commitmentOf(pubB, nonceB), this.commitment)) throw new CryptoError("commitment-mismatch");
    const peer = await importPublic(pubB);
    this.state = "done";
    return {
      sas: await sasOf(this.pubA, pubB, nonceB),
      channel: await deriveChannel("sender", this.kp.privateKey, peer, this.pubA, pubB, nonceB),
    };
  }
}

export class ReceiverHandshake {
  private state: "init" | "await-pub" | "done" = "init";
  private kp!: CryptoKeyPair;
  private pubB!: Uint8Array;
  private nonceB!: Uint8Array;

  /** Returns message 1 (commitment). */
  async start(): Promise<Uint8Array> {
    if (this.state !== "init") throw new CryptoError("invalid-state");
    this.kp = await newKeyPair();
    this.pubB = await exportPublic(this.kp.publicKey);
    this.nonceB = randomBytes(NONCE_LENGTH);
    this.state = "await-pub";
    return commitmentOf(this.pubB, this.nonceB);
  }

  /** Takes message 2, returns message 3 plus the local result. */
  async receivePublicKey(pubA: Uint8Array): Promise<{ reveal: { publicKey: Uint8Array; nonce: Uint8Array } } & HandshakeResult> {
    if (this.state !== "await-pub") throw new CryptoError("invalid-state");
    const peer = await importPublic(pubA);
    this.state = "done";
    return {
      reveal: { publicKey: this.pubB, nonce: this.nonceB },
      sas: await sasOf(pubA, this.pubB, this.nonceB),
      channel: await deriveChannel("receiver", this.kp.privateKey, peer, pubA, this.pubB, this.nonceB),
    };
  }
}
