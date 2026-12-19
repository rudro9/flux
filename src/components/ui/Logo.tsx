import { useId } from "react";
import { motion } from "motion/react";

/** Flux symbol paths (from the approved logo pack). Single source of truth. */
export const FLUX_PATHS = [
  "M70 168 C91 90 158 42 251 42 C303 42 345 29 389 8 C377 65 337 102 274 111 C215 120 164 100 119 132 C98 146 83 160 70 168 Z",
  "M42 330 C62 250 111 195 181 181 C233 170 284 187 330 163 C355 150 375 131 392 109 C382 171 346 213 291 228 C241 242 193 220 148 244 C103 268 70 308 42 330 Z",
];

interface SymbolProps { className?: string; animate?: boolean }

export function FluxSymbol({ className, animate = false }: SymbolProps) {
  const id = useId();
  return (
    <svg viewBox="30 0 376 340" className={className} role="img" aria-label="Flux">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6FAFD" />
          <stop offset=".42" stopColor="#B3CFE5" />
          <stop offset="1" stopColor="#4A7FA7" />
        </linearGradient>
      </defs>
      {FLUX_PATHS.map((d, i) =>
        animate ? (
          <motion.path
            key={i} d={d} fill={`url(#${id})`} stroke="#B3CFE5" strokeWidth={2} strokeLinejoin="round"
            pathLength={1} strokeDasharray={1}
            initial={{ strokeDashoffset: 1, fillOpacity: 0 }}
            animate={{ strokeDashoffset: 0, fillOpacity: 1 }}
            transition={{
              strokeDashoffset: { duration: 1.1, delay: i * 0.25, ease: "easeInOut" },
              fillOpacity: { duration: 0.6, delay: 0.9 + i * 0.25 },
            }}
          />
        ) : (
          <path key={i} d={d} fill={`url(#${id})`} />
        ),
      )}
    </svg>
  );
}

/** Symbol + wordmark lockup for the navbar and footer. */
export function FluxLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <FluxSymbol className="h-7 w-auto" />
      <span className="font-display text-xl font-medium tracking-wide text-snow">Flux</span>
    </span>
  );
}
