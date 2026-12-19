/** Two devices linked by a stream of particles (SVG SMIL, no JS cost). */
const PATH = "M150 190 C 250 90, 350 290, 450 190";

export default function DeviceFlow() {
  return (
    <svg viewBox="0 0 600 380" className="mx-auto w-full max-w-xl" role="img" aria-label="Two devices exchanging data">
      <defs>
        <linearGradient id="dev" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B3CFE5" stopOpacity=".5" /><stop offset="1" stopColor="#4A7FA7" stopOpacity=".15" />
        </linearGradient>
      </defs>
      <rect x="60" y="110" width="110" height="160" rx="18" fill="url(#dev)" stroke="#B3CFE5" strokeOpacity=".5" />
      <rect x="430" y="140" width="120" height="100" rx="12" fill="url(#dev)" stroke="#B3CFE5" strokeOpacity=".5" />
      <rect x="445" y="245" width="90" height="8" rx="4" fill="#B3CFE5" fillOpacity=".35" />
      <path d={PATH} fill="none" stroke="#4A7FA7" strokeOpacity=".5" strokeDasharray="4 8" />
      {[0, 0.5, 1, 1.5, 2, 2.5].map((d) => (
        <circle key={d} r="4" fill="#F6FAFD" className="particle">
          <animateMotion dur="3s" begin={`${d}s`} repeatCount="indefinite" path={PATH} />
          <animate attributeName="opacity" values="0;1;1;0" dur="3s" begin={`${d}s`} repeatCount="indefinite" />
        </circle>
      ))}
    </svg>
  );
}
