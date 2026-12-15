const TYPES = ["video/mp4;codecs=avc1.640034", "video/mp4;codecs=avc1.64002A", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

export const canRecord = () =>
  typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function" && TYPES.some((t) => MediaRecorder.isTypeSupported(t));

export interface Recording { pause(): void; resume(): void; cancel(): void; finish(): Promise<{ blob: Blob; extension: string }> }

/** Enregistre ce qui se dessine sur le canvas. Le MP4 passe d'abord : les réseaux sociaux l'acceptent sans conversion. */
export function record(canvas: HTMLCanvasElement, bitrate: number, onError: (message: string) => void): Recording {
  const stream = canvas.captureStream(60);
  const chunks: Blob[] = [];
  const stopTracks = () => stream.getTracks().forEach((t) => t.stop());
  let recorder: MediaRecorder | null = null;
  for (const mimeType of TYPES.filter((t) => MediaRecorder.isTypeSupported(t))) {
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
      recorder.start(1000);
      break;
    } catch {
      recorder = null;
    }
  }
  if (!recorder) {
    stopTracks();
    throw new Error("Aucun format vidéo utilisable");
  }
  const rec = recorder;
  let cancelled = false;
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onerror = () => {
    if (cancelled) return;
    cancelled = true;
    stopTracks();
    onError("L'encodeur vidéo du navigateur s'est arrêté. Essayez en 1080p, ou fermez les autres onglets qui lisent une vidéo.");
  };
  return {
    pause: () => { if (rec.state === "recording") rec.pause(); },
    resume: () => { if (rec.state === "paused") rec.resume(); },
    cancel: () => {
      cancelled = true;
      if (rec.state !== "inactive") rec.stop();
      stopTracks();
    },
    finish: () =>
      new Promise((resolve, reject) => {
        const done = () => {
          stopTracks();
          const type = rec.mimeType.split(";")[0] || "video/webm";
          const blob = new Blob(chunks, { type });
          if (blob.size) resolve({ blob, extension: type.includes("mp4") ? "mp4" : "webm" });
          else reject(new Error("Vidéo vide"));
        };
        if (rec.state === "inactive") done();
        else { rec.onstop = done; rec.stop(); }
      }),
  };
}

export function download(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}
