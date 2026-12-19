import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import Section, { card } from "../ui/Section";

const TECH = [
  { n: "WebRTC", d: "Browser technology for connecting two devices directly, without sending the data through a central server." },
  { n: "DataChannels", d: "The pipe inside a WebRTC connection that carries file chunks, with backpressure so a fast sender can't overwhelm a slow receiver." },
  { n: "ECDH", d: "Both devices create temporary key pairs and combine public keys to agree on a shared secret that never travels over the network." },
  { n: "AES-256-GCM", d: "Encrypts each chunk and detects tampering, so a corrupted or altered file is rejected rather than accepted." },
  { n: "Cloudflare Workers", d: "Handles only the short-lived signaling handshake. File data never passes through it." },
  { n: "TURN", d: "A relay used when a direct connection is blocked. It forwards already-encrypted traffic and cannot read it." },
];

export default function Technology() {
  const [i, setI] = useState(0);
  return (
    <Section id="technology" eyebrow="Technology" title="What's under the hood" intro="Select a piece to see what it does in Flux.">
      <div className={`${card} mx-auto max-w-3xl`}>
        <div className="flex flex-wrap justify-center gap-2" role="tablist">
          {TECH.map((t, k) => (
            <button key={t.n} role="tab" aria-selected={i === k} onClick={() => setI(k)}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${i === k ? "bg-snow text-midnight" : "bg-deep/70 text-powder hover:bg-deep"}`}>
              {t.n}
            </button>
          ))}
        </div>
        <div className="mt-8 min-h-28 text-center">
          <AnimatePresence mode="wait">
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
              <h3 className="font-display text-2xl font-semibold">{TECH[i].n}</h3>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-powder/85">{TECH[i].d}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </Section>
  );
}
