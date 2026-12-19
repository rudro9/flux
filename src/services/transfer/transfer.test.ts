import { describe, it, expect } from "vitest";
import { SenderHandshake, ReceiverHandshake } from "../crypto";
import { SecureLink } from "./link";
import { FileSender } from "./sender";
import type { SendableFile } from "./sender";
import { FileReceiver } from "./receiver";
import { MemorySink } from "./sinks";
import { ProgressTracker } from "./progress";
import { chooseChunkSize, sanitizeFileName, uniqueNames } from "./limits";
import type { FileMeta, Limits } from "./limits";
import { Kind } from "../crypto";
import { transportPair } from "./testing";

function rand(n: number): Uint8Array {
  const out = new Uint8Array(n);
  for (let o = 0; o < n; o += 65536) crypto.getRandomValues(out.subarray(o, Math.min(n, o + 65536)));
  return out;
}
const mkFile = (name: string, data: Uint8Array): SendableFile => ({
  name, size: data.length, type: "application/octet-stream",
  slice: (s, e) => ({ arrayBuffer: async () => data.slice(s, e).buffer as ArrayBuffer }),
});
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);

async function keys() {
  const s = new SenderHandshake(); const r = new ReceiverHandshake();
  await s.start();
  const pubA = s.receiveCommitment(await r.start());
  const rr = await r.receivePublicKey(pubA);
  const sr = await s.receiveReveal(rr.reveal.publicKey, rr.reveal.nonce);
  return { s: sr.channel, r: rr.channel };
}

interface Setup { chunkSize?: number; limits?: Limits; tamper?: (d: Uint8Array, i: number) => Uint8Array | null; onOffer?: (rx: FileReceiver) => void; high?: number; low?: number }

async function setup(files: SendableFile[], o: Setup = {}) {
  const k = await keys();
  const [ta, tb] = transportPair(o.tamper);
  const sLink = new SecureLink(k.s, ta, o.high, o.low);
  const rLink = new SecureLink(k.r, tb);
  const saved = new Map<string, Uint8Array>();
  let t = 0; const now = () => (t += 1000); // makes progress events fire every call
  const progress: number[] = [];
  let offered: FileMeta[] = [];
  // eslint-disable-next-line prefer-const
  let rx: FileReceiver;
  rx = new FileReceiver(rLink, {
    limits: o.limits, now,
    createSink: async (m) => new MemorySink(m, async (meta, blob) => { saved.set(meta.name, new Uint8Array(await blob.arrayBuffer())); }),
    onOffer: (f) => { offered = f; if (o.onOffer) o.onOffer(rx); else queueMicrotask(() => void rx.accept()); },
    onProgress: (p) => progress.push(p.fraction),
  });
  const tx = new FileSender(sLink, files, { chunkSize: o.chunkSize ?? 1000, now });
  const rxDone = rx.start();
  const txDone = tx.run();
  return { tx, rx, ta, saved, progress, offered: () => offered, txDone, rxDone };
}

const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return (e as { code?: string }).code ?? "other"; } };

