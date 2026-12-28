export const SOUND_IDS = [
  "wake",
  "touch",
  "mics_off",
  "mics_on",
  "volume",
  "bluetooth_on",
  "bluetooth_off",
  "identify",
  "drop_in",
  "call_on",
  "call_off",
  "ring_in",
  "ring_out",
] as const;

export type SoundId = (typeof SOUND_IDS)[number];

export const SOUND_META: Record<
  SoundId,
  { label: string; hint: string; maxSecs: number }
> = {
  wake: { label: "Wake", hint: "Plays when the wake word is heard. Keep it short.", maxSecs: 2 },
  touch: { label: "Action button", hint: "The Echo action / touch cue.", maxSecs: 2 },
  mics_off: { label: "Microphone off", hint: "Privacy mute on.", maxSecs: 5 },
  mics_on: { label: "Microphone on", hint: "Privacy mute off.", maxSecs: 5 },
  volume: { label: "Volume keys", hint: "Very short tick for volume up/down.", maxSecs: 2 },
  bluetooth_on: { label: "Bluetooth connected", hint: "A phone or speaker just connected.", maxSecs: 5 },
  bluetooth_off: { label: "Bluetooth disconnected", hint: "A Bluetooth device left.", maxSecs: 5 },
  identify: { label: "Identify beacon", hint: "Distinctive chime when Home Assistant asks which Echo this is.", maxSecs: 5 },
  drop_in: { label: "Drop In", hint: "Incoming Drop In chime.", maxSecs: 2 },
  call_on: { label: "Call connected", hint: "The call is up.", maxSecs: 2 },
  call_off: { label: "Call ended", hint: "The call hung up.", maxSecs: 5 },
  ring_in: { label: "Incoming ringtone", hint: "Loopable incoming call ring.", maxSecs: 30 },
  ring_out: { label: "Outgoing ringtone", hint: "Loopable ringback while calling out.", maxSecs: 30 },
};

export const PREVIEW_SEQUENCE: SoundId[] = ["wake", "touch", "mics_on"];

export const RATE = 48000;
export const MIN_SECS = 0.1;

export type PackSound = {
  id: SoundId;
  url: string;
  bytes: number;
  duration: number;
};

export type Pack = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  accent: string;
  wakeHint: string | null;
  soundCount: number;
  bytes: number;
  previewBytes: number;
  download: string;
  sounds: PackSound[];
};

export type Manifest = {
  site: string;
  packs: Pack[];
};

export function isSoundId(value: string): value is SoundId {
  return (SOUND_IDS as readonly string[]).includes(value);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(secs: number): string {
  return `${secs.toFixed(2)}s`;
}
