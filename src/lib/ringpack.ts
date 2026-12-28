import { isRingSlot, isShot, type RingSlot, type ShotStyle } from "../data/rings";

export type Rgb = [number, number, number];

export type RingFrame = {
  ms: number;
  px: Rgb[];
};

export type RingDesign = {
  name: string;
  leds: number;
  loop: number; // -1 = once
  frames: RingFrame[];
};

export type RingUse = {
  slot: string;
  index: number; // 0 = stock, otherwise 1-based design index
};

export type RingPack = {
  name: string;
  author: string;
  about: string;
  shot: ShotStyle | string;
  designs: RingDesign[];
  uses: RingUse[];
};

export type ParsedRingPack = RingPack & {
  issues: string[];
};

const HEADER = "hassmic ring pack 1";
const NAME_MAX = 47;
const ABOUT_MAX = 199;
const LEDS = 12;
const MAX_FRAMES = 1000;
const MAX_MS = 60000;

function utf8Len(value: string): number {
  return new TextEncoder().encode(value).length;
}

function hasControl(value: string): boolean {
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    if (c < 0x20 || c === 0x7f) return true;
  }
  return false;
}

function hexRgb(s: string): Rgb {
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}

export function rgbHex(c: Rgb): string {
  return c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function black(n = LEDS): Rgb[] {
  return Array.from({ length: n }, () => [0, 0, 0] as Rgb);
}

function parseDesign(lines: string[], issues: string[]): RingDesign {
  const d: RingDesign = { name: "Design", leds: LEDS, loop: 0, frames: [] };
  let haveLoop = false;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("name ")) {
      d.name = line.slice(5);
      if (utf8Len(d.name) > NAME_MAX) issues.push(`design name is longer than ${NAME_MAX} bytes`);
      if (hasControl(d.name)) issues.push("design name has a control character");
    } else if (line.startsWith("leds ")) {
      d.leds = Number(line.slice(5));
      if (d.leds !== LEDS) issues.push(`leds ${d.leds}, Echo ring packs use 12`);
    } else if (line.startsWith("loop ")) {
      haveLoop = true;
      d.loop = line.slice(5) === "once" ? -1 : Number(line.slice(5));
    } else {
      const m = /^(\d+):([0-9A-Fa-f,]+)$/.exec(line);
      if (!m) {
        issues.push(`ignored design line: ${line}`);
        continue;
      }
      const ms = Number(m[1]);
      const parts = m[2].split(",");
      if (!(ms >= 1 && ms <= MAX_MS)) issues.push(`frame duration ${ms} ms is outside 1..60000`);
      if (parts.length !== d.leds) issues.push(`frame has ${parts.length} colours, expected ${d.leds}`);
      const px: Rgb[] = parts.map((p) => {
        if (!/^[0-9A-Fa-f]{6}$/.test(p)) issues.push(`colour ${p} is not RRGGBB`);
        return hexRgb(p.padEnd(6, "0").slice(0, 6));
      });
      while (px.length < d.leds) px.push([0, 0, 0]);
      d.frames.push({ ms: Math.max(1, Math.min(MAX_MS, ms || 1)), px: px.slice(0, d.leds) });
    }
  }
  if (!d.frames.length) issues.push(`design "${d.name}" has no frames`);
  if (d.frames.length > MAX_FRAMES) issues.push(`design "${d.name}" has more than ${MAX_FRAMES} frames`);
  if (!haveLoop) d.loop = 0;
  if (d.loop >= d.frames.length) issues.push(`design "${d.name}" loop starts after the last frame`);
  return d;
}

export function parseRingPack(text: string): ParsedRingPack {
  const issues: string[] = [];
  const normalised = text.replace(/^\uFEFF/, "");
  if (normalised.includes("\r")) issues.push("file uses CR line endings; the Echo expects LF");
  const lines = normalised.replace(/\r/g, "").split("\n");
  if (lines[0] !== HEADER) {
    throw new Error("not a .ringpack file (first line must be hassmic ring pack 1)");
  }
  const pack: ParsedRingPack = {
    name: "",
    author: "",
    about: "",
    shot: "halo",
    designs: [],
    uses: [],
    issues,
  };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (line.startsWith("name ")) pack.name = line.slice(5);
    else if (line.startsWith("author ")) pack.author = line.slice(7);
    else if (line.startsWith("about ")) pack.about = line.slice(6);
    else if (line.startsWith("shot ")) pack.shot = line.slice(5);
    else if (line === "design") {
      const end = lines.indexOf("end", i + 1);
      pack.designs.push(parseDesign(lines.slice(i + 1, end < 0 ? lines.length : end), issues));
      if (end < 0) {
        issues.push("design block missing end");
        break;
      }
      i = end;
    } else if (line.startsWith("use ")) {
      const parts = line.split(" ");
      if (parts.length !== 3) {
        issues.push(`bad use line: ${line}`);
        continue;
      }
      const slot = parts[1];
      const what = parts[2];
      if (!isRingSlot(slot)) issues.push(`unknown slot ${slot}`);
      const index = what === "stock" ? 0 : Number(what);
      if (what !== "stock" && !(index >= 1 && index <= pack.designs.length)) {
        issues.push(`use ${slot} ${what} is not a 1-based design index`);
      }
      pack.uses.push({ slot, index: Number.isFinite(index) ? index : 0 });
    } else {
      issues.push(`ignored pack line: ${line}`);
    }
  }
  if (!pack.name) issues.push("pack needs a name");
  if (utf8Len(pack.name) > NAME_MAX) issues.push(`pack name is longer than ${NAME_MAX} bytes`);
  if (hasControl(pack.name) || hasControl(pack.author) || hasControl(pack.about)) {
    issues.push("name, author, or about has a control character");
  }
  if (utf8Len(pack.author) > NAME_MAX) issues.push(`author is longer than ${NAME_MAX} bytes`);
  if (utf8Len(pack.about) > ABOUT_MAX) issues.push(`about is longer than ${ABOUT_MAX} bytes`);
  if (pack.shot && !isShot(pack.shot) && !/^[a-z]{1,15}$/.test(pack.shot)) issues.push("shot style is not valid");
  if (!pack.designs.length) issues.push("pack has no designs");
  return pack;
}

