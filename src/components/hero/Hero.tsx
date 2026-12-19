import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import DeviceFlow from "./DeviceFlow";

const WORDS = ["Share.", "Receive.", "Disappear."];

export default function Hero() {
  const reduce = useReducedMotion();
  const rise = (delay: number) => ({
    initial: reduce ? false : { opacity: 0, y: 28 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <section id="home" className="relative flex min-h-screen flex-col items-center justify-center px-6 pb-16 pt-32 text-center">
      <h1 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl md:text-8xl">
        {WORDS.map((w, i) => (
          <motion.span
            key={w} {...rise(0.15 + i * 0.18)}
            className={`mr-[0.25em] inline-block last:mr-0 ${i === 2 ? "text-powder" : ""}`}
          >
            {w}
          </motion.span>
        ))}
      </h1>
      <motion.p {...rise(0.8)} className="mx-auto mt-7 max-w-xl text-base leading-relaxed text-powder/90 sm:text-lg">
        Your files. Your devices. Your privacy. Transfer anything directly between devices without cloud storage,
        accounts, or unnecessary data retention.
      </motion.p>
      <motion.div {...rise(1)} className="mt-9 flex flex-col gap-3 sm:flex-row">
        <a href="#workspace" className="inline-flex items-center justify-center gap-2 rounded-full bg-snow px-8 py-3.5 font-semibold text-midnight transition hover:bg-powder">
          Start Sharing <ArrowRight size={18} />
        </a>
        <a href="#how" className="inline-flex items-center justify-center rounded-full border border-powder/30 px-8 py-3.5 font-semibold text-snow transition hover:bg-powder/10">
          How It Works
        </a>
      </motion.div>
      <motion.div {...rise(1.2)} className="mt-14 w-full"><DeviceFlow /></motion.div>
    </section>
  );
}
