import { RATE } from "../data/sounds";

export function encodeWav(pcm: Float32Array): Uint8Array {
  const n = pcm.length;
  const buffer = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buffer);
  const tag = (offset: number, text: string) => {
    for (let i = 0; i < 4; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  tag(0, "RIFF");
  view.setUint32(4, 36 + n * 2, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(44 + i * 2, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
  }
  return new Uint8Array(buffer);
}

export function decodeWavPcm(bytes: Uint8Array): { pcm: Float32Array; rate: number } | null {
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (o: number, n: number) => String.fromCharCode(...bytes.subarray(o, o + n));
  if (ascii(0, 4) !== "RIFF" || ascii(8, 4) !== "WAVE") return null;
  let offset = 12;
  let channels = 0;
  let rate = 0;
  let bits = 0;
  let format = 0;
  let data: Uint8Array | null = null;
  while (offset + 8 <= bytes.length) {
    const id = ascii(offset, 4);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (body + size > bytes.length) return null;
    if (id === "fmt " && size >= 16) {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      rate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
    } else if (id === "data") {
      data = bytes.subarray(body, body + size);
      break;
    }
    offset = body + size + (size & 1);
  }
  if (!data || format !== 1 || bits !== 16 || channels < 1) return null;
  const frames = Math.floor(data.length / (2 * channels));
  const pcm = new Float32Array(frames);
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += dv.getInt16((i * channels + c) * 2, true);
    pcm[i] = sum / channels / 32768;
  }
  return { pcm, rate };
}

export function rmsDb(pcm: Float32Array): number {
  if (!pcm.length) return -Infinity;
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  const rms = Math.sqrt(sum / pcm.length);
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

export function peakDb(pcm: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

export function normalizeLoudness(pcm: Float32Array, targetRmsDb = -13, peakCeilingDb = -1.5): Float32Array {
  const out = new Float32Array(pcm);
  const rms = rmsDb(out);
  if (!Number.isFinite(rms)) return out;
  let gain = 10 ** ((targetRmsDb - rms) / 20);
  const peak = 10 ** (peakDb(out) / 20);
  const ceiling = 10 ** (peakCeilingDb / 20);
  if (peak * gain > ceiling) gain = ceiling / Math.max(peak, 1e-9);
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

export function padMinDuration(pcm: Float32Array, minSecs: number, rate = RATE): Float32Array {
  const need = Math.ceil(minSecs * rate);
  if (pcm.length >= need) return pcm;
  const out = new Float32Array(need);
  out.set(pcm);
  return out;
}

export function trimMaxDuration(pcm: Float32Array, maxSecs: number, rate = RATE): { pcm: Float32Array; cut: boolean } {
  const max = Math.floor(maxSecs * rate);
  if (pcm.length <= max) return { pcm, cut: false };
  const out = pcm.slice(0, max);
  const fade = Math.min(out.length, Math.floor(0.012 * rate));
  for (let i = 0; i < fade; i++) out[out.length - fade + i] *= 1 - i / fade;
  return { pcm: out, cut: true };
}
