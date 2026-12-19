import { Zap, ShieldCheck, Lock, QrCode, HardDrive, Files, Globe, Clock } from "lucide-react";
import Section, { Reveal, card } from "../ui/Section";

const ITEMS = [
  { Icon: Zap, t: "Direct P2P", d: "Devices connect straight to each other when the network allows." },
  { Icon: ShieldCheck, t: "Encrypted relay fallback", d: "If a direct path is blocked, a relay forwards data it cannot read." },
  { Icon: Lock, t: "End-to-end encryption", d: "AES-256-GCM with keys agreed between the two devices." },
  { Icon: QrCode, t: "Instant QR pairing", d: "Scan to join, then confirm a short verification code." },
  { Icon: HardDrive, t: "Large file transfers", d: "Files are streamed in chunks to keep memory use bounded." },
  { Icon: Files, t: "Multiple files", d: "Send several files in one session, each verified on its own." },
  { Icon: Globe, t: "Cross-platform", d: "Works in modern browsers on desktop and mobile." },
  { Icon: Clock, t: "Temporary sessions", d: "Sessions expire automatically and end after completion." },
];

export default function Features() {
  return (
    <Section id="features" eyebrow="Features" title="Built for quiet, quick transfers">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {ITEMS.map(({ Icon, t, d }, i) => (
          <Reveal key={t} delay={(i % 4) * 0.08}>
            <div className={`${card} h-full p-6 transition hover:border-ocean/50`}>
              <Icon className="mb-4 text-powder" size={24} />
              <h3 className="font-display text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-powder/75">{d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
