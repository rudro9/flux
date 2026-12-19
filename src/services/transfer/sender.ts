import { ChunkDigest, Kind } from "../crypto";
import { TransferError, deferred, reasonCode, toTransferError } from "./errors";
import { encodeOffer } from "./limits";
import { ProgressTracker } from "./progress";
import type { Progress } from "./progress";
import type { Incoming, SecureLink } from "./link";

/** Compatible with the browser File object. */
export interface SendableFile {
  name: string; size: number; type: string;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}
export interface SenderOptions { chunkSize: number; onProgress?: (p: Progress) => void; now?: () => number }

/**
 * Flow: Meta -> (receiver Accept) -> per file: Chunk*, FileEnd(digest) -> (receiver Complete).
 * Each chunk is read with Blob.slice, so memory use stays at one chunk. Resolves only after the
 * receiver has verified every file and sent Complete.
 */
export class FileSender {
  private aborted: TransferError | null = null;
  private cancelling: Promise<void> = Promise.resolve();
  private decision = deferred<void>();
  private completion = deferred<void>();

  constructor(private link: SecureLink, private files: SendableFile[], private opts: SenderOptions) {
    link.setHandler((m) => this.onMessage(m));
    link.onError = (e) => this.abort(toTransferError(e));
  }

  cancel(): void { this.abort(new TransferError("cancelled")); }

  private onMessage(m: Incoming): void {
    if (m.kind === Kind.Accept) this.decision.resolve();
    else if (m.kind === Kind.Complete) this.completion.resolve();
    else if (m.kind === Kind.Cancel) this.abort(new TransferError(m.payload[0] === 3 ? "declined" : "cancelled"), false);
    else throw new TransferError("protocol-error");
  }

  private abort(err: TransferError, notify = true): void {
    if (this.aborted) return;
    this.aborted = err;
    this.decision.reject(err);
    this.completion.reject(err);
    if (notify) this.cancelling = this.link.send(Kind.Cancel, 0, 0, 0, Uint8Array.of(reasonCode(err))).catch(() => {});
  }

  async run(): Promise<void> {
    const now = this.opts.now ?? (() => performance.now());
    try {
      await this.link.send(Kind.Meta, 0, 0, this.files.length, encodeOffer(this.files));
      await this.decision.promise;
      const tracker = new ProgressTracker(this.files.reduce((n, f) => n + f.size, 0), now);
      let lastEmit = -Infinity;
      const cs = this.opts.chunkSize;
      for (let fi = 0; fi < this.files.length; fi++) {
        const f = this.files[fi];
        const nChunks = Math.ceil(f.size / cs);
        const digest = new ChunkDigest();
        for (let ci = 0; ci < nChunks; ci++) {
          if (this.aborted) throw this.aborted;
          const start = ci * cs;
          const end = Math.min(f.size, start + cs);
          const buf = new Uint8Array(await f.slice(start, end).arrayBuffer());
          if (buf.length !== end - start) throw new TransferError("file-changed");
          await digest.add(buf);
          await this.link.send(Kind.Chunk, fi, ci, nChunks, buf);
          tracker.add(buf.length);
          const t = now();
          if (t - lastEmit >= 100) { lastEmit = t; this.opts.onProgress?.(tracker.snapshot()); }
        }
        await this.link.send(Kind.FileEnd, fi, nChunks, nChunks, await digest.finalize());
      }
      await this.completion.promise;
      this.opts.onProgress?.(tracker.snapshot());
    } catch (e) {
      this.abort(toTransferError(e));
      await this.cancelling;
      throw this.aborted;
    }
  }
}
