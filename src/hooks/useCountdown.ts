import { useEffect, useState } from "react";

export function useCountdown(expiresAt?: number): number {
  const [left, setLeft] = useState(() => (expiresAt ? expiresAt - Date.now() : 0));
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setLeft(expiresAt - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return left;
}
