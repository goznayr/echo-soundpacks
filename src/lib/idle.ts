import { countryIdlePreset } from "../data/countries";
import { clonePack, rgbHex, type RingDesign, type RingPack, type Rgb } from "./ringpack";

export const IDLE_SLOT = "idle";
export const IDLE_DESIGN_SUFFIX = "Not in use";
export const DEFAULT_IDLE_BRIGHTNESS = 0.28;

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function scaleRgb(colour: Rgb, amount: number): Rgb {
  return [clampByte(colour[0] * amount), clampByte(colour[1] * amount), clampByte(colour[2] * amount)];
}

export function cloneLayout(layout: Rgb[]): Rgb[] {
  return layout.map((colour) => [...colour] as Rgb);
}

export function hexToRgb(value: string): Rgb {
  const hex = value.replace("#", "").padEnd(6, "0").slice(0, 6);
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function rgbToCss(colour: Rgb): string {
  return `#${rgbHex(colour)}`;
}

export function idleDesignName(packName: string): string {
  const full = `${packName} ${IDLE_DESIGN_SUFFIX}`;
  return new TextEncoder().encode(full).length <= 47 ? full : IDLE_DESIGN_SUFFIX;
}

export function makeIdleDesign(packName: string, layout: Rgb[], brightness = DEFAULT_IDLE_BRIGHTNESS): RingDesign {
  const frames = [];
  const n = 24;
  for (let i = 0; i < n; i++) {
    const t = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    const k = brightness * (0.55 + 0.45 * t);
    frames.push({
      ms: 90,
      px: layout.map((colour) => scaleRgb(colour, k)),
    });
  }
  return {
    name: idleDesignName(packName),
    leds: 12,
    loop: 0,
    frames,
  };
}

export function layoutFromDesign(design: RingDesign | null | undefined): Rgb[] | null {
  const frame = design?.frames[0]?.px;
  if (!frame?.length) return null;
  return frame.map((colour) => {
    const lum = colour[0] + colour[1] + colour[2];
    const lift = lum ? Math.min(1, 220 / Math.max(lum, 1)) : 1;
    return [clampByte(colour[0] * lift), clampByte(colour[1] * lift), clampByte(colour[2] * lift)] as Rgb;
  });
}

export function idleUse(pack: RingPack) {
  return pack.uses.find((item) => item.slot === IDLE_SLOT) ?? null;
}

export function packHasIdleColours(pack: RingPack): boolean {
  const use = idleUse(pack);
  return Boolean(use && use.index > 0 && pack.designs[use.index - 1]);
}

export function idleDesignOf(pack: RingPack): RingDesign | null {
  const use = idleUse(pack);
  if (!use || !use.index) return null;
  return pack.designs[use.index - 1] ?? null;
}

export function layoutForPack(pack: RingPack, packId?: string): Rgb[] {
  const preset = packId ? countryIdlePreset(packId) : undefined;
  if (preset) return cloneLayout(preset.layout);
  const named = countryIdlePreset(pack.name.toLowerCase().replace(/\s+/g, "-"));
  if (named) return cloneLayout(named.layout);
  const existing = layoutFromDesign(idleDesignOf(pack));
  if (existing) return existing;
  const listen = pack.uses.find((item) => item.slot === "listen");
  const design = listen?.index ? pack.designs[listen.index - 1] : pack.designs[0];
  return layoutFromDesign(design) ?? Array.from({ length: 12 }, () => [80, 90, 100] as Rgb);
}

function stripIdle(pack: RingPack): RingPack {
  const next = clonePack(pack);
  const idleIndexes = new Set(
    next.uses.filter((item) => item.slot === IDLE_SLOT && item.index > 0).map((item) => item.index),
  );
  next.uses = next.uses.filter((item) => item.slot !== IDLE_SLOT);
  if (!idleIndexes.size) return next;
  const usedElsewhere = new Set(next.uses.filter((item) => item.index > 0).map((item) => item.index));
  const drop = [...idleIndexes].filter((index) => !usedElsewhere.has(index)).sort((a, b) => b - a);
  for (const index of drop) {
    next.designs.splice(index - 1, 1);
    next.uses = next.uses.map((item) => (item.index > index ? { ...item, index: item.index - 1 } : item));
  }
  return next;
}

export function withIdleColours(
  pack: RingPack,
  enabled: boolean,
  layout?: Rgb[],
  brightness = DEFAULT_IDLE_BRIGHTNESS,
): RingPack {
  const base = stripIdle(pack);
  if (!enabled) return base;
  const colours = layout?.length === 12 ? layout : layoutForPack(pack);
  base.designs.push(makeIdleDesign(base.name, colours, brightness));
  base.uses.push({ slot: IDLE_SLOT, index: base.designs.length });
  return base;
}

export function idleDownloadName(packId: string): string {
  const slug = packId.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "ringpack";
  return `${slug}.ringpack`;
}
