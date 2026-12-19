import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { UploadCloud } from "lucide-react";
import { btnGhost } from "../ui/styles";

export default function Dropzone({ onFiles, onNotice, disabled }: { onFiles: (f: File[]) => void; onNotice: (m: string) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setOver(false);
    if (disabled) return;
    const files: File[] = [];
    let skippedFolder = false;
    for (const item of Array.from(e.dataTransfer.items)) {
      if (item.kind !== "file") continue;
      if (item.webkitGetAsEntry?.()?.isDirectory) { skippedFolder = true; continue; }
      const f = item.getAsFile();
      if (f) files.push(f);
    }
    if (skippedFolder) onNotice("Folders aren't supported yet. Select the files inside instead.");
    if (files.length) onFiles(files);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${over ? "border-powder bg-powder/10" : "border-powder/25"}`}
    >
      <UploadCloud size={36} className="text-powder" />
      <p className="font-display text-lg font-medium">Drop files here</p>
      <p className="text-sm text-powder/70">or</p>
      <button type="button" className={btnGhost} disabled={disabled} onClick={() => input.current?.click()}>Choose files</button>
      <input ref={input} type="file" multiple hidden onChange={(e) => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
    </div>
  );
}
