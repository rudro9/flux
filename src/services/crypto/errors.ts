export type CryptoErrorCode =
  | "invalid-public-key" | "commitment-mismatch" | "invalid-state" | "invalid-message"
  | "auth-failed" | "replay-or-reorder" | "channel-closed" | "counter-exhausted" | "integrity-mismatch";

/** Errors carry a code only. Never put keys, plaintext or filenames in messages. */
export class CryptoError extends Error {
  constructor(public readonly code: CryptoErrorCode) {
    super(code);
    this.name = "CryptoError";
  }
}
