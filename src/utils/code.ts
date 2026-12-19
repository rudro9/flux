/** Same rules as the server: 8 symbols, no I/O/0/1. Returns null if the input can't be a valid code. */
export function normalizeCode(input: string): string | null {
  const c = input.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : null;
}
export const formatCode = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`;
