import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { btnGhost } from "../ui/styles";

/** Camera QR scanner. Calls onCode with whatever text the QR holds; the caller validates it. */
export default function QrScanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(onCode);
  callback.current = onCode;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const scan = () => {
          if (stopped || !ctx) return;
          if (v.videoWidth > 0) {
            const scale = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * scale);
            canvas.height = Math.round(v.videoHeight * scale);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const hit = jsQR(img.data, img.width, img.height);
            if (hit?.data) { callback.current(hit.data); return; }
          }
          timer = window.setTimeout(scan, 200);
        };
        scan();
      } catch {
        setError("Couldn't open the camera. Allow camera access in your browser, or type the code instead.");
      }
    })();

    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <div className="text-center">
      {error ? <p className="mb-4 text-sm text-powder">{error}</p> : (
        <video ref={video} playsInline muted className="mx-auto aspect-square w-full max-w-xs rounded-3xl bg-deep object-cover" />
      )}
      <p className="mt-3 text-sm text-powder/70">Point the camera at the QR code on the sender's screen.</p>
      <button className={`${btnGhost} mt-4`} onClick={onClose}>Close camera</button>
    </div>
  );
}
