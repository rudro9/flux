import { describe, it, expect } from "vitest";
import {
  CODE_ALPHABET, CLOSE, FixedWindow, applyClientMessage, authenticate, createRecord, expire, generateCode, hashToken,
  normalizeCode, parseClientMessage, resolveOrigin,
} from "./logic";
import type { SessionRecord } from "./logic";

const T0 = 1_000_000;
const fresh = async () => createRecord(T0, 600_000);
const withState = (r: SessionRecord, state: SessionRecord["state"]): SessionRecord => ({ ...r, state });

describe("pairing codes", () => {
  it("generates 8 symbols from the unambiguous alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateCode();
      expect(c.length).toBe(8);
      expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true);
    }
  });
  it("normalizes user input and rejects look-alike or malformed codes", () => {
    expect(normalizeCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(normalizeCode(" ab cd ef gh ")).toBe("ABCDEFGH");
    expect(normalizeCode("ABCDEFG0")).toBe(null); // zero
    expect(normalizeCode("ABCDEFGO")).toBe(null);
    expect(normalizeCode("ABCDEFGI")).toBe(null);
    expect(normalizeCode("ABCDEFG")).toBe(null);
    expect(normalizeCode("ABCDEFGHJ")).toBe(null);
  });
});

describe("message validation", () => {
  it("accepts well-formed messages", () => {
    expect(parseClientMessage('{"t":"ping"}')?.t).toBe("ping");
    expect(parseClientMessage('{"t":"signal","k":"offer","d":"abc"}')?.t).toBe("signal");
    expect(parseClientMessage('{"t":"state","s":"completed"}')?.t).toBe("state");
    expect(parseClientMessage('{"t":"hello","role":"receiver"}')?.t).toBe("hello");
  });
  it("rejects malformed, oversized and unknown messages", () => {
    for (const bad of [
      "not json", "[]", "null", '{"t":"nope"}', '{"t":"hello","role":"admin"}', '{"t":"hello","role":"sender","token":"x"}',
      '{"t":"signal","k":"Bad Kind","d":"x"}', '{"t":"signal","k":"offer"}', `{"t":"signal","k":"offer","d":"${"a".repeat(9000)}"}`,
      '{"t":"state","s":"destroyed"}', '{"t":"state","s":"waiting"}',
    ]) expect(parseClientMessage(bad)).toBe(null);
  });
});

describe("authentication", () => {
  it("stores only token hashes", async () => {
    const { record, senderToken } = await fresh();
    expect(JSON.stringify(record).includes(senderToken)).toBe(false);
    expect(record.senderTokenHash).toBe(await hashToken(senderToken));
  });
  it("accepts the sender token and rejects wrong or missing ones", async () => {
    const { record, senderToken } = await fresh();
    expect((await authenticate(record, { role: "sender", token: senderToken }, T0)).ok).toBe(true);
    const wrong = await authenticate(record, { role: "sender", token: "A".repeat(22) }, T0);
    expect(wrong.ok === false && wrong.close === CLOSE.UNAUTHORIZED).toBe(true);
    expect((await authenticate(record, { role: "sender" }, T0)).ok).toBe(false);
  });
  it("lets exactly one receiver claim the slot and reconnect with its token", async () => {
    const { record } = await fresh();
    const first = await authenticate(record, { role: "receiver" }, T0);
    if (!first.ok) throw new Error("expected ok");
    expect(first.record.state).toBe("receiver-connected");
    expect(typeof first.receiverToken).toBe("string");
    const intruder = await authenticate(first.record, { role: "receiver" }, T0);
    expect(intruder.ok === false && intruder.close === CLOSE.FULL).toBe(true);
    const guess = await authenticate(first.record, { role: "receiver", token: "B".repeat(22) }, T0);
    expect(guess.ok).toBe(false);
    const again = await authenticate(first.record, { role: "receiver", token: first.receiverToken }, T0);
    expect(again.ok).toBe(true);
  });
  it("rejects expired and finished sessions (no replay)", async () => {
    const { record, senderToken } = await fresh();
    const late = await authenticate(record, { role: "sender", token: senderToken }, T0 + 600_001);
    expect(late.ok === false && late.close === CLOSE.EXPIRED).toBe(true);
    expect((await authenticate(withState(record, "completed"), { role: "sender", token: senderToken }, T0)).ok).toBe(false);
  });
});

