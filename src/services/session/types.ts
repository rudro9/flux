import type { Progress } from "../transfer";
import type { Route } from "../webrtc/peer";

export type SessionStatus =
  | "waiting-for-peer" | "verifying" | "connecting" | "awaiting-accept"
  | "transferring" | "completed" | "cancelled" | "failed";

export type SessionErrorCode = "sas-mismatch" | "signaling-closed" | "handshake-failed" | "peer-failed" | "cancelled";
export class SessionError extends Error {
  constructor(public readonly code: SessionErrorCode) { super(code); this.name = "SessionError"; }
}

export interface SessionEvents {
  onStatus?: (s: SessionStatus, detail?: string) => void;
  /** Short authentication string both users must compare out loud or on screen. */
  onSas?: (sas: string) => void;
  onProgress?: (p: Progress) => void;
  onRoute?: (r: Route) => void;
}
