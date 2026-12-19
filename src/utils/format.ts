export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}
export const formatSpeed = (bps: number): string => `${formatBytes(bps)}/s`;
export function formatEta(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return "calculating…";
  if (sec < 1) return "almost done";
  if (sec < 60) return `about ${Math.ceil(sec)} s left`;
  const m = Math.floor(sec / 60);
  return m < 60 ? `about ${m} min ${Math.round(sec % 60)} s left` : `about ${Math.floor(m / 60)} h ${m % 60} min left`;
}
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
