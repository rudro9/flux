import { useCallback, useEffect, useRef, useState } from "react";
import { SignalingClient } from "../services/signaling/client";
import { SenderSession } from "../services/session";
import type { SessionStatus } from "../services/session";
import { createPeer } from "../services/webrtc/peer";
import type { Route } from "../services/webrtc/peer";
import type { Progress } from "../services/transfer";
import { SIGNALING_URL } from "../config";
import { friendlyError } from "../utils/errors";

export type SendPhase = "idle" | "creating" | SessionStatus;
export interface SendState {
  phase: SendPhase; code?: string; expiresAt?: number; sas?: string; progress?: Progress; route?: Route; detail?: string; error?: string;
}

/** The sender token lives only in this closure (never in storage or the URL). */
export function useSendSession() {
  const [state, setState] = useState<SendState>({ phase: "idle" });
  const session = useRef<SenderSession | null>(null);
  const patch = useCallback((p: Partial<SendState>) => setState((s) => ({ ...s, ...p })), []);

  const start = useCallback(async (files: File[], relayOnly: boolean) => {
    setState({ phase: "creating" });
    try {
      const created = await SignalingClient.createSession(SIGNALING_URL);
      const { client } = await SignalingClient.connect(SIGNALING_URL, created.code, "sender", created.senderToken);
      const s = new SenderSession({
        signaling: client, createPeer, files, relayOnly,
        events: {
          onStatus: (phase, detail) => patch({ phase, detail, error: detail ? friendlyError(detail) : undefined }),
          onSas: (sas) => patch({ sas }),
          onProgress: (progress) => patch({ progress }),
          onRoute: (route) => patch({ route }),
        },
      });
      session.current = s;
      setState({ phase: "waiting-for-peer", code: created.code, expiresAt: created.expiresAt });
      void s.run();
    } catch (e) {
      setState({ phase: "failed", error: friendlyError(e) });
    }
  }, [patch]);

  const confirmSas = useCallback((match: boolean) => session.current?.confirmSas(match), []);
  const cancel = useCallback(() => session.current?.cancel(), []);
  const reset = useCallback(() => { session.current = null; setState({ phase: "idle" }); }, []);
  useEffect(() => () => session.current?.cancel(), []);

  return { state, start, confirmSas, cancel, reset };
}
