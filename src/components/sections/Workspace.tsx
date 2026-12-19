import { Send, Download } from "lucide-react";
import Section, { Reveal, card } from "../ui/Section";

/** Honest status panel: the real Send/Receive workspace arrives with the transfer core. */
export default function Workspace() {
  return (
    <Section id="workspace" eyebrow="Transfer workspace" title="Send and receive" intro="The live workspace is being built next. Nothing on this page transfers files yet.">
      <div className="grid gap-6 md:grid-cols-2">
        {[{ Icon: Send, t: "Send", d: "Pick files, create a temporary session, share a pairing code or QR." },
          { Icon: Download, t: "Receive", d: "Enter a code or scan a QR, verify the other device, then accept the files." }].map(({ Icon, t, d }, i) => (
          <Reveal key={t} delay={i * 0.1}>
            <div className={`${card} h-full opacity-80`}>
              <Icon className="mb-4 text-powder" />
              <h3 className="font-display text-2xl font-semibold">{t}</h3>
              <p className="mt-2 text-powder/80">{d}</p>
              <span className="mt-5 inline-block rounded-full border border-powder/25 px-3 py-1 text-xs text-powder">In development</span>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
