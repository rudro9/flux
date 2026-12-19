import { useState } from "react";
import { motion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import { btnGhost, btnPrimary } from "../ui/styles";

/** The short authentication string. Comparing it is what protects against a tampering server or network. */
export default function SasCheck({ sas, onAnswer }: { sas: string; onAnswer: (match: boolean) => void }) {
  const [answered, setAnswered] = useState(false);
  const answer = (m: boolean) => { setAnswered(true); onAnswer(m); };
  return (
    <div className="text-center">
      <ShieldCheck className="mx-auto mb-3 text-powder" size={30} />
      <h3 className="font-display text-xl font-semibold">Check this number on both devices</h3>
      <motion.p
        initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
        className="my-6 font-display text-6xl font-semibold tracking-[0.12em] text-snow" aria-label={`Verification number ${sas}`}
      >
        {sas}
      </motion.p>
      <p className="mx-auto max-w-sm text-sm leading-relaxed text-powder/80">
        If both screens show the same number, your connection is private. If they differ, someone may be interfering: choose "Doesn't match".
      </p>
      {answered ? (
        <p className="mt-6 text-sm text-powder">Waiting for the other device…</p>
      ) : (
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button className={btnPrimary} onClick={() => answer(true)}>It matches</button>
          <button className={btnGhost} onClick={() => answer(false)}>Doesn't match</button>
        </div>
      )}
    </div>
  );
}
