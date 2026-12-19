const MESSAGES: Record<string, string> = {
  "rate-limited": "Too many attempts. Wait a minute and try again.",
  "session-full": "Another device has already joined this session.",
  expired: "This code has expired. Ask the sender for a new one.",
  unauthorized: "This session couldn't be authorised.",
  unavailable: "Couldn't reach that session. Check the code, make sure the pairing server is running, or ask the sender to start a new one.",
  unreachable: "Can't reach the pairing server. Make sure it is running (npx wrangler dev in workers/signaling) and that VITE_SIGNALING_URL is correct.",
  "forbidden-origin": "The pairing server refused this website's address. Add it to ALLOWED_ORIGIN in workers/signaling/wrangler.toml and restart the server.",
  timeout: "The pairing server took too long to answer.",
  "create-failed": "Couldn't start a session. Check your connection and the server address.",
  "sas-mismatch": "The verification codes didn't match, so the session was cancelled.",
  "signaling-closed": "Lost contact with the pairing server.",
  "peer-failed": "The other device disconnected or failed.",
  "peer-closed": "The connection closed before the transfer finished.",
  "connect-timeout": "Couldn't connect to the other device in time. Try relay-only mode or another network.",
  "connection-failed": "The connection to the other device failed.",
  "negotiation-failed": "Couldn't set up the connection with the other device.",
  cancelled: "The transfer was cancelled.",
  declined: "The receiver declined the files.",
  integrity: "A file failed its integrity check and was discarded.",
  "crypto-failure": "A message failed its security check, so the transfer was stopped.",
  "invalid-offer": "The sender's file list was rejected (too large or malformed).",
  "limit-exceeded": "These files are too large to save in this browser. Use Chrome or Edge on desktop.",
  "size-mismatch": "The data received didn't match what was announced.",
  "sink-failure": "Couldn't save the file to your device.",
  "protocol-error": "The other device sent something unexpected, so the transfer was stopped.",
};

/** Maps internal error codes to plain language. Never includes file names or secrets. */
export function friendlyError(e: unknown): string {
  const code = typeof e === "string" ? e : e instanceof Error ? (e as { code?: string }).code ?? e.message : "";
  return MESSAGES[code] ?? "Something went wrong. Please try again.";
}
