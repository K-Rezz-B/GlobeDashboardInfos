import { mp4, type Sample } from "./mp4";

const CODECS = ["avc1.640034", "avc1.640033", "avc1.64002a", "avc1.4d0034", "avc1.42003e"];

async function configure(width: number, height: number, fps: number, bitrate: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, framerate: fps, bitrate, latencyMode: "quality", avc: { format: "avc" } };
    const ok = await VideoEncoder.isConfigSupported(config).then((r) => r.supported, () => false);
    if (ok) return config;
  }
  return null;
}

export interface ExportJob {
  canvas: HTMLCanvasElement;
  fps: number;
  bitrate: number;
  /** Durée de la vidéo, en secondes. */
  seconds: number;
  /** Dessine l'image suivante ; `dt` en millisecondes. */
  draw(dt: number): void;
  signal: AbortSignal;
}

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Fabrique la vidéo image par image : cadence exacte et aucune image perdue, même sur une machine lente.
 * Renvoie `null` si le navigateur n'a pas d'encodeur H.264 (l'appelant se rabat sur MediaRecorder).
 */
export async function exportVideo({ canvas, fps, bitrate, seconds, draw, signal }: ExportJob): Promise<Blob | null> {
  const { width, height } = canvas;
  const config = await configure(width, height, fps, bitrate);
  if (!config) return null;
  const samples: Sample[] = [];
  let avcc: Uint8Array | null = null;
  let failure: unknown = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const d = meta?.decoderConfig?.description;
      if (d && !avcc) avcc = d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array((d as ArrayBufferView).buffer, (d as ArrayBufferView).byteOffset, (d as ArrayBufferView).byteLength).slice();
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, key: chunk.type === "key" });
    },
    error: (e) => { failure = e; },
  });
  try {
    encoder.configure(config);
    const total = Math.round(seconds * fps);
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      draw(i ? 1000 / fps : 0);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      frame.close();
      // Laisse l'encodeur suivre et l'interface répondre (progression, annulation).
      while (encoder.encodeQueueSize > 3 && !failure) await pause();
      if (i % 4 === 0) await pause();
    }
    await encoder.flush();
    signal.throwIfAborted();
    if (failure) throw failure;
    if (!avcc || !samples.length) throw new Error("L'encodeur n'a rien produit");
    return mp4({ width, height, fps, avcc, samples });
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
}
