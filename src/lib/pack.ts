import { SOUND_IDS, isSoundId, type SoundId } from "../data/sounds";
import { decodeWavPcm } from "./wav";
import { readUstar, writeUstar } from "./tar";

export type PackFileSound = {
  id: SoundId;
  bytes: Uint8Array;
  duration: number;
  rate: number;
  channels: number;
  bits: number;
  format: number;
};

export type ParsedPack = {
  name: string;
  sounds: PackFileSound[];
  issues: string[];
};

function wavInfo(bytes: Uint8Array) {
  const decoded = decodeWavPcm(bytes);
  if (!decoded) return null;
  return decoded;
}

export function writeSoundpack(name: string, files: { id: SoundId; bytes: Uint8Array }[]): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify({ hassmic_sounds: 1, name }));
  return writeUstar([
    { path: "pack.json", bytes: json },
    ...files.map((file) => ({ path: `${file.id}.wav`, bytes: file.bytes })),
  ]);
}

export function readSoundpack(buffer: Uint8Array): ParsedPack {
  const issues: string[] = [];
  let entries;
  try {
    entries = readUstar(buffer);
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : "not a tar file");
  }
  if (!entries.length) throw new Error("empty archive");
  if (entries[0]?.path !== "pack.json") issues.push("pack.json is not the first entry");
  const meta = entries.find((entry) => entry.path === "pack.json");
  if (!meta) throw new Error("not a sound pack");
  let head: unknown;
  try {
    head = JSON.parse(new TextDecoder().decode(meta.bytes));
  } catch {
    throw new Error("not a sound pack");
  }
  if (
    !head ||
    typeof head !== "object" ||
    (head as { hassmic_sounds?: unknown }).hassmic_sounds !== 1 ||
    typeof (head as { name?: unknown }).name !== "string"
  ) {
    throw new Error("not a sound pack");
  }
  const name = (head as { name: string }).name;
  const sounds: PackFileSound[] = [];
  for (const entry of entries) {
    if (!entry.path.endsWith(".wav")) continue;
    const id = entry.path.slice(0, -4);
    if (!isSoundId(id)) {
      issues.push(`ignored unknown entry ${entry.path}`);
      continue;
    }
    const decoded = wavInfo(entry.bytes);
    if (!decoded) {
      issues.push(`${id}.wav is not a readable PCM WAV`);
      continue;
    }
    const duration = decoded.pcm.length / decoded.rate;
    sounds.push({
      id,
      bytes: entry.bytes,
      duration,
      rate: decoded.rate,
      channels: 1,
      bits: 16,
      format: 1,
    });
    if (decoded.rate !== 48000) issues.push(`${id}.wav is ${decoded.rate} Hz, Echo needs 48000 Hz`);
  }
  const missing = SOUND_IDS.filter((id) => !sounds.some((sound) => sound.id === id));
  if (missing.length) issues.push(`pack does not include: ${missing.join(", ")}`);
  return { name, sounds, issues };
}

export function downloadBlob(bytes: Uint8Array, filename: string, type: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function slugName(name: string): string {
  return name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "sounds";
}
