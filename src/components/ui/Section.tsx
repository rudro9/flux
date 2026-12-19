import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

interface SectionProps { id: string; eyebrow: string; title: string; intro?: string; children: ReactNode }

export default function Section({ id, eyebrow, title, intro, children }: SectionProps) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-24 px-6 py-24">
      <Reveal className="mx-auto mb-14 max-w-2xl text-center">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-ocean">{eyebrow}</p>
        <h2 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h2>
        {intro && <p className="mt-5 leading-relaxed text-powder/85">{intro}</p>}
      </Reveal>
      {children}
    </section>
  );
}

export const card = "rounded-3xl border border-powder/15 bg-midnight/50 p-7 backdrop-blur-md";
