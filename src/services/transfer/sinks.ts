import { TransferError } from "./errors";
import type { FileMeta } from "./limits";
import type { FileSink, SinkFactory } from "./receiver";

/** Keeps the whole file in memory, then hands over a Blob. Fallback only. */
export class MemorySink implements FileSink {
  private chunks: Uint8Array[] = [];
  constructor(private meta: FileMeta, private onFile: (meta: FileMeta, blob: Blob) => void) {}
  async write(chunk: Uint8Array): Promise<void> { this.chunks.push(chunk); }
  async close(): Promise<void> { this.onFile(this.meta, new Blob(this.chunks as BlobPart[], { type: this.meta.type })); this.chunks = []; }
  async abort(): Promise<void> { this.chunks = []; }
}

// Minimal File System Access API typings (not in every TS lib version).
interface FsWritable { write(d: Uint8Array): Promise<void>; close(): Promise<void>; abort(): Promise<void> }
interface FsFileHandle { createWritable(): Promise<FsWritable> }
interface FsDirHandle {
  getFileHandle(name: string, o?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string): Promise<void>;
}
interface FsWindow {
  showSaveFilePicker?: (o?: { suggestedName?: string }) => Promise<FsFileHandle>;
  showDirectoryPicker?: (o?: { mode?: string }) => Promise<FsDirHandle>;
}

/** Streams straight to disk (bounded memory). */
class FsSink implements FileSink {
  constructor(private w: FsWritable, private onAbort?: () => Promise<void>) {}
  write(chunk: Uint8Array): Promise<void> { return this.w.write(chunk); }
  close(): Promise<void> { return this.w.close(); }
  async abort(): Promise<void> { await this.w.abort(); await this.onAbort?.(); }
}

export const MEMORY_FALLBACK_LIMIT = 512 * 1024 * 1024;

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function freeName(dir: FsDirHandle, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  for (let i = 0; i < 1000; i++) {
    const candidate = i === 0 ? name : dot > 0 ? `${name.slice(0, dot)} (${i})${name.slice(dot)}` : `${name} (${i})`;
    try { await dir.getFileHandle(candidate); } catch { return candidate; } // not found -> free
  }
  throw new TransferError("sink-failure");
}

/**
 * MUST be called from a click handler (pickers need a user gesture): one file -> save dialog,
 * several files -> choose a folder, otherwise in-memory download (limited to 512 MiB total).
 * Existing files are never overwritten. The picker rejects with AbortError if the user dismisses it.
 */
export async function createBrowserSinkFactory(files: FileMeta[]): Promise<SinkFactory> {
  const w = window as unknown as FsWindow;
  if (files.length === 1 && w.showSaveFilePicker) {
    const handle = await w.showSaveFilePicker({ suggestedName: files[0].name });
    return async () => new FsSink(await handle.createWritable());
  }
  if (files.length > 1 && w.showDirectoryPicker) {
    const dir = await w.showDirectoryPicker({ mode: "readwrite" });
    return async (meta) => {
      const name = await freeName(dir, meta.name);
      const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
      return new FsSink(writable, () => dir.removeEntry(name));
    };
  }
  if (files.reduce((n, f) => n + f.size, 0) > MEMORY_FALLBACK_LIMIT) throw new TransferError("limit-exceeded");
  return async (meta) => new MemorySink(meta, (m, blob) => downloadBlob(blob, m.name));
}
