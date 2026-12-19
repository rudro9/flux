import { CryptoError } from "./errors";
import { bytesEqual, concat, sha256 } from "./bytes";

/**
 * Web Crypto has no streaming hash, so each plaintext chunk is hashed and the
 * file digest is SHA-256(h0 || h1 || ... ). Memory: 32 bytes per chunk.
 * The sender sends this digest inside an encrypted FileEnd message.
 */
export class ChunkDigest {
  private hashes: Uint8Array[] = [];
  async add(chunk: Uint8Array): Promise<void> { this.hashes.push(await sha256(chunk)); }
  get chunkCount(): number { return this.hashes.length; }
  finalize(): Promise<Uint8Array> { return sha256(concat(...this.hashes)); }
}

export function assertDigestsMatch(expected: Uint8Array, actual: Uint8Array): void {
  if (!bytesEqual(expected, actual)) throw new CryptoError("integrity-mismatch");
}
