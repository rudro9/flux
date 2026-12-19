import { Link2, ArrowLeftRight, Timer } from "lucide-react";
import Section, { Reveal, card } from "../ui/Section";

const STEPS = [
  { Icon: Link2, t: "Connect", d: "Create a temporary session and pair the other device with a code or QR. Both sides compare a short verification code." },
  { Icon: ArrowLeftRight, t: "Transfer", d: "Files are encrypted on your device and sent directly to the other one, through a relay only if a direct path is blocked." },
  { Icon: Timer, t: "Disappear", d: "After completion the session ends, keys are dropped from the app and pairing credentials stop working." },
];

export default function HowItWorks() {
  return (
    <Section id="how" eyebrow="How it works" title="Three steps, then it's gone">
      <div className="grid gap-6 md:grid-cols-3">
        {STEPS.map(({ Icon, t, d }, i) => (
          <Reveal key={t} delay={i * 0.12}>
            <div className={`${card} h-full`}>
              <div className="mb-6 flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-deep text-powder ring-1 ring-ocean/40"><Icon size={22} /></span>
                <span className="font-display text-5xl font-semibold text-powder/15">0{i + 1}</span>
              </div>
              <h3 className="font-display text-2xl font-semibold">{t}</h3>
              <p className="mt-3 leading-relaxed text-powder/80">{d}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
