/** Écrit un MP4 à une seule piste H.264, à cadence fixe, depuis les images encodées par WebCodecs. */

export interface Sample { data: Uint8Array<ArrayBuffer>; key: boolean }
export interface Track { width: number; height: number; fps: number; /** Boîte avcC fournie par l'encodeur. */ avcc: Uint8Array; samples: Sample[] }

const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u32 = (...values: number[]) => {
  const view = new DataView(new ArrayBuffer(values.length * 4));
  values.forEach((v, i) => view.setUint32(i * 4, v));
  return new Uint8Array(view.buffer);
};
const u16 = (...values: number[]) => new Uint8Array(values.flatMap((v) => [(v >> 8) & 255, v & 255]));
const text = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
const zeros = (n: number) => new Uint8Array(n);
const box = (type: string, ...parts: Uint8Array[]) => {
  const body = join(parts);
  return join([u32(body.length + 8), text(type), body]);
};
/** Boîte avec version 0 et drapeaux. */
const full = (type: string, flags: number, ...parts: Uint8Array[]) => box(type, u32(flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

export function mp4({ width, height, fps, avcc, samples }: Track): Blob {
  const TICK = 512;
  const scale = fps * TICK;
  const duration = samples.length * TICK;
  const ms = Math.round((samples.length * 1000) / fps);
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));

  const ftyp = box("ftyp", text("isom"), u32(512), text("isomiso2avc1mp41"));
  const avc1 = box(
    "avc1", zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff),
    box("avcC", avcc),
    // Couleurs BT.709, plage limitée : sans elles, certains lecteurs délavent l'image.
    box("colr", text("nclx"), u16(1, 1, 1), zeros(1)),
  );
  const moov = (offset: number) =>
    box("moov",
      full("mvhd", 0, u32(0, 0, 1000, ms, 0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
      box("trak",
        full("tkhd", 3, u32(0, 0, 1, 0, ms), zeros(16), MATRIX, u32(width * 65536, height * 65536)),
        box("mdia",
          full("mdhd", 0, u32(0, 0, scale, duration), u16(0x55c4, 0)),
          full("hdlr", 0, u32(0), text("vide"), zeros(12), text("Vigie\0")),
          box("minf",
            full("vmhd", 1, zeros(8)),
            box("dinf", full("dref", 0, u32(1), full("url ", 1))),
            box("stbl",
              full("stsd", 0, u32(1), avc1),
              full("stts", 0, u32(1, samples.length, TICK)),
              full("stss", 0, u32(keys.length, ...keys)),
              full("stsc", 0, u32(1, 1, samples.length, 1)),
              full("stsz", 0, u32(0, samples.length, ...samples.map((s) => s.data.length))),
              full("stco", 0, u32(1, offset)))))));

  // L'index passe avant les images : la vidéo démarre sans attendre la fin du téléchargement.
  const offset = ftyp.length + moov(0).length + 8;
  const size = samples.reduce((n, s) => n + s.data.length, 0);
  return new Blob([ftyp, moov(offset), u32(size + 8), text("mdat"), ...samples.map((s) => s.data)], { type: "video/mp4" });
}
