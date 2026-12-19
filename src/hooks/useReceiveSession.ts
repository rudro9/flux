import { useCallback, useEffect, useRef, useState } from "react";
import { SignalingClient } from "../services/signaling/client";
import { ReceiverSession } from "../services/session";
import type { SessionStatus } from "../services/session";
import { createPeer } from "../services/webrtc/peer";
import type { Route } from "../services/webrtc/peer";
import { createBrowserSinkFactory } from "../services/transfer";
import type { FileMeta, Progress } from "../services/transfer";
import { SIGNALING_URL } from "../config";
import { normalizeCode } from "../utils/code";
import { friendlyError } from "../utils/errors";

export type ReceivePhase = "idle" | "joining" | SessionStatus;
export interface ReceiveState {
  phase: ReceivePhase; sas?: string; sasConfirmed: boolean; offer: FileMeta[] | null; progress?: Progress; route?: Route; error?: string;
}
const INITIAL: ReceiveState = { phase: "idle", sasConfirmed: false, offer: null };

export function useReceiveSession() {
  const [state, setState] = useState<ReceiveState>(INITIAL);
  const session = useRef<ReceiverSession | null>(null);
  const patch = useCallback((p: Partial<ReceiveState>) => setState((s) => ({ ...s, ...p })), []);

  const join = useCallback(async (rawCode: string, relayOnly: boolean) => {
    const code = normalizeCode(rawCode);
    if (!code) { setState({ ...INITIAL, phase: "failed", error: "That code doesn't look right. It has 8 letters and numbers." }); return; }
    setState({ ...INITIAL, phase: "joining" });
    try {
      const { client } = await SignalingClient.connect(SIGNALING_URL, code, "receiver");
      const s = new ReceiverSession({
        signaling: client, createPeer, relayOnly,
        onOffer: (offer) => patch({ offer }),
        events: {
          onStatus: (phase, detail) => patch({ phase, error: detail ? friendlyError(detail) : undefined }),
          onSas: (sas) => patch({ sas }),
          onProgress: (progress) => patch({ progress }),
          onRoute: (route) => patch({ route }),
        },
      });
      session.current = s;
      void s.run();
    } catch (e) {
      setState({ ...INITIAL, phase: "failed", error: friendlyError(e) });
    }
  }, [patch]);

  const confirmSas = useCallback((match: boolean) => { patch({ sasConfirmed: match }); session.current?.confirmSas(match); }, [patch]);

  /** Call directly from a click handler: the save/folder picker needs the user gesture. */
  const accept = useCallback(async (): Promise<string | null> => {
    const s = session.current;
    const offer = state.offer;
    if (!s || !offer) return null;
    try {
      const factory = await createBrowserSinkFactory(offer);
      await s.accept(factory);
      return null;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return null; // user dismissed the picker: stay on the offer
      return friendlyError(e);
    }
  }, [state.offer]);

  const decline = useCallback(() => session.current?.decline(), []);
  const cancel = useCallback(() => session.current?.cancel(), []);
  const reset = useCallback(() => { session.current = null; setState(INITIAL); }, []);
  useEffect(() => () => session.current?.cancel(), []);

  return { state, join, confirmSas, accept, decline, cancel, reset };
}
