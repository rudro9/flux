import { ChevronDown } from "lucide-react";
import Section, { Reveal } from "../ui/Section";

const FAQ = [
  ["How do transfers work?", "One device creates a temporary session. The other joins with a code or QR and both confirm a verification code. Files are encrypted and sent device to device."],
  ["Are my files stored anywhere?", "Flux is designed so files are never saved on a server. They go from your device to the receiver's device only."],
  ["How does the encryption work?", "The two devices agree on a shared key with ECDH, derive encryption keys with HKDF, and encrypt data with AES-256-GCM. The signaling server never sees these keys."],
  ["Why might a relay be needed?", "Some networks block direct connections. A relay then forwards the encrypted traffic. It cannot read the files, but it can see that a connection exists."],
  ["What happens after a transfer?", "The session ends, connections close, keys are dropped from the app and the pairing code stops working. The receiver keeps their downloaded copy."],
  ["Which browsers are supported?", "Current versions of Chrome, Edge, Firefox and Safari. Saving very large files is smoothest in browsers with the File System Access API; others use a fallback."],
  ["What are the privacy limits?", "A direct connection can reveal your IP address to the other device, and Flux cannot delete a file once it has been received. It is private by design, not absolutely anonymous."],
];

export default function Faq() {
  return (
    <Section id="faq" eyebrow="FAQ" title="Good questions">
      <Reveal className="mx-auto max-w-3xl space-y-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group rounded-2xl border border-powder/15 bg-midnight/50 px-6 py-5 backdrop-blur-md">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-lg font-medium">
              {q}<ChevronDown className="shrink-0 text-ocean transition group-open:rotate-180" size={20} />
            </summary>
            <p className="mt-3 leading-relaxed text-powder/80">{a}</p>
          </details>
        ))}
      </Reveal>
    </Section>
  );
}
