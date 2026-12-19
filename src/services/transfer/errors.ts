export type TransferErrorCode =
  | "invalid-offer" | "protocol-error" | "integrity" | "cancelled" | "declined" | "size-mismatch"
  | "file-changed" | "peer-closed" | "crypto-failure" | "limit-exceeded" | "sink-failure";

/** Codes only; never include filenames or file data in messages. */
export class TransferError extends Error {
  constructor(public readonly code: TransferErrorCode) { super(code); this.name = "TransferError"; }
}

import { CryptoError } from "../crypto";
export function toTransferError(e: unknown): TransferError {
  if (e instanceof TransferError) return e;
  if (e instanceof CryptoError) return new TransferError(e.code === "integrity-mismatch" ? "integrity" : "crypto-failure");
  return new TransferError("protocol-error");
}

/** Cancel reason byte sent to the peer. */
export const reasonCode = (e: TransferError): number =>
  e.code === "cancelled" ? 0 : e.code === "integrity" ? 1 : e.code === "declined" ? 3 : 2;

export function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  promise.catch(() => {}); // avoid unhandled-rejection noise; callers still observe the rejection
  return { promise, resolve, reject };
}