export function formatRingPack(pack: RingPack): string {
  const lines = [HEADER, `name ${pack.name}`];
  if (pack.author) lines.push(`author ${pack.author}`);
  if (pack.about) lines.push(`about ${pack.about}`);
  if (pack.shot) lines.push(`shot ${pack.shot}`);
  for (const d of pack.designs) {
    lines.push("design");
    lines.push(`name ${d.name}`);
    lines.push(`leds ${d.leds || LEDS}`);
    lines.push(`loop ${d.loop < 0 ? "once" : d.loop}`);
    for (const f of d.frames) {
      lines.push(`${f.ms}:${f.px.map(rgbHex).join(",")}`);
    }
    lines.push("end");
  }
  for (const use of pack.uses) {
    lines.push(`use ${use.slot} ${use.index ? use.index : "stock"}`);
  }
  return `${lines.join("\n")}\n`;
}

export function designForSlot(pack: RingPack, slot: string): RingDesign | null {
  const use = pack.uses.find((item) => item.slot === slot);
  if (slot === "idle") {
    if (!use || !use.index) return null;
    return pack.designs[use.index - 1] ?? null;
  }
  if (!use || !use.index) return pack.designs[0] ?? null;
  return pack.designs[use.index - 1] ?? null;
}

export function frameIndexAt(d: RingDesign, t: number): number {
  const fr = d.frames;
  if (!fr.length) return -1;
  const lp = d.loop < 0 ? fr.length : d.loop;
  const intro = fr.slice(0, lp).reduce((a, f) => a + f.ms, 0);
  const loopMs = fr.slice(lp).reduce((a, f) => a + f.ms, 0);
  const cycle = d.loop < 0 ? intro + 1200 : intro + loopMs * Math.max(1, Math.ceil(4000 / Math.max(1, loopMs)));
  let u = ((t % cycle) + cycle) % cycle;
  if (u < intro) {
    for (let i = 0, a = 0; i < lp; i++) {
      a += fr[i].ms;
      if (u < a) return i;
    }
  } else if (d.loop >= 0 && loopMs) {
    let left = (u - intro) % loopMs;
    for (let i = lp; i < fr.length; i++) {
      if (left < fr[i].ms) return i;
      left -= fr[i].ms;
    }
  }
  return -1;
}

export function frameAt(d: RingDesign, t: number): Rgb[] {
  const i = frameIndexAt(d, t);
  return i < 0 ? black(d.leds) : d.frames[i].px;
}

/** Gallery preview: keep one-shot designs visible by replaying them after a short dark beat. */
export function previewFrameAt(d: RingDesign, t: number): Rgb[] {
  if (d.loop >= 0) return frameAt(d, t);
  const intro = d.frames.reduce((a, f) => a + f.ms, 0);
  const cycle = Math.max(intro + 450, 1400);
  const u = ((t % cycle) + cycle) % cycle;
  if (u >= intro) return black(d.leds);
  let left = u;
  for (const frame of d.frames) {
    if (left < frame.ms) return frame.px;
    left -= frame.ms;
  }
  return black(d.leds);
}

function rgbToHsv([r, g, b]: Rgb): [number, number, number] {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === rr) h = ((gg - bb) / d) % 6;
    else if (max === gg) h = (bb - rr) / d + 2;
    else h = (rr - gg) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h: number, s: number, v: number): Rgb {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export function recolourPack(pack: RingPack, hue: number, brightness: number): RingPack {
  const designs = pack.designs.map((d) => ({
    ...d,
    frames: d.frames.map((f) => ({
      ms: f.ms,
      px: f.px.map((c) => {
        const [h, s, v] = rgbToHsv(c);
        const next = hsvToRgb((h + hue + 360) % 360, s, Math.max(0, Math.min(1, v * brightness)));
        return next;
      }),
    })),
  }));
  return { ...pack, designs };
}

export function clonePack(pack: RingPack): RingPack {
  return {
    name: pack.name,
    author: pack.author,
    about: pack.about,
    shot: pack.shot,
    designs: pack.designs.map((d) => ({
      ...d,
      frames: d.frames.map((f) => ({ ms: f.ms, px: f.px.map((c) => [...c] as Rgb) })),
    })),
    uses: pack.uses.map((u) => ({ ...u })),
  };
}

export function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function ringSlug(name: string): string {
  return name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "ringpack";
}

export type { RingSlot };
