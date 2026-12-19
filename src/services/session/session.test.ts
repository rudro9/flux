import { describe, it, expect } from "vitest";
import { SenderSession, ReceiverSession } from "./index";
import type { SessionStatus } from "./index";
import type { Signaling } from "../signaling/client";
import type { PeerFactory, PeerHandle } from "../webrtc/peer";
import { MemorySink, type SendableFile, type Transport } from "../transfer";
import { deferred } from "../transfer/errors";
import { transportPair } from "../transfer/testing";

class FakeSignaling implements Signaling {
  onPeer = null; onSignal: ((k: string, d: string) => void) | null = null; onState: ((s: string) => void) | null = null; onClose: ((c: number, r: string) => void) | null = null;
  peer!: FakeSignaling; states: string[] = [];
  sendSignal(k: string, d: string) { setTimeout(() => this.peer.onSignal?.(k, d), 0); }
  sendState(s: "connected" | "transferring" | "completed" | "cancelled" | "failed") { this.states.push(s); setTimeout(() => this.peer.onState?.(s), 0); }
  waitForIce() { return Promise.resolve([]); }
  close() {}
}
function fakeSignalingPair(): [FakeSignaling, FakeSignaling] { const a = new FakeSignaling(); const b = new FakeSignaling(); a.peer = b; b.peer = a; return [a, b]; }

function fakePeers(): { sender: PeerFactory; receiver: PeerFactory } {
  const [ta, tb] = transportPair();
  const openS = deferred<Transport>(); const openR = deferred<Transport>();
  const mk = (open: Promise<Transport>, start: () => void): PeerHandle => ({ open, start, handleSignal() {}, maxMessageSize: () => 2000, route: async () => "direct", close() {} });
  return {
    sender: () => mk(openS.promise, () => { openS.resolve(ta); openR.resolve(tb); }),
    receiver: () => mk(openR.promise, () => {}),
  };
}

const rand = (n: number) => { const o = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(o.subarray(i, Math.min(n, i + 65536))); return o; };
const mkFile = (name: string, data: Uint8Array): SendableFile => ({ name, size: data.length, type: "", slice: (s, e) => ({ arrayBuffer: async () => data.slice(s, e).buffer as ArrayBuffer }) });
const withTimeout = <T,>(p: Promise<T>, ms = 5000) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("test-timeout")), ms))]);

async function setup(opts: { sasS: boolean; sasR: boolean; data?: Uint8Array }) {
  const [sigS, sigR] = fakeSignalingPair();
  const peers = fakePeers();
  const data = opts.data ?? rand(5000);
  const sStatus: SessionStatus[] = []; const rStatus: SessionStatus[] = [];
  const sas = { s: deferred<string>(), r: deferred<string>() };
  const saved = new Map<string, Uint8Array>();
  let rec!: ReceiverSession;
  const snd = new SenderSession({ signaling: sigS, createPeer: peers.sender, files: [mkFile("a.bin", data)], events: { onStatus: (s) => sStatus.push(s), onSas: (v) => sas.s.resolve(v) } });
  rec = new ReceiverSession({
    signaling: sigR, createPeer: peers.receiver, events: { onStatus: (s) => rStatus.push(s), onSas: (v) => sas.r.resolve(v) },
    onOffer: () => void rec.accept(async (m) => new MemorySink(m, async (meta, blob) => { saved.set(meta.name, new Uint8Array(await blob.arrayBuffer())); })),
  });
  const sRun = snd.run(); const rRun = rec.run();
  const [a, b] = await withTimeout(Promise.all([sas.s.promise, sas.r.promise]));
  snd.confirmSas(opts.sasS); rec.confirmSas(opts.sasR);
  return { snd, rec, sigS, sigR, sRun, rRun, sStatus, rStatus, saved, data, sasEqual: a === b };
}

describe("session orchestration", () => {
  it("pairs, verifies the SAS, transfers a file and finishes both sides", async () => {
    const t = await setup({ sasS: true, sasR: true });
    await withTimeout(Promise.all([t.sRun, t.rRun]));
    await new Promise((r) => setTimeout(r, 20));
    expect(t.sasEqual).toBe(true);
    expect(t.sStatus[t.sStatus.length - 1]).toBe("completed");
    expect(t.rStatus[t.rStatus.length - 1]).toBe("completed");
    const got = t.saved.get("a.bin")!;
    expect(got.length === t.data.length && got.every((v, i) => v === t.data[i])).toBe(true);
    expect(t.sigS.states.join()).toBe("connected,transferring,completed");
  });

  it("does not offer files to the receiver until the receiver confirms the SAS", async () => {
    const [sigS, sigR] = fakeSignalingPair(); const peers = fakePeers();
    let offered = false; const sas = { s: deferred<string>(), r: deferred<string>() };
    const snd = new SenderSession({ signaling: sigS, createPeer: peers.sender, files: [mkFile("a.bin", rand(100))], events: { onSas: (v) => sas.s.resolve(v) } });
    const rec = new ReceiverSession({ signaling: sigR, createPeer: peers.receiver, events: { onSas: (v) => sas.r.resolve(v) }, onOffer: () => { offered = true; } });
    void snd.run(); void rec.run();
    await withTimeout(Promise.all([sas.s.promise, sas.r.promise]));
    snd.confirmSas(true);
    await new Promise((r) => setTimeout(r, 100));
    expect(offered).toBe(false);
    rec.confirmSas(true);
    await new Promise((r) => setTimeout(r, 100));
    expect(offered).toBe(true);
    snd.cancel(); rec.cancel();
  });

  it("cancels both sides when the receiver says the SAS does not match", async () => {
    const t = await setup({ sasS: true, sasR: false });
    await withTimeout(Promise.all([t.sRun, t.rRun]));
    expect(t.rStatus[t.rStatus.length - 1]).toBe("cancelled");
    expect(t.sStatus[t.sStatus.length - 1]).toBe("cancelled");
    expect(t.saved.size).toBe(0);
  });

  it("fails the sender if signaling drops before the transfer", async () => {
    const [sigS, sigR] = fakeSignalingPair(); const peers = fakePeers();
    const sas = deferred<string>(); const st: SessionStatus[] = [];
    const snd = new SenderSession({ signaling: sigS, createPeer: peers.sender, files: [mkFile("a.bin", rand(100))], events: { onSas: (v) => sas.resolve(v), onStatus: (s) => st.push(s) } });
    const rec = new ReceiverSession({ signaling: sigR, createPeer: peers.receiver, onOffer: () => {} });
    const sRun = snd.run(); void rec.run();
    await withTimeout(sas.promise);
    sigS.onClose?.(1006, "");
    await withTimeout(sRun);
    expect(st[st.length - 1]).toBe("failed");
    rec.cancel();
  });
});