describe("session state machine", () => {
  it("relays signals to the other role only once a receiver has joined", async () => {
    const { record } = await fresh();
    const early = applyClientMessage(record, "sender", { t: "signal", k: "offer", d: "x" }, T0);
    expect(early.effects[0].type === "send" && early.effects[0].msg.t === "error").toBe(true);
    const joined = withState(record, "receiver-connected");
    const ok = applyClientMessage(joined, "sender", { t: "signal", k: "offer", d: "x" }, T0);
    const e = ok.effects[0];
    expect(e.type === "send" && e.to === "receiver" && e.msg.t === "signal").toBe(true);
  });
  it("walks the happy path and destroys the session on completion", async () => {
    let { record } = await fresh();
    record = withState(record, "receiver-connected");
    for (const s of ["connected", "transferring"] as const) {
      const r = applyClientMessage(record, "sender", { t: "state", s }, T0);
      expect(r.record.state).toBe(s);
      record = r.record;
    }
    const done = applyClientMessage(record, "receiver", { t: "state", s: "completed" }, T0);
    expect(done.record.state).toBe("completed");
    expect(done.effects.some((e) => e.type === "destroy")).toBe(true);
  });
  it("rejects skipped steps and is idempotent for repeated reports", async () => {
    const { record } = await fresh();
    const r = withState(record, "receiver-connected");
    const skip = applyClientMessage(r, "sender", { t: "state", s: "completed" }, T0);
    expect(skip.record.state).toBe("receiver-connected");
    expect(skip.effects[0].type === "send" && skip.effects[0].msg.t === "error").toBe(true);
    const again = applyClientMessage(withState(record, "connected"), "receiver", { t: "state", s: "connected" }, T0);
    expect(again.effects.length).toBe(0);
  });
  it("allows cancel before anyone joins and destroys", async () => {
    const { record } = await fresh();
    const r = applyClientMessage(record, "sender", { t: "state", s: "cancelled" }, T0);
    expect(r.record.state).toBe("cancelled");
    expect(r.effects.some((e) => e.type === "destroy")).toBe(true);
  });
  it("expires sessions past their deadline even if a message arrives", async () => {
    const { record } = await fresh();
    const r = applyClientMessage(record, "sender", { t: "ping" }, T0 + 700_000);
    expect(r.record.state).toBe("expired");
    expect(expire(record).effects.some((e) => e.type === "destroy")).toBe(true);
  });
});

describe("rate window", () => {
  it("blocks after the limit and resets after the window", () => {
    const w = new FixedWindow(3, 1000);
    expect([0, 1, 2, 3].map((i) => w.hit(i).ok).join()).toBe("true,true,true,false");
    expect(w.hit(500).retryAfterMs > 0).toBe(true);
    expect(w.hit(1500).ok).toBe(true);
  });
});

describe("origin policy", () => {
  const list = "http://localhost:5173,https://flux.example";
  it("accepts configured origins and refuses others on a deployed Worker", () => {
    expect(resolveOrigin("https://flux.example", list, "flux-signaling.me.workers.dev")).toBe("https://flux.example");
    expect(resolveOrigin("https://evil.example", list, "flux-signaling.me.workers.dev")).toBe(null);
    expect(resolveOrigin("http://localhost:5174", list, "flux-signaling.me.workers.dev")).toBe(null);
    expect(resolveOrigin(null, list, "flux-signaling.me.workers.dev")).toBe(null);
  });
  it("accepts any localhost port when the Worker itself runs locally", () => {
    expect(resolveOrigin("http://localhost:5174", list, "localhost")).toBe("http://localhost:5174");
    expect(resolveOrigin("http://127.0.0.1:5173", list, "localhost")).toBe("http://127.0.0.1:5173");
    expect(resolveOrigin("https://evil.example", list, "localhost")).toBe(null);
  });
});
