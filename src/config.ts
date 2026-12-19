/** Base URL of the signaling Worker (see .env.example). Not a secret. */
export const SIGNALING_URL: string = (import.meta.env.VITE_SIGNALING_URL as string | undefined)?.trim() ?? "";
