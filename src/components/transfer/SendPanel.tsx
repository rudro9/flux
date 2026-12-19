import { useState } from "react";
import { Copy, Check } from "lucide-react";
import type { useSendSession } from "../../hooks/useSendSession";
import { useCountdown } from "../../hooks/useCountdown";
import { DEFAULT_LIMITS } from "../../services/transfer";
import { formatBytes, formatCountdown } from "../../utils/format";
import { formatCode } from "../../utils/code";
import { btnGhost, btnPrimary } from "../ui/styles";
import Dropzone from "./Dropzone";
import FileList from "./FileList";
import ProgressCard from "./ProgressCard";
import QrCodeView from "./QrCodeView";
import SasCheck from "./SasCheck";
import SessionEnded from "./SessionEnded";

type Props = { s: ReturnType<typeof useSendSession> };

export default function SendPanel({ s }: Props) {
  const { state } = s;
  const [files, setFiles] = useState<File[]>([]);
  const [relayOnly, setRelayOnly] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const left = useCountdown(state.expiresAt);

  const addFiles = (incoming: File[]) => {
    const next = [...files];
    for (const f of incoming) if (!next.some((x) => x.name === f.name && x.size === f.size && x.lastModified === f.lastModified)) next.push(f);
    const total = next.reduce((n, f) => n + f.size, 0);
    if (next.length > DEFAULT_LIMITS.maxFiles) return setNotice(`You can send up to ${DEFAULT_LIMITS.maxFiles} files at once.`);
    if (next.some((f) => f.size > DEFAULT_LIMITS.maxFileSize)) return setNotice(`Each file can be up to ${formatBytes(DEFAULT_LIMITS.maxFileSize)}.`);
    if (total > DEFAULT_LIMITS.maxTotalSize) return setNotice(`The total can be up to ${formatBytes(DEFAULT_LIMITS.maxTotalSize)}.`);
    setNotice(null);
    setFiles(next);
  };

  const joinUrl = state.code ? `${location.origin}${location.pathname}#join=${state.code}` : "";
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(joinUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  };
  const again = () => { setFiles([]); s.reset(); };

  switch (state.phase) {
    case "idle":
    case "creating":
      return (
        <div className="space-y-5">
          <Dropzone onFiles={addFiles} onNotice={setNotice} disabled={state.phase === "creating"} />
          {notice && <p className="text-center text-sm text-powder" role="status">{notice}</p>}
          {files.length > 0 && <FileList files={files} onRemove={(i) => setFiles(files.filter((_, k) => k !== i))} />}
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-deep/30 p-4 text-sm text-powder/85">
            <input type="checkbox" className="mt-1" checked={relayOnly} onChange={(e) => setRelayOnly(e.target.checked)} />
            <span><strong className="text-snow">Relay-only mode.</strong> Hides your IP address from the other device by sending everything through an encrypted relay. Can be slower.</span>
          </label>
          <div className="text-center">
            <button className={btnPrimary} disabled={files.length === 0 || state.phase === "creating"} onClick={() => void s.start(files, relayOnly)}>
              {state.phase === "creating" ? "Creating session…" : "Create session"}
            </button>
          </div>
        </div>
      );
    case "waiting-for-peer":
      return (
        <div className="text-center">
          <h3 className="font-display text-xl font-semibold">Ready to connect</h3>
          <p className="mt-2 text-sm text-powder/80">On the other device, open Flux and choose Receive. Enter this code or scan the QR.</p>
          <p className="my-5 font-display text-5xl font-semibold tracking-[0.18em]" aria-label={`Pairing code ${state.code}`}>{state.code ? formatCode(state.code) : ""}</p>
          {joinUrl && <QrCodeView value={joinUrl} />}
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button className={btnGhost} onClick={() => void copyLink()}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? "Copied" : "Copy link"}</button>
            <button className={btnGhost} onClick={s.cancel}>Cancel</button>
          </div>
          <p className="mt-4 text-xs text-powder/60">Waiting for the receiver… this code expires in {formatCountdown(left)}.</p>
        </div>
      );
    case "verifying":
      return state.sas ? <SasCheck sas={state.sas} onAnswer={s.confirmSas} /> : <p className="text-center text-powder">Securing the connection…</p>;
    case "connecting":
    case "awaiting-accept":
    case "transferring":
      return (
        <ProgressCard
          label={state.phase === "connecting" ? "Connecting…" : state.phase === "awaiting-accept" ? "Waiting for the receiver to accept…" : "Sending"}
          progress={state.progress} route={state.route} onCancel={s.cancel}
        />
      );
    case "completed":
      return <SessionEnded role="sender" onDone={again} />;
    default:
      return (
        <div className="text-center">
          <h3 className="font-display text-xl font-semibold">{state.phase === "cancelled" ? "Session cancelled" : "Transfer didn't finish"}</h3>
          <p className="mx-auto mt-3 max-w-md text-sm text-powder/85">{state.error ?? "The session ended."} No files were left on any server.</p>
          <button className={`${btnPrimary} mt-6`} onClick={again}>Start over</button>
        </div>
      );
  }
}
