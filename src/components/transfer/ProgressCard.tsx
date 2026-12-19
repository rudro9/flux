import { motion } from "motion/react";
import { Radio, Zap } from "lucide-react";
import type { Progress } from "../../services/transfer";
import type { Route } from "../../services/webrtc/peer";
import { formatBytes, formatEta, formatSpeed } from "../../utils/format";
import { btnGhost } from "../ui/styles";

export default function ProgressCard({ label, progress, route, onCancel }: { label: string; progress?: Progress; route?: Route; onCancel: () => void }) {
  const pct = Math.round((progress?.fraction ?? 0) * 100);
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold">{label}</h3>
        {route && route !== "unknown" && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-powder/25 px-3 py-1 text-xs text-powder">
            {route === "direct" ? <Zap size={14} /> : <Radio size={14} />}
            {route === "direct" ? "Direct connection" : "Via encrypted relay"}
          </span>
        )}
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-deep" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <motion.div className="h-full rounded-full bg-gradient-to-r from-ocean to-powder" animate={{ width: `${pct}%` }} transition={{ duration: 0.25 }} />
      </div>
      <p className="mt-3 flex flex-wrap justify-between gap-2 text-sm text-powder/80">
        <span>{progress ? `${formatBytes(progress.transferred)} of ${formatBytes(progress.total)} · ${pct}%` : "Starting…"}</span>
        {progress && progress.bytesPerSecond > 0 && <span>{formatSpeed(progress.bytesPerSecond)} · {formatEta(progress.etaSeconds)}</span>}
      </p>
      <div className="mt-6 text-center"><button className={btnGhost} onClick={onCancel}>Cancel transfer</button></div>
    </div>
  );
}
