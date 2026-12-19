import { File as FileIcon, X } from "lucide-react";
import { formatBytes } from "../../utils/format";

interface Item { name: string; size: number; type: string }

export default function FileList({ files, onRemove }: { files: Item[]; onRemove?: (i: number) => void }) {
  const total = files.reduce((n, f) => n + f.size, 0);
  return (
    <div>
      <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className="flex items-center gap-3 rounded-2xl bg-deep/40 px-4 py-3">
            <FileIcon size={18} className="shrink-0 text-powder" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{f.name}</span>
              <span className="block text-xs text-powder/60">{formatBytes(f.size)} · {f.type || "unknown type"}</span>
            </span>
            {onRemove && (
              <button onClick={() => onRemove(i)} aria-label={`Remove ${f.name}`} className="rounded-full p-1.5 text-powder/70 hover:bg-powder/10 hover:text-snow">
                <X size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-powder/70">{files.length} file{files.length === 1 ? "" : "s"} · {formatBytes(total)}</p>
    </div>
  );
}
