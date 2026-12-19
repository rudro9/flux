import { useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";
import QRCode from "qrcode";

/** Renders the QR as our own SVG (no innerHTML). The reveal animation is skipped for reduced-motion users. */
export default function QrCodeView({ value }: { value: string }) {
  const reduce = useReducedMotion();
  const { size, path } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.data[y * n + x]) d += `M${x} ${y}h1v1h-1z`;
    return { size: n, path: d };
  }, [value]);
  return (
    <motion.svg
      viewBox={`-2 -2 ${size + 4} ${size + 4}`} role="img" aria-label="QR code that opens Flux on the receiving device"
      className="mx-auto w-48 rounded-2xl shadow-[0_0_40px_rgba(179,207,229,.25)]"
      initial={reduce ? false : { opacity: 0, scale: 0.92, clipPath: "inset(0 0 100% 0)" }}
      animate={{ opacity: 1, scale: 1, clipPath: "inset(0 0 0% 0)" }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
    >
      <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#F6FAFD" />
      <path d={path} fill="#0A1931" shapeRendering="crispEdges" />
    </motion.svg>
  );
}
