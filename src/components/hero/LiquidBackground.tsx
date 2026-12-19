/** Layered liquid-marble background: pure CSS/SVG, transform-only animation. */
const WAVE =
  "M0 220 C150 120 300 320 450 220 C600 120 750 320 900 220 C1050 120 1200 320 1350 220 C1500 120 1650 320 1800 220 L1800 600 L0 600 Z";

export default function LiquidBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-midnight" aria-hidden="true">
      <div className="blob-a absolute -left-1/4 top-0 h-[70vh] w-[70vw] rounded-full bg-deep opacity-70 blur-[110px]" />
      <div className="blob-b absolute -right-1/4 -top-1/4 h-[80vh] w-[70vw] rounded-full bg-powder opacity-35 blur-[130px]" />
      <div className="blob-a absolute bottom-[-20%] left-1/4 h-[60vh] w-[60vw] rounded-full bg-ocean opacity-35 blur-[120px]" />
      <svg className="wave-1 absolute bottom-0 left-0 h-[55vh] w-[200%]" viewBox="0 0 1800 600" preserveAspectRatio="none">
        <path d={WAVE} fill="#1A3D63" fillOpacity=".55" />
      </svg>
      <svg className="wave-2 absolute bottom-0 left-0 h-[42vh] w-[200%]" viewBox="0 0 1800 600" preserveAspectRatio="none">
        <path d={WAVE} fill="#4A7FA7" fillOpacity=".28" transform="translate(0 40)" />
      </svg>
      <div className="absolute inset-0 bg-gradient-to-b from-midnight/50 via-transparent to-midnight/80" />
    </div>
  );
}
