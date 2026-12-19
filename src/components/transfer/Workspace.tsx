import { useEffect, useState } from "react";
import { Download, Send } from "lucide-react";
import Section, { card } from "../ui/Section";
import { useReceiveSession } from "../../hooks/useReceiveSession";
import { useSendSession } from "../../hooks/useSendSession";
import { SIGNALING_URL } from "../../config";
import { SignalingClient } from "../../services/signaling/client";
import { btnGhost } from "../ui/styles";
import SendPanel from "./SendPanel";
import ReceivePanel from "./ReceivePanel";

type Tab = "send" | "receive";
const IDLE_OR_DONE = ["idle", "completed", "cancelled", "failed"];

function unsupportedReason(): string | null {
  if (!window.isSecureContext) return "Flux needs a secure (HTTPS) page to use encryption and the camera.";
  if (typeof RTCPeerConnection === "undefined") return "This browser doesn't support WebRTC, which Flux needs for direct transfers.";
  if (!crypto?.subtle) return "This browser doesn't support the Web Crypto API that Flux needs.";
  if (!SIGNALING_URL) return "The pairing server isn't configured yet (set VITE_SIGNALING_URL, see docs/DEPLOYMENT.md).";
  return null;
}

export default function Workspace() {
  const [tab, setTab] = useState<Tab>("send");
  const [prefill, setPrefill] = useState("");
  const send = useSendSession();
  const recv = useReceiveSession();
  const busy = !IDLE_OR_DONE.includes(send.state.phase) || !IDLE_OR_DONE.includes(recv.state.phase);
  const problem = unsupportedReason();
  const [server, setServer] = useState<"checking" | "ok" | "down">("checking");
  const checkServer = () => {
    setServer("checking");
    void SignalingClient.checkHealth(SIGNALING_URL).then((ok) => setServer(ok ? "ok" : "down"));
  };
  useEffect(() => { if (SIGNALING_URL) checkServer(); }, []);

  // Dropping a file outside the drop zone would make the browser open it and leave the page. Stop that.
  useEffect(() => {
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => { window.removeEventListener("dragover", stop); window.removeEventListener("drop", stop); };
  }, []);

  // A QR code / shared link opens #join=CODE. Read it once, then remove it from the address bar and history.
  useEffect(() => {
    const m = location.hash.match(/^#join=([A-Za-z0-9-]+)$/);
    if (!m) return;
    setTab("receive");
    setPrefill(m[1]);
    history.replaceState(null, "", location.pathname + location.search);
    document.getElementById("workspace")?.scrollIntoView();
  }, []);

  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const tabCls = (t: Tab) =>
    `flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${tab === t ? "bg-snow text-midnight" : "text-powder hover:bg-powder/10"}`;

  return (
    <Section id="workspace" eyebrow="Transfer workspace" title="Send and receive" intro="Direct between devices. Encrypted on your device before anything leaves it.">
      <div className={`${card} mx-auto max-w-xl`}>
        {problem ? (
          <p className="text-center text-powder" role="alert">{problem}</p>
        ) : (
          <>
            {server === "down" && (
              <div className="mb-6 rounded-2xl border border-powder/25 bg-deep/50 p-4 text-center text-sm text-powder" role="alert">
                <p>Can't reach the pairing server at <code className="text-snow">{SIGNALING_URL}</code>.</p>
                <p className="mt-1 text-powder/75">Start it with <code className="text-snow">npx wrangler dev</code> in <code className="text-snow">workers/signaling</code>, then retry.</p>
                <button className={`${btnGhost} mt-3 px-4 py-2 text-sm`} onClick={checkServer}>Retry</button>
              </div>
            )}
            <div role="tablist" className="mb-8 flex gap-2 rounded-full bg-deep/50 p-1.5">
              <button role="tab" aria-selected={tab === "send"} disabled={busy && tab !== "send"} className={tabCls("send")} onClick={() => setTab("send")}><Send size={16} />Send</button>
              <button role="tab" aria-selected={tab === "receive"} disabled={busy && tab !== "receive"} className={tabCls("receive")} onClick={() => setTab("receive")}><Download size={16} />Receive</button>
            </div>
            {tab === "send" ? <SendPanel s={send} /> : <ReceivePanel r={recv} prefill={prefill} />}
          </>
        )}
      </div>
    </Section>
  );
}
