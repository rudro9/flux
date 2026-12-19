import { useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { FluxSymbol } from "./Logo";

export default function Loader({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    const t = setTimeout(onDone, reduce ? 300 : 2400);
    return () => clearTimeout(t);
  }, [onDone, reduce]);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-midnight"
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.6, ease: "easeInOut" }}
      role="status" aria-label="Loading Flux"
    >
      <FluxSymbol className="h-28 w-auto drop-shadow-[0_0_30px_rgba(74,127,167,.5)]" animate={!reduce} />
      <motion.span
        className="mt-5 font-display text-3xl font-medium tracking-[0.2em] text-snow"
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.6 }}
      >
        Flux
      </motion.span>
      <div className="mt-8 h-0.5 w-44 overflow-hidden rounded-full bg-deep">
        <motion.div
          className="h-full bg-gradient-to-r from-ocean to-powder"
          initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: 2, ease: "easeInOut" }}
        />
      </div>
    </motion.div>
  );
}
