export const RING_SLOTS = [
  "listen",
  "end",
  "think",
  "talk",
  "error",
  "timer",
  "timer_short",
  "volume",
  "assist_volume",
  "mute",
  "unmute",
  "dnd",
  "identify",
  "bt_pairing",
  "call_out",
  "call_in",
  "call_live",
  "call_end",
  "idle",
] as const;

export type RingSlot = (typeof RING_SLOTS)[number];

export const RING_SLOT_META: Record<RingSlot, { label: string; group: string; hint: string }> = {
  listen: { label: "Listening", group: "Voice", hint: "Turned towards whoever speaks. Accent LEDs 10 and 11." },
  end: { label: "Listening ends", group: "Voice", hint: "Once you stop speaking." },
  think: { label: "Thinking", group: "Voice", hint: "While the assistant works out the answer." },
  talk: { label: "Speaking", group: "Voice", hint: "While the reply plays." },
  error: { label: "Not understood", group: "Voice", hint: "Nothing heard, or the command failed." },
  timer: { label: "Timer ringing", group: "Timers", hint: "A finished timer." },
  timer_short: { label: "Timer behind a reply", group: "Timers", hint: "Short flash when a timer goes behind a conversation." },
  volume: { label: "Volume", group: "Volume", hint: "First-frame colours map across volume steps." },
  assist_volume: { label: "Voice reply volume", group: "Volume", hint: "Volume steps for spoken replies." },
  mute: { label: "Microphones off", group: "Status", hint: "Privacy mute on." },
  unmute: { label: "Microphones on", group: "Status", hint: "Played once when mute ends." },
  dnd: { label: "Do not disturb", group: "Status", hint: "Played once when DND turns on." },
  identify: { label: "Identify", group: "Status", hint: "Find which Echo this is." },
  bt_pairing: { label: "Bluetooth pairing", group: "Status", hint: "While phones can pair." },
  call_out: { label: "Calling", group: "Drop In", hint: "Outgoing Drop In." },
  call_in: { label: "Ringing", group: "Drop In", hint: "Incoming Drop In." },
  call_live: { label: "In a call", group: "Drop In", hint: "The call is up." },
  call_end: { label: "Call over", group: "Drop In", hint: "The call hung up." },
  idle: {
    label: "Not in use",
    group: "Standby",
    hint: "Idle / standby, while the Echo is waiting. Stock firmware leaves the ring dark.",
  },
};

export const CARD_STATES: { id: RingSlot; label: string }[] = [
  { id: "listen", label: "Listening" },
  { id: "think", label: "Thinking" },
  { id: "talk", label: "Speaking" },
  { id: "timer", label: "Timer" },
  { id: "identify", label: "Identify" },
  { id: "mute", label: "Mute" },
  { id: "error", label: "Error" },
  { id: "idle", label: "Not in use" },
];

export const SHOTS = ["halo", "lineup", "sequence", "trail"] as const;
export type ShotStyle = (typeof SHOTS)[number];

export type RingPackCard = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  accent: string;
  shot: ShotStyle;
  author: string;
  about: string;
  bytes: number;
  download: string;
  slots: RingSlot[];
  flag?: string;
  country?: string;
};

export type RingManifest = {
  site: string;
  packs: RingPackCard[];
};

export function isRingSlot(value: string): value is RingSlot {
  return (RING_SLOTS as readonly string[]).includes(value);
}

export function isShot(value: string): value is ShotStyle {
  return (SHOTS as readonly string[]).includes(value);
}
