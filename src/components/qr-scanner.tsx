"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraOff, X } from "lucide-react";

/**
 * Lecteur de QR code par la caméra (arrière de préférence). Fonctionne sur téléphone, tablette et PC,
 * en HTTPS (ou localhost), et hors ligne : la lecture se fait entièrement dans le navigateur.
 * Le même QR peut être détecté plusieurs fois par seconde : l'appelant doit ignorer les doublons.
 */
export function QrScanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [error, setError] = useState("");

  useEffect(() => { onCodeRef.current = onCode; }, [onCode]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let frame = 0;
    let last = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("La caméra n’est pas disponible ici. Ouvrez l’application en HTTPS dans Chrome ou Safari.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        const tick = (time: number) => {
          if (stopped) return;
          frame = requestAnimationFrame(tick);
          if (time - last < 120 || video.readyState < 2 || !ctx) return;
          last = time;
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (!w || !h) return;
          const scale = Math.min(1, 640 / w);
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
          if (code?.data) onCodeRef.current(code.data);
        };
        frame = requestAnimationFrame(tick);
      } catch (e) {
        const name = e instanceof DOMException ? e.name : "";
        setError(
          name === "NotAllowedError" || name === "SecurityError"
            ? "Accès à la caméra refusé. Autorisez la caméra pour ce site dans le navigateur, puis réessayez."
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "Aucune caméra détectée sur cet appareil."
              : "Impossible de démarrer la caméra. Fermez les autres applications qui l’utilisent, puis réessayez.",
        );
      }
    }
    void start();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  if (error) {
    return (
      <div className="entry-check" role="alert">
        <div className="entry-icon invalid"><CameraOff size={28} /></div>
        <h3>Caméra indisponible</h3>
        <p>{error}</p>
        <button className="button secondary" type="button" onClick={onClose}>Fermer</button>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ position: "relative", borderRadius: 16, overflow: "hidden", background: "#111", aspectRatio: "4 / 3" }}>
        <video ref={videoRef} muted playsInline aria-label="Aperçu de la caméra" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        <div style={{ position: "absolute", inset: "16%", border: "3px solid var(--orange)", borderRadius: 16, boxShadow: "0 0 0 999px rgba(0,0,0,.38)", pointerEvents: "none" }} />
        <button className="icon-button" type="button" aria-label="Fermer la caméra" onClick={onClose} style={{ position: "absolute", top: 10, right: 10 }}>
          <X size={17} />
        </button>
      </div>
      <p className="muted small-text" style={{ textAlign: "center", marginTop: 8 }}>Placez le QR de la carte du membre dans le cadre.</p>
    </div>
  );
}