describe("file transfer", () => {
  it("transfers multiple files (empty, tiny, exact-multiple, multi-chunk) intact", async () => {
    const data = [rand(0), rand(1), rand(999), rand(1000), rand(2500)];
    const files = data.map((d, i) => mkFile(`f${i}.bin`, d));
    const s = await setup(files);
    await Promise.all([s.txDone, s.rxDone]);
    await new Promise((r) => setTimeout(r, 20)); // MemorySink callbacks finish asynchronously
    for (let i = 0; i < data.length; i++) expect(same(s.saved.get(`f${i}.bin`)!, data[i])).toBe(true);
    expect(s.progress[s.progress.length - 1]).toBe(1);
    expect(s.progress.every((v, i) => i === 0 || v >= s.progress[i - 1])).toBe(true);
  });

  it("applies backpressure: buffered data stays near the high-water mark", async () => {
    const s = await setup([mkFile("big.bin", rand(40_000))], { high: 4000, low: 1000 });
    await Promise.all([s.txDone, s.rxDone]);
    expect(s.ta.maxBuffered <= 4000 + 1100).toBe(true);
  });

  it("fails both sides when a chunk is tampered with", async () => {
    const s = await setup([mkFile("a.bin", rand(5000))], { tamper: (d, i) => { if (i === 3) { const c = d.slice(); c[c.length - 1] ^= 1; return c; } return d; } });
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(rx).toBe("crypto-failure");
    expect(tx).toBe("cancelled");
  });

  it("fails when a message is dropped (no silent gaps)", async () => {
    const s = await setup([mkFile("a.bin", rand(5000))], { tamper: (d, i) => (i === 3 ? null : d) });
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(rx).toBe("crypto-failure");
    expect(tx).toBe("cancelled");
  });

  it("lets the receiver decline", async () => {
    const s = await setup([mkFile("a.bin", rand(100))], { onOffer: (rx) => rx.decline() });
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(tx).toBe("declined");
    expect(rx).toBe("declined");
  });

  it("lets the receiver cancel mid-transfer", async () => {
    let cancelled = false;
    const s = await setup([mkFile("a.bin", rand(200_000))], {
      onOffer: (rx) => { queueMicrotask(() => void rx.accept()); const id = setInterval(() => { if (s2.progress.length > 2 && !cancelled) { cancelled = true; clearInterval(id); rx.cancel(); } }, 1); },
    });
    const s2 = s;
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(tx).toBe("cancelled");
    expect(rx).toBe("cancelled");
  });

  it("lets the sender cancel", async () => {
    const s = await setup([mkFile("a.bin", rand(200_000))]);
    setTimeout(() => s.tx.cancel(), 5);
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(tx).toBe("cancelled");
    expect(rx).toBe("cancelled");
  });

  it("rejects offers over the receiver's limits", async () => {
    const s = await setup([mkFile("a.bin", rand(500))], { limits: { maxFiles: 5, maxFileSize: 100, maxTotalSize: 1000 } });
    const [tx, rx] = await Promise.all([code(s.txDone), code(s.rxDone)]);
    expect(rx).toBe("invalid-offer");
    expect(tx).toBe("cancelled");
  });

  it("rejects chunks sent before the offer is accepted", async () => {
    const k = await keys();
    const [ta, tb] = transportPair();
    const sLink = new SecureLink(k.s, ta); const rLink = new SecureLink(k.r, tb);
    const rx = new FileReceiver(rLink, { createSink: async (m) => new MemorySink(m, () => {}), onOffer: () => {} });
    const done = rx.start();
    sLink.setHandler(() => {});
    await sLink.send(Kind.Meta, 0, 0, 1, new TextEncoder().encode(JSON.stringify({ v: 1, files: [{ n: "a", s: 10, t: "" }] })));
    await sLink.send(Kind.Chunk, 0, 0, 1, rand(10));
    expect(await code(done)).toBe("protocol-error");
  });

  it("rejects a FileEnd whose digest is wrong", async () => {
    const k = await keys();
    const [ta, tb] = transportPair();
    const sLink = new SecureLink(k.s, ta); const rLink = new SecureLink(k.r, tb);
    let accepted: () => void = () => {};
    const gotAccept = new Promise<void>((r) => (accepted = r));
    sLink.setHandler((m) => { if (m.kind === Kind.Accept) accepted(); });
    const rx = new FileReceiver(rLink, { createSink: async (m) => new MemorySink(m, () => {}), onOffer: () => queueMicrotask(() => void rx.accept()) });
    const done = rx.start();
    await sLink.send(Kind.Meta, 0, 0, 1, new TextEncoder().encode(JSON.stringify({ v: 1, files: [{ n: "a", s: 10, t: "" }] })));
    await gotAccept;
    await sLink.send(Kind.Chunk, 0, 0, 1, rand(10));
    await sLink.send(Kind.FileEnd, 0, 1, 1, new Uint8Array(32));
    expect(await code(done)).toBe("integrity");
  });
});

describe("helpers", () => {
  it("sanitizes untrusted file names", () => {
    expect(/[\\/]/.test(sanitizeFileName("../../etc/passwd"))).toBe(false);
    expect(sanitizeFileName("../../etc/passwd").startsWith(".")).toBe(false);
    expect(sanitizeFileName("CON.txt")).toBe("_CON.txt");
    expect(sanitizeFileName("")).toBe("file");
    expect(sanitizeFileName("a\u0000b:c.txt")).toBe("a_b_c.txt");
    const long = sanitizeFileName("x".repeat(500) + ".pdf");
    expect(long.length <= 200 && long.endsWith(".pdf")).toBe(true);
  });

  it("makes names unique case-insensitively", () => {
    expect(uniqueNames(["a.txt", "A.txt", "b"]).join("|")).toBe("a.txt|A (1).txt|b");
  });

  it("chooses a chunk size that fits the message limit", () => {
    expect(chooseChunkSize(undefined)).toBe(16384 - 41);
    expect(chooseChunkSize(262144)).toBe(65536);
    expect(chooseChunkSize(500)).toBe(1024);
  });

  it("computes speed and ETA over a sliding window", () => {
    let t = 0;
    const p = new ProgressTracker(10_000, () => t);
    for (let i = 0; i < 4; i++) { t += 1000; p.add(1000); }
    const s = p.snapshot();
    expect(Math.round(s.bytesPerSecond)).toBe(1000);
    expect(Math.round(s.etaSeconds!)).toBe(6);
    expect(s.fraction).toBe(0.4);
  });
});
