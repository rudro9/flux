import { ChunkDigest, Kind, assertDigestsMatch } from "../crypto";
import { TransferError, deferred, reasonCode, toTransferError } from "./errors";
import { DEFAULT_LIMITS, MAX_PAYLOAD, parseOffer } from "./limits";
import type { FileMeta, Limits } from "./limits";
import { ProgressTracker } from "./progress";
import type { Progress } from "./progress";
import type { Incoming, SecureLink } from "./link";

export interface FileSink {
  write(chunk: Uint8Array): Promise<void>;
  /** Called only after the file's integrity has been verified. */
  close(): Promise<void>;
  /** Discard partial data. */
  abort(): Promise<void>;
}
export type SinkFactory = (meta: FileMeta, index: number) => Promise<FileSink>;

export interface ReceiverOptions {
  limits?: Limits;
  createSink: SinkFactory;
  onOffer: (files: FileMeta[]) => void;
  onProgress?: (p: Progress) => void;
  now?: () => number;
}

type State = "awaiting-offer" | "offered" | "receiving" | "done" | "failed";

/** Treats every incoming byte as untrusted: order, sizes and digests are all checked before success. */
export class FileReceiver {
  private state: State = "awaiting-offer";
  private files: FileMeta[] = [];
  private tracker: ProgressTracker | null = null;
  private fi = 0;
  private nextChunk = 0;
  private expectedTotal = -1;
  private bytes = 0;
  private sink: FileSink | null = null;
  private digest = new ChunkDigest();
  private completion = deferred<void>();
  private cancelling: Promise<void> = Promise.resolve();
  private lastEmit = -Infinity;

  constructor(private link: SecureLink, private opts: ReceiverOptions) {
    link.setHandler((m) => this.onMessage(m));
    link.onError = (e) => this.fail(toTransferError(e));
  }

  /** Resolves when every file is verified and saved; rejects on cancel or failure. */
  start(): Promise<void> { return this.completion.promise; }

  async accept(): Promise<void> {
    if (this.state !== "offered") throw new TransferError("protocol-error");
    this.tracker = new ProgressTracker(this.files.reduce((n, f) => n + f.size, 0), this.opts.now);
    this.state = "receiving";
    await this.link.send(Kind.Accept, 0, 0, 0, new Uint8Array(0));
  }

  decline(): void { if (this.state === "offered") this.fail(new TransferError("declined")); }
  cancel(): void { this.fail(new TransferError("cancelled")); }

  /** Awaitable so callers can close the link after the Cancel message has been sent. */
  settled(): Promise<void> { return this.cancelling; }

  private fail(err: TransferError, notify = true): void {
    if (this.state === "done" || this.state === "failed") return;
    this.state = "failed";
    void this.sink?.abort().catch(() => {});
    this.sink = null;
    this.completion.reject(err);
    if (notify) this.cancelling = this.link.send(Kind.Cancel, 0, 0, 0, Uint8Array.of(reasonCode(err))).catch(() => {});
  }

  private async onMessage(m: Incoming): Promise<void> {
    if (this.state === "done" || this.state === "failed") return;
    switch (m.kind) {
      case Kind.Meta:
        if (this.state !== "awaiting-offer") throw new TransferError("protocol-error");
        this.files = parseOffer(m.payload, this.opts.limits ?? DEFAULT_LIMITS);
        this.state = "offered";
        this.opts.onOffer(this.files);
        return;
      case Kind.Chunk: return this.onChunk(m);
      case Kind.FileEnd: return this.onFileEnd(m);
      case Kind.Cancel: this.fail(new TransferError(m.payload[0] === 3 ? "declined" : "cancelled"), false); return;
      default: throw new TransferError("protocol-error");
    }
  }

  private async openSink(meta: FileMeta): Promise<FileSink> {
    try { return await this.opts.createSink(meta, this.fi); } catch { throw new TransferError("sink-failure"); }
  }

  private async onChunk(m: Incoming): Promise<void> {
    if (this.state !== "receiving" || this.fi >= this.files.length) throw new TransferError("protocol-error");
    const meta = this.files[this.fi];
    const len = m.payload.length;
    if (m.fileIndex !== this.fi || m.chunkIndex !== this.nextChunk) throw new TransferError("protocol-error");
    if (len === 0 || len > MAX_PAYLOAD || this.bytes + len > meta.size) throw new TransferError("size-mismatch");
    if (this.expectedTotal < 0) {
      if (m.total < 1 || m.total > meta.size) throw new TransferError("size-mismatch");
      this.expectedTotal = m.total;
    } else if (m.total !== this.expectedTotal) throw new TransferError("protocol-error");
    if (m.chunkIndex >= this.expectedTotal) throw new TransferError("protocol-error");

    this.sink ??= await this.openSink(meta);
    try { await this.sink.write(m.payload); } catch { throw new TransferError("sink-failure"); }
    await this.digest.add(m.payload);
    this.bytes += len;
    this.nextChunk += 1;
    this.tracker!.add(len);
    const now = (this.opts.now ?? (() => performance.now()))();
    if (now - this.lastEmit >= 100) { this.lastEmit = now; this.opts.onProgress?.(this.tracker!.snapshot()); }
  }

  private async onFileEnd(m: Incoming): Promise<void> {
    if (this.state !== "receiving" || m.fileIndex !== this.fi || m.payload.length !== 32) throw new TransferError("protocol-error");
    const meta = this.files[this.fi];
    const total = this.expectedTotal < 0 ? 0 : this.expectedTotal;
    if (m.total !== total || m.chunkIndex !== total || this.nextChunk !== total || this.bytes !== meta.size) {
      throw new TransferError("size-mismatch");
    }
    assertDigestsMatch(m.payload, await this.digest.finalize()); // CryptoError -> "integrity"
    this.sink ??= await this.openSink(meta); // zero-byte files still need creating
    try { await this.sink.close(); } catch { throw new TransferError("sink-failure"); }
    this.sink = null;
    this.fi += 1;
    this.nextChunk = 0; this.expectedTotal = -1; this.bytes = 0; this.digest = new ChunkDigest();
    if (this.fi === this.files.length) {
      this.state = "done";
      this.opts.onProgress?.(this.tracker!.snapshot());
      await this.link.send(Kind.Complete, 0, 0, 0, new Uint8Array(0));
      this.completion.resolve();
    }
  }
}
