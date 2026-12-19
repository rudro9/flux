import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2 } from "lucide-react";
import { btnPrimary } from "../ui/styles";

const DOTS = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);

/** Shows that the temporary SESSION has ended. It does not imply any remote file was deleted. */
export default function SessionEnded({ role, onDone }: { role: "sender" | "receiver"; onDone: () => void }) {
  const reduce = useReducedMotion();
  return (
    <div className="text-center">
      <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
        {!reduce && DOTS.map((a, i) => (
          <motion.span
            key={i} className="absolute h-2 w-2 rounded-full bg-powder"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{ x: Math.cos(a) * 64, y: Math.sin(a) * 64, opacity: 0, scale: 0.2 }}
            transition={{ duration: 1.4, delay: 0.3 + (i % 4) * 0.05, ease: "easeOut" }}
          />
        ))}
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5 }}>
          <CheckCircle2 size={64} className="text-powder" />
        </motion.div>
      </div>
      <h3 className="font-display text-2xl font-semibold">{role === "sender" ? "Files sent" : "Files received"}</h3>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-powder/85">
        The session has ended: the pairing code no longer works, the connection is closed, and the encryption keys have been released from this page.
        {role === "receiver" ? " The files you saved stay on this device." : " Nothing was stored on a server."}
      </p>
      <button className={`${btnPrimary} mt-6`} onClick={onDone}>{role === "sender" ? "Send more" : "Receive more"}</button>
    </div>
  );
}
