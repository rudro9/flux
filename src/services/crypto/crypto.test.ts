import { describe, it, expect } from "vitest";
import {
  SenderHandshake, ReceiverHandshake, ChunkDigest, assertDigestsMatch, encodeAad, Kind, CryptoError, PUBLIC_KEY_LENGTH,
} from "./index";

const enc = (s: string) => new TextEncoder().encode(s);
const dec = (b: Uint8Array) => new TextDecoder().decode(b);

async function pair() {
  const s = new SenderHandshake();
  const r = new ReceiverHandshake();
  await s.start();
  const commitment = await r.start();
  const pubA = s.receiveCommitment(commitment);
  const rr = await r.receivePublicKey(pubA);
  const sr = await s.receiveReveal(rr.reveal.publicKey, rr.reveal.nonce);
  return { sender: sr, receiver: rr };
}
const aad = encodeAad(Kind.Chunk, 0, 0, 1);

async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return "no-error"; } catch (e) { return e instanceof CryptoError ? e.code : "other-error"; }
}

describe("handshake", () => {
  it("both sides derive the same SAS (6 digits)", async () => {
    const { sender, receiver } = await pair();
    expect(sender.sas).toBe(receiver.sas);
    expect(/^\d{3} \d{3}$/.test(sender.sas)).toBe(true);
  });

  it("rejects a reveal that does not match the commitment", async () => {
    const s = new SenderHandshake(); const r = new ReceiverHandshake(); const other = new ReceiverHandshake();
    await s.start();
    const pubA = s.receiveCommitment(await r.start());
    await other.start();
    const forged = (await other.receivePublicKey(pubA)).reveal;
    expect(await code(s.receiveReveal(forged.publicKey, forged.nonce))).toBe("commitment-mismatch");
  });

  it("rejects malformed and off-curve public keys", async () => {
    const r = new ReceiverHandshake(); await r.start();
    expect(await code(r.receivePublicKey(new Uint8Array(10)))).toBe("invalid-public-key");
    const bad = new Uint8Array(PUBLIC_KEY_LENGTH); bad[0] = 4; bad[1] = 1;
    expect(await code(r.receivePublicKey(bad))).toBe("invalid-public-key");
  });

  it("enforces message order", async () => {
    const s = new SenderHandshake();
    expect(await code(Promise.resolve().then(() => s.receiveCommitment(new Uint8Array(32))))).toBe("invalid-state");
  });

  it("a man in the middle ends up with different SAS values on each side", async () => {
    const a = await pair(); const b = await pair(); // A<->M and M<->B are separate handshakes
    expect(a.sender.sas).not.toBe(b.receiver.sas); // 1-in-a-million chance of a false failure
  });
});

describe("secure channel", () => {
  it("round-trips in both directions", async () => {
    const { sender, receiver } = await pair();
    const p1 = await sender.channel.encrypt(enc("hello"), aad);
    expect(dec(await receiver.channel.decrypt(p1, aad))).toBe("hello");
    const p2 = await receiver.channel.encrypt(enc("ack"), aad);
    expect(dec(await sender.channel.decrypt(p2, aad))).toBe("ack");
  });

  it("detects tampered ciphertext", async () => {
    const { sender, receiver } = await pair();
    const p = await sender.channel.encrypt(enc("secret"), aad);
    p[p.length - 1] ^= 1;
    expect(await code(receiver.channel.decrypt(p, aad))).toBe("auth-failed");
  });

  it("detects wrong associated data (moved chunk)", async () => {
    const { sender, receiver } = await pair();
    const p = await sender.channel.encrypt(enc("x"), encodeAad(Kind.Chunk, 0, 0, 2));
    expect(await code(receiver.channel.decrypt(p, encodeAad(Kind.Chunk, 0, 1, 2)))).toBe("auth-failed");
  });

  it("rejects replayed and reordered packets", async () => {
    const { sender, receiver } = await pair();
    const p0 = await sender.channel.encrypt(enc("0"), aad);
    const p1 = await sender.channel.encrypt(enc("1"), aad);
    expect(await code(receiver.channel.decrypt(p1, aad))).toBe("replay-or-reorder");
    await receiver.channel.decrypt(p0, aad);
    expect(await code(receiver.channel.decrypt(p0, aad))).toBe("replay-or-reorder");
    expect(dec(await receiver.channel.decrypt(p1, aad))).toBe("1");
  });

  it("rejects reflected packets (directional keys)", async () => {
    const { sender } = await pair();
    const p = await sender.channel.encrypt(enc("echo"), aad);
    expect(await code(sender.channel.decrypt(p, aad))).toBe("auth-failed");
  });

  it("never reuses an IV", async () => {
    const { sender } = await pair();
    const ivs = new Set<string>();
    for (let i = 0; i < 50; i++) ivs.add(Array.from((await sender.channel.encrypt(enc("a"), aad)).slice(0, 12)).join(","));
    expect(ivs.size).toBe(50);
  });

  it("concurrent encrypt calls never share an IV", async () => {
    const { sender } = await pair();
    const pkts = await Promise.all(Array.from({ length: 20 }, () => sender.channel.encrypt(enc("a"), aad)));
    expect(new Set(pkts.map((p) => Array.from(p.slice(0, 12)).join(","))).size).toBe(20);
  });

  it("is unusable after close", async () => {
    const { sender } = await pair();
    sender.channel.close();
    expect(await code(sender.channel.encrypt(enc("a"), aad))).toBe("channel-closed");
  });
});

describe("file integrity", () => {
  it("matches identical chunks and detects any change", async () => {
    const make = async (chunks: string[]) => { const d = new ChunkDigest(); for (const c of chunks) await d.add(enc(c)); return d.finalize(); };
    const a = await make(["one", "two"]);
    assertDigestsMatch(a, await make(["one", "two"]));
    expect(() => assertDigestsMatch(a, new Uint8Array(32))).toThrow();
    await expect(make(["one", "twO"]).then((b) => assertDigestsMatch(a, b))).rejects.toThrow();
  });
});
