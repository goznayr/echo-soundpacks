import type { SoundId } from "../data/sounds";

export type RemixPayload = {
  name: string;
  sounds: { id: SoundId; bytes: Uint8Array }[];
};

let pending: RemixPayload | null = null;

export function setRemix(payload: RemixPayload) {
  pending = payload;
}

export function peekRemix(): RemixPayload | null {
  return pending;
}

export function clearRemix() {
  pending = null;
}
