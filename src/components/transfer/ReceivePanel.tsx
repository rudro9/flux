import { useCallback, useEffect, useState } from "react";
import { ScanLine } from "lucide-react";
import type { useReceiveSession } from "../../hooks/useReceiveSession";
import { formatCode, normalizeCode } from "../../utils/code";
import { btnGhost, btnPrimary, inputCls } from "../ui/styles";
import FileList from "./FileList";
import ProgressCard from "./ProgressCard";
import QrScanner from "./QrScanner";
import SasCheck from "./SasCheck";
import SessionEnded from "./SessionEnded";

type Props = { r: ReturnType<typeof useReceiveSession>; prefill?: string };

/** Accepts a bare code or a Flux join link (from the QR code). */
function extractCode(text: string): string | null {
  const m = text.match(/#join=([A-Za-z0-9-]+)/);
  return normalizeCode(m ? m[1] : text);
}

export default function ReceivePanel({ r, prefill = "" }: Props) {
  const { state } = r;
  const [code, setCode] = useState(prefill);
  const [relayOnly, setRelayOnly] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  useEffect(() => { if (prefill) setCode(prefill); }, [prefill]);

  const onScan = useCallback((text: string) => {
    const c = extractCode(text);
    if (c) { setScanning(false); setCode(formatCode(c)); void r.join(c, relayOnly); }
  }, [r, relayOnly]);

  const onAccept = async () => { setAcceptError(null); setAcceptError(await r.accept()); };
  const again = () => { setCode(""); r.reset(); };

  switch (state.phase) {
    case "idle":
      if (scanning) return <QrScanner onCode={onScan} onClose={() => setScanning(false)} />;
      return (
        <div className="space-y-5">
          <p className="text-center text-sm text-powder/80">Enter the 8-character code shown on the sender's screen.</p>
          <input
            className={inputCls} value={code} placeholder="ABCD-EFGH" maxLength={9} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            aria-label="Pairing code" onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && normalizeCode(code)) void r.join(code, relayOnly); }}
          />
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-deep/30 p-4 text-sm text-powder/85">
            <input type="checkbox" className="mt-1" checked={relayOnly} onChange={(e) => setRelayOnly(e.target.checked)} />
            <span><strong className="text-snow">Relay-only mode.</strong> Hides your IP address from the other device. Can be slower.</span>
          </label>
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button className={btnPrimary} disabled={!normalizeCode(code)} onClick={() => void r.join(code, relayOnly)}>Connect</button>
            <button className={btnGhost} onClick={() => setScanning(true)}><ScanLine size={18} />Scan QR</button>
          </div>
        </div>
      );
    case "joining":
    case "waiting-for-peer":
      return <p className="text-center text-powder">Connecting securely…</p>;
    case "verifying":
      if (!state.sasConfirmed) return state.sas ? <SasCheck sas={state.sas} onAnswer={r.confirmSas} /> : <p className="text-center text-powder">Securing the connection…</p>;
      return <p className="text-center text-powder">Verified. Waiting for the sender to offer files…</p>;
    case "awaiting-accept":
      if (!state.offer) return <p className="text-center text-powder">Waiting for the sender to offer files…</p>;
      return (
        <div className="space-y-5">
          <h3 className="text-center font-display text-xl font-semibold">Incoming files</h3>
          <FileList files={state.offer} />
          <p className="text-center text-xs text-powder/60">Only accept files from someone you know. Names are shown as the sender provided them.</p>
          {acceptError && <p className="text-center text-sm text-powder" role="alert">{acceptError}</p>}
          <div className="flex flex-col justify-center gap-3 sm:flex-row">
            <button className={btnPrimary} onClick={() => void onAccept()}>Accept and choose where to save</button>
            <button className={btnGhost} onClick={r.decline}>Decline</button>
          </div>
        </div>
      );
    case "transferring":
      return <ProgressCard label="Receiving" progress={state.progress} route={state.route} onCancel={r.cancel} />;
    case "completed":
      return <SessionEnded role="receiver" onDone={again} />;
    default:
      return (
        <div className="text-center">
          <h3 className="font-display text-xl font-semibold">{state.phase === "cancelled" ? "Session cancelled" : "Couldn't complete"}</h3>
          <p className="mx-auto mt-3 max-w-md text-sm text-powder/85">{state.error ?? "The session ended."}</p>
          <button className={`${btnPrimary} mt-6`} onClick={again}>Try again</button>
        </div>
      );
  }
}
