import { MIN_SECS, RATE, type SoundId, SOUND_META } from "../data/sounds";
import { encodeWav, normalizeLoudness, padMinDuration, trimMaxDuration } from "./wav";

let shared: AudioContext | null = null;
let current: { source: AudioBufferSourceNode; stop: () => void } | null = null;
let playToken = 0;

export function audioContext(): AudioContext {
  if (!shared) shared = new AudioContext();
  return shared;
}

export function stopPlayback() {
  playToken += 1;
  current?.stop();
  current = null;
}

export async function playBytes(
  bytes: ArrayBuffer | Uint8Array,
  onLevel?: (level: number) => void,
  token = ++playToken,
): Promise<void> {
  current?.stop();
  current = null;
  const ctx = audioContext();
  if (ctx.state === "suspended") await ctx.resume();
  const copy = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes.slice(0);
  const buffer = await ctx.decodeAudioData(copy);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);
  analyser.connect(ctx.destination);
  const data = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  const tick = () => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
    onLevel?.(peak);
    raf = requestAnimationFrame(tick);
  };
  const done = new Promise<void>((resolve) => {
    source.onended = () => {
      cancelAnimationFrame(raf);
      onLevel?.(0);
      if (current?.source === source) current = null;
      resolve();
    };
  });
  current = {
    source,
    stop: () => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    },
  };
  source.start();
  tick();
  await done;
  if (token !== playToken) return;
}

export async function playUrl(url: string, onLevel?: (level: number) => void, token?: number): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not load ${url}`);
  await playBytes(await response.arrayBuffer(), onLevel, token);
}

export async function playSequence(
  urls: string[],
  onLevel?: (level: number) => void,
  gapMs = 180,
): Promise<void> {
  const token = ++playToken;
  for (const url of urls) {
    if (token !== playToken) return;
    await playUrl(url, onLevel, token);
    if (token !== playToken) return;
    await new Promise((resolve) => setTimeout(resolve, gapMs));
  }
}

export type ConvertResult = {
  bytes: Uint8Array;
  duration: number;
  cut: boolean;
  rmsDb: number;
};

export async function convertToPackWav(
  input: ArrayBuffer,
  id: SoundId,
  loudness: boolean,
): Promise<ConvertResult> {
  const ctx = audioContext();
  const decoded = await ctx.decodeAudioData(input.slice(0));
  const maxSecs = SOUND_META[id].maxSecs;
  const seconds = Math.min(decoded.duration, maxSecs);
  const frames = Math.max(1, Math.ceil(seconds * RATE));
  const offline = new OfflineAudioContext(1, frames, RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  let pcm: Float32Array = rendered.getChannelData(0).slice();
  const trimmed = trimMaxDuration(pcm, maxSecs);
  pcm = new Float32Array(trimmed.pcm);
  pcm = new Float32Array(padMinDuration(pcm, MIN_SECS));
  if (loudness) pcm = new Float32Array(normalizeLoudness(pcm));
  const bytes = encodeWav(pcm);
  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  const rms = Math.sqrt(sum / pcm.length);
  return {
    bytes,
    duration: pcm.length / RATE,
    cut: decoded.duration > maxSecs,
    rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity,
  };
}
