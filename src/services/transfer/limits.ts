import { utf8 } from "../crypto/bytes";
import { TransferError } from "./errors";

export interface FileMeta { name: string; size: number; type: string }
export interface Limits { maxFiles: number; maxFileSize: number; maxTotalSize: number }

const GiB = 1024 ** 3;
export const DEFAULT_LIMITS: Limits = { maxFiles: 100, maxFileSize: 10 * GiB, maxTotalSize: 50 * GiB };

/** 13-byte header + 12-byte IV + 16-byte GCM tag. */
export const WIRE_OVERHEAD = 13 + 12 + 16;
export const MAX_PAYLOAD = 256 * 1024;
export const MAX_WIRE = WIRE_OVERHEAD + MAX_PAYLOAD;

/** Pick a chunk size that fits the peer's DataChannel max message size (16 KiB if unknown). */
export function chooseChunkSize(maxMessageSize?: number): number {
  const m = maxMessageSize && Number.isFinite(maxMessageSize) && maxMessageSize > 0 ? maxMessageSize : 16384;
  return Math.max(1024, Math.min(64 * 1024, m - WIRE_OVERHEAD));
}

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** Untrusted names are never used as paths: separators, control chars and reserved names are neutralised. */
export function sanitizeFileName(raw: string): string {
  let n = String(raw).normalize("NFC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_").replace(/^[. ]+|[. ]+$/g, "");
  if (n === "") n = "file";
  if (RESERVED.test(n)) n = `_${n}`;
  if (n.length > 200) {
    const dot = n.lastIndexOf(".");
    const ext = dot > 0 && n.length - dot <= 16 ? n.slice(dot) : "";
    n = n.slice(0, 200 - ext.length) + ext;
  }
  return n;
}

export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const c = seen.get(key) ?? 0;
    seen.set(key, c + 1);
    if (c === 0) return n;
    const dot = n.lastIndexOf(".");
    return dot > 0 ? `${n.slice(0, dot)} (${c})${n.slice(dot)}` : `${n} (${c})`;
  });
}

export const encodeOffer = (files: FileMeta[]): Uint8Array =>
  utf8(JSON.stringify({ v: 1, files: files.map((f) => ({ n: f.name, s: f.size, t: f.type })) }));

/** Parses and validates an untrusted offer. */
export function parseOffer(plain: Uint8Array, limits: Limits): FileMeta[] {
  const bad = () => new TransferError("invalid-offer");
  let data: { files?: unknown };
  try { data = JSON.parse(new TextDecoder().decode(plain)); } catch { throw bad(); }
  const files = data?.files;
  if (!Array.isArray(files) || files.length < 1 || files.length > limits.maxFiles) throw bad();
  let total = 0;
  const metas = files.map((f: { n?: unknown; s?: unknown; t?: unknown }): FileMeta => {
    if (typeof f?.n !== "string" || typeof f.s !== "number" || typeof f.t !== "string") throw bad();
    if (!Number.isSafeInteger(f.s) || f.s < 0 || f.s > limits.maxFileSize) throw bad();
    total += f.s;
    return { name: sanitizeFileName(f.n.slice(0, 1024)), size: f.s, type: f.t.slice(0, 255) };
  });
  if (total > limits.maxTotalSize) throw bad();
  const names = uniqueNames(metas.map((m) => m.name));
  return metas.map((m, i) => ({ ...m, name: names[i] }));
}
