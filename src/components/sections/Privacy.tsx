import { Check, Info } from "lucide-react";
import Section, { Reveal, card } from "../ui/Section";

const POINTS = [
  "No permanent cloud storage: files are never uploaded to a server for later download.",
  "No accounts or registration.",
  "Encrypted transfers: file contents are encrypted on your device before they leave it.",
  "Temporary sessions that expire on their own if unused.",
  "Automatic cleanup of session data and keys after a transfer.",
];
const LIMITS = [
  "The receiver keeps the file they downloaded. Flux cannot delete it from their device.",
  "Browser memory cannot be guaranteed to be wiped, only released.",
  "Direct connections can reveal your IP address to the other device. Relay-only mode will hide it.",
  "Flux is private by design, not anonymous in an absolute sense.",
];

export default function Privacy() {
  return (
    <Section id="privacy" eyebrow="Privacy" title="Nothing stored. Nothing left behind." intro="Here is what Flux is designed to do, and, just as important, what it can't.">
      <div className="grid gap-6 md:grid-cols-2">
        <Reveal><div className={`${card} h-full`}>
          <h3 className="mb-5 font-display text-xl font-semibold">What Flux does</h3>
          <ul className="space-y-4">{POINTS.map((p) => (
            <li key={p} className="flex gap-3 text-powder/90"><Check size={18} className="mt-1 shrink-0 text-ocean" />{p}</li>))}</ul>
        </div></Reveal>
        <Reveal delay={0.1}><div className={`${card} h-full`}>
          <h3 className="mb-5 font-display text-xl font-semibold">What it can't do</h3>
          <ul className="space-y-4">{LIMITS.map((p) => (
            <li key={p} className="flex gap-3 text-powder/90"><Info size={18} className="mt-1 shrink-0 text-powder" />{p}</li>))}</ul>
        </div></Reveal>
      </div>
    </Section>
  );
}
