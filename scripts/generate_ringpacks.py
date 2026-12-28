#!/usr/bin/env python3
"""Generate starter and Countries .ringpack theme packs for echo-dot-assist.

Each pack is version-1 shareable text matching ringdesign.h / web/ring.js:
hassmic ring pack 1, 12-LED designs, and use <slot> <1-based index> lines.

    python3 scripts/generate_ringpacks.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "ringpacks"
MANIFEST = ROOT / "public" / "ringpacks.json"

LEDS = 12
TALKER = (10, 11)

SLOTS = [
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
]


def clamp(v: float) -> int:
    return max(0, min(255, int(round(v))))


def rgb(r: float, g: float, b: float) -> tuple[int, int, int]:
    return (clamp(r), clamp(g), clamp(b))


def hex_of(c: tuple[int, int, int]) -> str:
    return f"{c[0]:02X}{c[1]:02X}{c[2]:02X}"


def mix(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return rgb(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def scale(c: tuple[int, int, int], k: float) -> tuple[int, int, int]:
    return rgb(c[0] * k, c[1] * k, c[2] * k)


def hsv(h: float, s: float, v: float) -> tuple[int, int, int]:
    h = h % 360.0
    c = v * s
    x = c * (1 - abs((h / 60.0) % 2 - 1))
    m = v - c
    if h < 60:
        r, g, b = c, x, 0.0
    elif h < 120:
        r, g, b = x, c, 0.0
    elif h < 180:
        r, g, b = 0.0, c, x
    elif h < 240:
        r, g, b = 0.0, x, c
    elif h < 300:
        r, g, b = x, 0.0, c
    else:
        r, g, b = c, 0.0, x
    return rgb((r + m) * 255, (g + m) * 255, (b + m) * 255)


def black() -> list[tuple[int, int, int]]:
    return [(0, 0, 0)] * LEDS


def fill(c: tuple[int, int, int]) -> list[tuple[int, int, int]]:
    return [c] * LEDS


def wrap(i: int) -> int:
    return i % LEDS


def dist(i: int, j: float) -> float:
    d = abs(i - j) % LEDS
    return min(d, LEDS - d)


def frame_line(ms: int, px: list[tuple[int, int, int]]) -> str:
    if not (1 <= ms <= 60000):
        raise ValueError(f"ms {ms} out of range")
    if len(px) != LEDS:
        raise ValueError("need 12 LEDs")
    return f"{ms}:" + ",".join(hex_of(c) for c in px)


def design_text(name: str, loop: int | str, frames: list[tuple[int, list[tuple[int, int, int]]]]) -> str:
    if not frames:
        raise ValueError(f"{name}: no frames")
    if loop != "once":
        k = int(loop)
        if not (0 <= k < len(frames)):
            raise ValueError(f"{name}: bad loop {loop}")
        loop_s = str(k)
    else:
        loop_s = "once"
    lines = [f"name {name}", "leds 12", f"loop {loop_s}"]
    lines.extend(frame_line(ms, px) for ms, px in frames)
    return "\n".join(lines) + "\n"


def accent_talker(px: list[tuple[int, int, int]], accent: tuple[int, int, int], amount: float = 0.85) -> list[tuple[int, int, int]]:
    out = [c for c in px]
    for i in TALKER:
        out[i] = mix(out[i], accent, amount)
        # neighbouring LEDs pick up a little of the talker pair
        out[wrap(i - 1)] = mix(out[wrap(i - 1)], accent, amount * 0.28)
        out[wrap(i + 1)] = mix(out[wrap(i + 1)], accent, amount * 0.28)
    return out


def breathe(color: tuple[int, int, int], n: int = 24, ms: int = 70, lo: float = 0.18, hi: float = 1.0) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        k = lo + (hi - lo) * t
        frames.append((ms, fill(scale(color, k))))
    return frames


def spin_spot(color: tuple[int, int, int], n: int = 24, ms: int = 55, width: float = 1.6, floor: float = 0.08) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        head = (i / n) * LEDS
        px = []
        for led in range(LEDS):
            d = dist(led, head)
            k = math.exp(-(d * d) / (2 * width * width))
            px.append(scale(color, floor + (1 - floor) * k))
        frames.append((ms, px))
    return frames


def dual_spin(a: tuple[int, int, int], b: tuple[int, int, int], n: int = 24, ms: int = 50) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        h1 = (i / n) * LEDS
        h2 = (h1 + LEDS / 2) % LEDS
        px = []
        for led in range(LEDS):
            k1 = math.exp(-(dist(led, h1) ** 2) / (2 * 1.15**2))
            k2 = math.exp(-(dist(led, h2) ** 2) / (2 * 1.15**2))
            px.append(mix(scale(a, k1), scale(b, k2), 0.5 if k2 > k1 else 0.0) if k1 + k2 > 0.05 else scale(a, 0.06))
            if k2 > k1:
                px[-1] = mix(scale(b, 0.08 + 0.92 * k2), a, 0.08)
            else:
                px[-1] = mix(scale(a, 0.08 + 0.92 * k1), b, 0.08)
        frames.append((ms, px))
    return frames


def chase(colors: list[tuple[int, int, int]], n: int = 24, ms: int = 60, trail: int = 4) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = black()
        head = i % LEDS
        for t in range(trail):
            led = wrap(head - t)
            px[led] = scale(colors[i % len(colors)], 1.0 - t / trail)
        frames.append((ms, px))
    return frames


def curtain(palette: list[tuple[int, int, int]], n: int = 32, ms: int = 70) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = []
        phase = i / n
        for led in range(LEDS):
            wave = 0.5 + 0.5 * math.sin(2 * math.pi * (led / LEDS * 2 + phase))
            wave2 = 0.5 + 0.5 * math.sin(2 * math.pi * (led / LEDS * 3 - phase * 1.4))
            c = mix(palette[0], palette[1], wave)
            c = mix(c, palette[2 % len(palette)], wave2 * 0.65)
            px.append(scale(c, 0.28 + 0.72 * max(wave, wave2)))
        frames.append((ms, px))
    return frames


def sweep(color: tuple[int, int, int], accent: tuple[int, int, int], n: int = 20, ms: int = 50) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        head = (i / n) * LEDS
        px = []
        for led in range(LEDS):
            d = (head - led) % LEDS
            k = max(0.0, 1.0 - d / 5.0) if d < 5 else 0.06
            px.append(mix(scale(color, k), accent, 0.15 if d < 1.2 else 0.0))
        frames.append((ms, px))
    return frames


def pulse_once(color: tuple[int, int, int], n: int = 12, ms: int = 55, peak: float = 1.0) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = i / max(1, n - 1)
        k = math.sin(math.pi * t) * peak
        frames.append((ms, fill(scale(color, k))))
    frames.append((80, black()))
    return frames


def flash_error(color: tuple[int, int, int], n: int = 8) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        on = i % 2 == 0
        frames.append((90, fill(color if on else scale(color, 0.08))))
    frames.append((120, black()))
    return frames


def volume_ramp(palette: list[tuple[int, int, int]]) -> list[tuple[int, list[tuple[int, int, int]]]]:
    first = []
    for i in range(LEDS):
        t = i / (LEDS - 1)
        if len(palette) == 2:
            first.append(mix(palette[0], palette[1], t))
        else:
            if t < 0.5:
                first.append(mix(palette[0], palette[1], t * 2))
            else:
                first.append(mix(palette[1], palette[2], (t - 0.5) * 2))
    frames = [(400, first)]
    for i in range(8):
        k = 0.72 + 0.28 * math.sin(i / 8 * math.pi)
        frames.append((90, [scale(c, k) for c in first]))
    return frames


def rainbow_identify(n: int = 36, ms: int = 55) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = [hsv((led / LEDS) * 360 + i * 10, 0.95, 0.95) for led in range(LEDS)]
        frames.append((ms, px))
    return frames


def pixel_chase(colors: list[tuple[int, int, int]], n: int = 24, ms: int = 70) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = []
        for led in range(LEDS):
            px.append(colors[(led + i) % len(colors)] if (led + i) % 2 == 0 else scale(colors[(led + i) % len(colors)], 0.12))
        frames.append((ms, px))
    return frames


def bounce_timer(a: tuple[int, int, int], b: tuple[int, int, int], n: int = 24, ms: int = 50) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    span = LEDS - 1
    for i in range(n):
        cycle = i % (span * 2)
        pos = cycle if cycle <= span else span * 2 - cycle
        px = []
        for led in range(LEDS):
            d = abs(led - pos)
            k = math.exp(-(d * d) / 1.4)
            px.append(mix(scale(a, 0.08), b if d < 0.6 else a, k))
        frames.append((ms, px))
    return frames


def listen_design(base: tuple[int, int, int], accent: tuple[int, int, int], n: int = 24, ms: int = 70) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        px = fill(scale(base, 0.22 + 0.35 * t))
        px = accent_talker(px, scale(accent, 0.55 + 0.45 * t), 0.92)
        frames.append((ms, px))
    return frames


def fade_end(color: tuple[int, int, int], n: int = 10, ms: int = 60) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        k = 1.0 - i / n
        px = accent_talker(fill(scale(color, 0.25 * k)), scale(color, k), 0.8)
        frames.append((ms, px))
    frames.append((80, black()))
    return frames


def mute_hold(color: tuple[int, int, int]) -> list[tuple[int, list[tuple[int, int, int]]]]:
    dim = scale(color, 0.55)
    return [(400, fill(dim)), (400, fill(scale(color, 0.42)))]


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16))


def luminance(c: tuple[int, int, int]) -> int:
    return c[0] + c[1] + c[2]


def brightest(*colours: tuple[int, int, int]) -> tuple[int, int, int]:
    return max(colours, key=luminance)


def band_layout(bands: list[tuple[tuple[int, int, int], int]]) -> list[tuple[int, int, int]]:
    px: list[tuple[int, int, int]] = []
    for colour, count in bands:
        px.extend([colour] * count)
    if len(px) != LEDS:
        raise ValueError(f"flag layout covers {len(px)} LEDs, expected {LEDS}")
    return px


def country_listen(
    layout: list[tuple[int, int, int]],
    talker: tuple[int, int, int],
    n: int = 24,
    ms: int = 70,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        px = [scale(c, 0.24 + 0.34 * t) for c in layout]
        px = accent_talker(px, scale(talker, 0.74 + 0.26 * t), 0.96)
        frames.append((ms, px))
    return frames


def flag_wave(
    a: tuple[int, int, int],
    b: tuple[int, int, int],
    n: int = 28,
    ms: int = 55,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        phase = i / n
        px = []
        for led in range(LEDS):
            wave = 0.5 + 0.5 * math.sin(2 * math.pi * (led / LEDS * 2 + phase))
            px.append(mix(scale(a, 0.28 + 0.72 * wave), b, 1.0 - wave))
        frames.append((ms, px))
    return frames


def tricolour_sequence(
    a: tuple[int, int, int],
    b: tuple[int, int, int],
    c: tuple[int, int, int],
    n: int = 24,
    ms: int = 60,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    colours = (a, b, c)
    frames = []
    for i in range(n):
        px = []
        for led in range(LEDS):
            band = ((led + i) // 4) % 3
            blend = ((led + i) % 4) / 4
            nxt = colours[(band + 1) % 3]
            px.append(mix(colours[band], nxt, blend * 0.35))
        frames.append((ms, px))
    return frames


def stripe_lineup(
    a: tuple[int, int, int],
    b: tuple[int, int, int],
    n: int = 24,
    ms: int = 60,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = []
        for led in range(LEDS):
            on = ((led + i) % 2) == 0
            px.append(a if on else scale(b, 0.82))
        frames.append((ms, px))
    return frames


def castle_halo(
    white: tuple[int, int, int],
    red: tuple[int, int, int],
    gold: tuple[int, int, int],
    n: int = 24,
    ms: int = 65,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        head = (i / n) * LEDS
        px = []
        for led in range(LEDS):
            base = white if led < 6 else red
            d = dist(led, head)
            spark = math.exp(-(d * d) / 1.6)
            px.append(mix(scale(base, 0.35 + 0.45 * t), gold, spark * (0.45 + 0.55 * t)))
        frames.append((ms, px))
    return frames


def union_sequence(
    blue: tuple[int, int, int],
    white: tuple[int, int, int],
    red: tuple[int, int, int],
    n: int = 24,
    ms: int = 55,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = []
        for led in range(LEDS):
            step = (led + i) % 6
            if step in (0, 3):
                px.append(blue)
            elif step in (1, 4):
                px.append(white)
            else:
                px.append(red)
        frames.append((ms, px))
    return frames


def stars_lineup(
    navy: tuple[int, int, int],
    white: tuple[int, int, int],
    red: tuple[int, int, int],
    n: int = 24,
    ms: int = 65,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        twinkle = 0.45 + 0.55 * (0.5 - 0.5 * math.cos(2 * math.pi * i / n))
        px = []
        for led in range(LEDS):
            if led < 4:
                star = (led + i) % 2 == 0
                px.append(mix(navy, white, 0.22 + (0.7 * twinkle if star else 0.12)))
            else:
                stripe = ((led + i) % 2) == 0
                px.append(red if stripe else scale(white, 0.88))
        frames.append((ms, px))
    return frames


def rising_sun(
    white: tuple[int, int, int],
    crimson: tuple[int, int, int],
    n: int = 24,
    ms: int = 70,
    focus: float = 0.0,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        head = (focus + (i / n) * LEDS) % LEDS
        px = []
        for led in range(LEDS):
            d = dist(led, head)
            k = math.exp(-(d * d) / (2 * (1.35 + 0.35 * t) ** 2))
            px.append(mix(scale(white, 0.5 + 0.4 * t), crimson, 0.15 + 0.85 * k))
        frames.append((ms, px))
    return frames


def brazil_lineup(
    green: tuple[int, int, int],
    yellow: tuple[int, int, int],
    blue: tuple[int, int, int],
    n: int = 24,
    ms: int = 65,
) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        px = []
        for led in range(LEDS):
            diamond = min(dist(led, 0), dist(led, 6))
            globe = dist(led, (3 + i / 4) % LEDS)
            field = scale(green, 0.45 + 0.4 * t)
            if diamond < 1.6:
                field = mix(field, yellow, 0.85)
            if globe < 1.3:
                field = mix(field, blue, 0.9)
            px.append(field)
        frames.append((ms, px))
    return frames


def pairing(a: tuple[int, int, int], b: tuple[int, int, int], n: int = 24, ms: int = 60) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        px = []
        for led in range(LEDS):
            on = ((led + i) // 2) % 2 == 0
            px.append(a if on else scale(b, 0.35))
        frames.append((ms, px))
    return frames


def call_ring(a: tuple[int, int, int], b: tuple[int, int, int], n: int = 20, ms: int = 70) -> list[tuple[int, list[tuple[int, int, int]]]]:
    frames = []
    for i in range(n):
        t = 0.5 - 0.5 * math.cos(2 * math.pi * i / n)
        px = [mix(scale(a, 0.2 + 0.8 * t), scale(b, 0.15 + 0.5 * (1 - t)), led / LEDS) for led in range(LEDS)]
        frames.append((ms, px))
    return frames


THEMES = [
    {
        "id": "lcars-bridge",
        "name": "LCARS Bridge",
        "author": "Echo Packs",
        "about": "Star Trek amber, gold, and cyan telemetry sweeps for the light ring.",
        "shot": "halo",
        "description": "Amber, gold, and cyan telemetry sweeps. Listening points a gold pair at the talker.",
        "tags": ["sci-fi", "star-trek", "amber", "halo"],
        "accent": "#f4a024",
        "palette": {
            "amber": (244, 160, 36),
            "gold": (255, 204, 80),
            "cyan": (80, 210, 230),
            "red": (220, 64, 48),
            "dim": (90, 50, 16),
        },
        "style": "lcars",
    },
    {
        "id": "jarvis-core",
        "name": "Jarvis Core",
        "author": "Echo Packs",
        "about": "Arc-reactor ice-blue and crisp white harmonic breathing and orbital spins.",
        "shot": "halo",
        "description": "Ice-blue and white harmonic breathing with orbital spins around the ring.",
        "tags": ["sci-fi", "ice", "white", "halo"],
        "accent": "#7ad7ff",
        "palette": {
            "ice": (122, 215, 255),
            "white": (236, 246, 255),
            "blue": (40, 120, 220),
            "red": (255, 72, 72),
            "dim": (20, 40, 60),
        },
        "style": "jarvis",
    },
    {
        "id": "quantum-leap",
        "name": "Quantum Leap",
        "author": "Echo Packs",
        "about": "Retro-futuristic teal, magenta, and electric blue handlink pulses.",
        "shot": "sequence",
        "description": "Teal, magenta, and electric-blue handlink pulses that step around the ring.",
        "tags": ["retro", "teal", "magenta", "sequence"],
        "accent": "#2ee6d6",
        "palette": {
            "teal": (46, 230, 214),
            "magenta": (230, 60, 180),
            "blue": (50, 90, 255),
            "red": (255, 70, 90),
            "dim": (16, 40, 48),
        },
        "style": "quantum",
    },
    {
        "id": "aurora-borealis",
        "name": "Aurora Borealis",
        "author": "Echo Packs",
        "about": "Smooth northern-lights emerald, cyan, and violet curtain waves.",
        "shot": "trail",
        "description": "Emerald, cyan, and violet curtains that drift like northern lights.",
        "tags": ["nature", "emerald", "violet", "trail"],
        "accent": "#3dffb0",
        "palette": {
            "emerald": (40, 220, 140),
            "cyan": (60, 210, 230),
            "violet": (150, 90, 230),
            "red": (230, 70, 90),
            "dim": (12, 36, 32),
        },
        "style": "aurora",
    },
    {
        "id": "sunset-ember",
        "name": "Sunset Ember",
        "author": "Echo Packs",
        "about": "Warm coral, molten amber, and deep plum breathing glow.",
        "shot": "halo",
        "description": "Coral, molten amber, and plum breathing glow for a warm room.",
        "tags": ["warm", "coral", "amber", "halo"],
        "accent": "#ff7a59",
        "palette": {
            "coral": (255, 122, 89),
            "amber": (255, 168, 64),
            "plum": (120, 48, 96),
            "red": (210, 48, 48),
            "dim": (48, 20, 24),
        },
        "style": "sunset",
    },
    {
        "id": "cyberpunk-neon",
        "name": "Cyberpunk Neon",
        "author": "Echo Packs",
        "about": "High-contrast hot-pink, acid-cyan, and electric-purple chasers.",
        "shot": "lineup",
        "description": "Hot-pink, acid-cyan, and electric-purple chasers with hard contrast.",
        "tags": ["neon", "pink", "cyan", "lineup"],
        "accent": "#ff2fb4",
        "palette": {
            "pink": (255, 47, 180),
            "cyan": (0, 240, 255),
            "purple": (140, 60, 255),
            "red": (255, 40, 70),
            "dim": (24, 8, 32),
        },
        "style": "cyber",
    },
    {
        "id": "late-night-amber",
        "name": "Late-Night Amber",
        "author": "Echo Packs",
        "about": "Ultra-low-glare warm candlelight amber and deep red for dark bedrooms.",
        "shot": "halo",
        "description": "Low-glare candlelight amber and deep red, quiet enough for a dark bedroom.",
        "tags": ["night", "amber", "dim", "halo"],
        "accent": "#c9842a",
        "palette": {
            "amber": (160, 90, 28),
            "candle": (190, 120, 40),
            "red": (110, 28, 22),
            "gold": (140, 88, 30),
            "dim": (40, 20, 8),
        },
        "style": "night",
    },
    {
        "id": "retro-arcade",
        "name": "Retro Arcade",
        "author": "Echo Packs",
        "about": "Crisp primary-colour pixel chasers, rainbow identify, and bouncy timers.",
        "shot": "lineup",
        "description": "Primary-colour pixel chasers, a rainbow identify, and bouncy timers.",
        "tags": ["arcade", "pixel", "rainbow", "lineup"],
        "accent": "#ff3b3b",
        "palette": {
            "red": (255, 48, 48),
            "green": (48, 220, 72),
            "blue": (48, 96, 255),
            "yellow": (255, 220, 48),
            "white": (240, 240, 240),
        },
        "style": "arcade",
    },
]


def _country(
    *,
    id: str,
    name: str,
    flag: str,
    about: str,
    description: str,
    shot: str,
    accent: str,
    colours: dict[str, str],
    pattern: str,
) -> dict:
    palette = {key: hex_rgb(value) for key, value in colours.items()}
    return {
        "id": id,
        "name": name,
        "author": "Echo Packs",
        "about": about,
        "shot": shot,
        "description": description,
        "tags": ["countries", shot],
        "accent": accent if accent.startswith("#") else f"#{accent}",
        "flag": flag,
        "country": name,
        "palette": palette,
        "style": "country",
        "collection": "countries",
        "pattern": pattern,
    }


COUNTRY_THEMES = [
    _country(
        id="poland",
        name="Poland",
        flag="🇵🇱",
        about="Crisp pure white and vivid crimson split-ring waves for the light ring.",
        description="White and crimson split ring with a sweeping wave. Listening points a bright pair at the talker.",
        shot="halo",
        accent="#DC143C",
        colours={"primary": "FFFFFF", "secondary": "DC143C", "error": "DC143C"},
        pattern="split_wave",
    ),
    _country(
        id="gibraltar",
        name="Gibraltar",
        flag="🇬🇮",
        about="Pure white and red with a warm castle-gold halo accent.",
        description="White and red field with a castle-gold halo. Listening keeps a bright pair on the talker.",
        shot="halo",
        accent="#DA000C",
        colours={"primary": "FFFFFF", "secondary": "DA000C", "tertiary": "F5C518", "error": "DA000C"},
        pattern="castle_halo",
    ),
    _country(
        id="united-kingdom",
        name="United Kingdom",
        flag="🇬🇧",
        about="Deep royal blue, crisp white, and Union Jack crimson stepping around the ring.",
        description="Royal blue, white, and crimson sequence. Listening points a bright pair at the talker.",
        shot="sequence",
        accent="#C8102E",
        colours={"primary": "012169", "secondary": "FFFFFF", "tertiary": "C8102E", "error": "C8102E"},
        pattern="union_sequence",
    ),
    _country(
        id="spain",
        name="Spain",
        flag="🇪🇸",
        about="Warm crimson red and rich golden yellow halo breathing.",
        description="Crimson and gold halo bands. Listening points a gold pair at the talker.",
        shot="halo",
        accent="#F1BF00",
        colours={"primary": "AA151B", "secondary": "F1BF00", "error": "AA151B"},
        pattern="iberian_halo",
    ),
    _country(
        id="united-states",
        name="United States",
        flag="🇺🇸",
        about="Deep navy blue, crisp white stars, and crimson red stripes.",
        description="Navy canton, white stars, and crimson stripes in a lineup chase.",
        shot="lineup",
        accent="#B31942",
        colours={"primary": "0A3161", "secondary": "FFFFFF", "tertiary": "B31942", "error": "B31942"},
        pattern="stars_lineup",
    ),
    _country(
        id="ireland",
        name="Ireland",
        flag="🇮🇪",
        about="Emerald green, pure white, and vibrant orange tricolour bands.",
        description="Emerald, white, and orange bands that step around the ring.",
        shot="sequence",
        accent="#169B62",
        colours={"primary": "169B62", "secondary": "FFFFFF", "tertiary": "FF883E", "error": "E23B3B"},
        pattern="tricolour",
    ),
    _country(
        id="italy",
        name="Italy",
        flag="🇮🇹",
        about="Vivid green, pure white, and bright red tricolour sequence.",
        description="Green, white, and red bands that step around the ring.",
        shot="sequence",
        accent="#009246",
        colours={"primary": "009246", "secondary": "FFFFFF", "tertiary": "CE2B37", "error": "CE2B37"},
        pattern="tricolour",
    ),
    _country(
        id="france",
        name="France",
        flag="🇫🇷",
        about="Royal cobalt blue, pure white, and red tricolour sequence.",
        description="Cobalt, white, and red bands that step around the ring.",
        shot="sequence",
        accent="#002395",
        colours={"primary": "002395", "secondary": "FFFFFF", "tertiary": "ED2939", "error": "ED2939"},
        pattern="tricolour",
    ),
    _country(
        id="germany",
        name="Germany",
        flag="🇩🇪",
        about="Deep ember charcoal, vivid red, and bright gold trailing around the ring.",
        description="Charcoal, red, and gold trail. Listening points a gold pair at the talker.",
        shot="trail",
        accent="#FFCE00",
        colours={"primary": "DD0000", "secondary": "FFCE00", "tertiary": "1A1208", "error": "DD0000"},
        pattern="ember_trail",
    ),
    _country(
        id="japan",
        name="Japan",
        flag="🇯🇵",
        about="Crisp snowy white with a glowing crimson rising-sun focus.",
        description="Snowy white ring with a crimson rising-sun halo. Listening keeps the talker pair bright.",
        shot="halo",
        accent="#BC002D",
        colours={"primary": "FFFFFF", "secondary": "BC002D", "error": "BC002D"},
        pattern="rising_halo",
    ),
    _country(
        id="ukraine",
        name="Ukraine",
        flag="🇺🇦",
        about="Vivid sky blue and bright sunflower yellow halo breathing.",
        description="Sky blue and sunflower yellow halo. Listening points a bright pair at the talker.",
        shot="halo",
        accent="#FFD700",
        colours={"primary": "0057B7", "secondary": "FFD700", "error": "E23B3B"},
        pattern="sky_halo",
    ),
    _country(
        id="brazil",
        name="Brazil",
        flag="🇧🇷",
        about="Lush green, sunny yellow diamond, and royal blue globe lineup.",
        description="Green field, yellow diamond, and blue globe lineup around the ring.",
        shot="lineup",
        accent="#FFDF00",
        colours={"primary": "009C3B", "secondary": "FFDF00", "tertiary": "002776", "error": "E23B3B"},
        pattern="tropical_lineup",
    ),
]


def country_layout(theme: dict) -> list[tuple[int, int, int]]:
    p = theme["palette"]
    pattern = theme["pattern"]
    primary, secondary = p["primary"], p["secondary"]
    tertiary = p.get("tertiary", secondary)
    if pattern == "split_wave":
        return band_layout([(primary, 6), (secondary, 6)])
    if pattern == "castle_halo":
        return band_layout([(primary, 6), (secondary, 4), (tertiary, 2)])
    if pattern == "union_sequence":
        return [primary, secondary, tertiary, secondary, primary, secondary, tertiary, secondary, primary, secondary, tertiary, secondary]
    if pattern == "iberian_halo":
        return band_layout([(primary, 3), (secondary, 6), (primary, 3)])
    if pattern == "stars_lineup":
        return [primary, secondary, primary, secondary, tertiary, secondary, tertiary, secondary, tertiary, secondary, tertiary, secondary]
    if pattern == "tricolour":
        return band_layout([(primary, 4), (secondary, 4), (tertiary, 4)])
    if pattern == "ember_trail":
        return band_layout([(tertiary, 4), (primary, 4), (secondary, 4)])
    if pattern == "rising_halo":
        layout = [primary] * LEDS
        layout[5] = secondary
        layout[6] = secondary
        return layout
    if pattern == "sky_halo":
        return band_layout([(primary, 6), (secondary, 6)])
    if pattern == "tropical_lineup":
        layout = [primary] * LEDS
        layout[0] = secondary
        layout[1] = secondary
        layout[5] = secondary
        layout[6] = secondary
        layout[7] = secondary
        layout[11] = secondary
        layout[3] = tertiary
        return layout
    raise ValueError(f"unknown country pattern {pattern}")


def country_designs_for(theme: dict) -> list[tuple[str, int | str, list]]:
    p = theme["palette"]
    pattern = theme["pattern"]
    primary, secondary = p["primary"], p["secondary"]
    tertiary = p.get("tertiary", secondary)
    err = p.get("error", (226, 48, 56))
    talker = brightest(primary, secondary, tertiary)
    layout = country_layout(theme)

    listen = country_listen(layout, talker)
    end = fade_end(talker)
    if pattern == "split_wave":
        think = flag_wave(primary, secondary)
        talk = breathe(secondary, lo=0.22, hi=0.95)
        identify = flag_wave(primary, secondary, n=36, ms=45)
        pair_frames = pairing(primary, secondary)
        call_out = spin_spot(secondary)
    elif pattern == "castle_halo":
        think = castle_halo(primary, secondary, tertiary)
        talk = breathe(tertiary, lo=0.22, hi=0.95)
        identify = dual_spin(secondary, tertiary, n=36, ms=45)
        pair_frames = pairing(primary, tertiary)
        call_out = spin_spot(tertiary)
    elif pattern == "union_sequence":
        think = union_sequence(primary, secondary, tertiary)
        talk = breathe(secondary, lo=0.22, hi=0.9)
        identify = union_sequence(primary, secondary, tertiary, n=36, ms=45)
        pair_frames = pairing(primary, tertiary)
        call_out = spin_spot(secondary)
    elif pattern == "iberian_halo":
        think = spin_spot(secondary, width=1.8)
        talk = breathe(secondary, lo=0.22, hi=0.95)
        identify = dual_spin(primary, secondary, n=36, ms=45)
        pair_frames = pairing(primary, secondary)
        call_out = spin_spot(secondary)
    elif pattern == "stars_lineup":
        think = stars_lineup(primary, secondary, tertiary)
        talk = breathe(secondary, lo=0.22, hi=0.92)
        identify = stars_lineup(primary, secondary, tertiary, n=36, ms=50)
        pair_frames = pairing(primary, tertiary)
        call_out = chase([tertiary, secondary], trail=4)
    elif pattern == "tricolour":
        think = tricolour_sequence(primary, secondary, tertiary)
        talk = breathe(secondary, lo=0.22, hi=0.92)
        identify = tricolour_sequence(primary, secondary, tertiary, n=36, ms=50)
        pair_frames = pairing(primary, tertiary)
        call_out = spin_spot(tertiary)
    elif pattern == "ember_trail":
        think = chase([primary, secondary, scale(secondary, 0.45)], trail=5)
        talk = breathe(secondary, lo=0.22, hi=0.95)
        identify = chase([primary, secondary], n=36, ms=45, trail=5)
        pair_frames = pairing(primary, secondary)
        call_out = sweep(primary, secondary)
    elif pattern == "rising_halo":
        think = rising_sun(primary, secondary)
        talk = breathe(primary, lo=0.28, hi=0.95)
        identify = rising_sun(primary, secondary, n=36, ms=50, focus=3)
        pair_frames = pairing(primary, secondary)
        call_out = spin_spot(secondary)
    elif pattern == "sky_halo":
        think = dual_spin(primary, secondary)
        talk = breathe(secondary, lo=0.22, hi=0.95)
        identify = dual_spin(primary, secondary, n=36, ms=45)
        pair_frames = pairing(primary, secondary)
        call_out = spin_spot(secondary)
    elif pattern == "tropical_lineup":
        think = brazil_lineup(primary, secondary, tertiary)
        talk = breathe(secondary, lo=0.22, hi=0.95)
        identify = brazil_lineup(primary, secondary, tertiary, n=36, ms=50)
        pair_frames = pairing(primary, secondary)
        call_out = spin_spot(secondary)
    else:
        raise ValueError(f"unknown country pattern {pattern}")

    error = flash_error(err)
    timer = breathe(secondary, n=16, ms=60, lo=0.25, hi=1.0)
    timer_short = pulse_once(secondary, n=8, ms=40)
    volume = volume_ramp([primary, secondary, tertiary] if tertiary != secondary else [primary, secondary])
    assist = volume_ramp([primary, secondary])
    mute = mute_hold(err)
    unmute = pulse_once(talker, n=10, ms=45, peak=0.9)
    dnd = pulse_once(tertiary, n=8, ms=50, peak=0.7)
    call_in = call_ring(primary, secondary)
    call_live = breathe(primary, n=20, ms=80, lo=0.2, hi=0.75)
    call_end = fade_end(tertiary)

    return [
        ("Listen", 0, listen),
        ("Listen End", "once", end),
        ("Think", 0, think),
        ("Speak", 0, talk),
        ("Error", "once", error),
        ("Timer", 0, timer),
        ("Timer Flash", "once", timer_short),
        ("Volume", 0, volume),
        ("Reply Volume", 0, assist),
        ("Mute", 0, mute),
        ("Unmute", "once", unmute),
        ("Do Not Disturb", "once", dnd),
        ("Identify", 0, identify),
        ("Bluetooth Pair", 0, pair_frames),
        ("Calling", 0, call_out),
        ("Incoming Call", 0, call_in),
        ("In Call", 0, call_live),
        ("Call Over", "once", call_end),
    ]


def designs_for(theme: dict) -> list[tuple[str, int | str, list]]:
    if theme.get("collection") == "countries":
        return country_designs_for(theme)
    p = theme["palette"]
    style = theme["style"]
    night = style == "night"
    dim = 0.55 if night else 1.0

    def C(key: str) -> tuple[int, int, int]:
        colour = p[key]
        return scale(colour, dim) if night else colour

    keys = {
        "lcars": ("amber", "cyan", "gold", "red"),
        "jarvis": ("ice", "white", "blue", "red"),
        "quantum": ("teal", "magenta", "blue", "red"),
        "aurora": ("emerald", "cyan", "violet", "red"),
        "sunset": ("coral", "amber", "plum", "red"),
        "cyber": ("pink", "cyan", "purple", "red"),
        "night": ("amber", "candle", "gold", "red"),
        "arcade": ("yellow", "blue", "green", "red"),
    }[style]
    primary, secondary, tertiary, err = (C(k) for k in keys)

    listen = listen_design(primary, secondary)
    end = fade_end(primary)
    if style in {"jarvis", "aurora"}:
        think = dual_spin(primary, secondary)
    elif style in {"cyber", "arcade"}:
        think = chase([primary, secondary, tertiary], trail=5)
    elif style == "quantum":
        think = sweep(primary, secondary)
    else:
        think = spin_spot(primary, width=1.8)
    talk = breathe(secondary, lo=0.22 if not night else 0.12, hi=0.95 if not night else 0.7)
    error = flash_error(err)
    if style == "arcade":
        timer = bounce_timer(C("red"), C("yellow"))
    elif style == "cyber":
        timer = chase([primary, secondary], trail=3, ms=45)
    else:
        timer = breathe(secondary, n=16, ms=60, lo=0.25, hi=1.0)
    timer_short = pulse_once(secondary, n=8, ms=40)
    volume = volume_ramp([tertiary, primary, secondary])
    assist = volume_ramp([primary, secondary])
    mute = mute_hold(err if style != "night" else C("red"))
    unmute = pulse_once(tertiary, n=10, ms=45, peak=0.9 if not night else 0.55)
    dnd = pulse_once(tertiary, n=8, ms=50, peak=0.7 if not night else 0.4)
    if style == "arcade":
        identify = rainbow_identify()
    elif style == "aurora":
        identify = curtain([primary, secondary, tertiary], n=36)
    else:
        identify = dual_spin(primary, secondary, n=36, ms=45)
    pair_frames = pairing(primary, secondary) if style != "arcade" else pixel_chase([C("red"), C("green"), C("blue"), C("yellow")])
    call_out = spin_spot(secondary, n=20, ms=60)
    call_in = call_ring(primary, secondary)
    call_live = breathe(primary, n=20, ms=80, lo=0.2, hi=0.75 if not night else 0.5)
    call_end = fade_end(tertiary)

    named = [
        ("Listen", 0, listen),
        ("Listen End", "once", end),
        ("Think", 0, think),
        ("Speak", 0, talk),
        ("Error", "once", error),
        ("Timer", 0, timer),
        ("Timer Flash", "once", timer_short),
        ("Volume", 0, volume),
        ("Reply Volume", 0, assist),
        ("Mute", 0, mute),
        ("Unmute", "once", unmute),
        ("Do Not Disturb", "once", dnd),
        ("Identify", 0, identify),
        ("Bluetooth Pair", 0, pair_frames),
        ("Calling", 0, call_out),
        ("Incoming Call", 0, call_in),
        ("In Call", 0, call_live),
        ("Call Over", "once", call_end),
    ]
    return named


SLOT_FOR_DESIGN = {
    "Listen": "listen",
    "Listen End": "end",
    "Think": "think",
    "Speak": "talk",
    "Error": "error",
    "Timer": "timer",
    "Timer Flash": "timer_short",
    "Volume": "volume",
    "Reply Volume": "assist_volume",
    "Mute": "mute",
    "Unmute": "unmute",
    "Do Not Disturb": "dnd",
    "Identify": "identify",
    "Bluetooth Pair": "bt_pairing",
    "Calling": "call_out",
    "Incoming Call": "call_in",
    "In Call": "call_live",
    "Call Over": "call_end",
}


def pack_text(theme: dict) -> str:
    designs = designs_for(theme)
    lines = [
        "hassmic ring pack 1",
        f"name {theme['name']}",
        f"author {theme['author']}",
        f"about {theme['about']}",
        f"shot {theme['shot']}",
    ]
    uses = []
    for i, (dname, loop, frames) in enumerate(designs, start=1):
        full = f"{theme['name']} {dname}"
        if len(full.encode("utf-8")) > 47:
            full = dname
        lines.append("design")
        lines.append(design_text(full, loop, frames).rstrip("\n"))
        lines.append("end")
        uses.append(f"use {SLOT_FOR_DESIGN[dname]} {i}")
    lines.extend(uses)
    return "\n".join(lines) + "\n"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    packs = []
    for theme in THEMES + COUNTRY_THEMES:
        text = pack_text(theme)
        path = OUT / f"{theme['id']}.ringpack"
        path.write_text(text, encoding="utf-8", newline="\n")
        packs.append(
            {
                "id": theme["id"],
                "name": theme["name"],
                "description": theme["description"],
                "tags": theme["tags"],
                "accent": theme["accent"],
                "shot": theme["shot"],
                "author": theme["author"],
                "about": theme["about"],
                "bytes": path.stat().st_size,
                "download": f"/ringpacks/{theme['id']}.ringpack",
                "slots": SLOTS,
            }
        )
        if theme.get("flag"):
            packs[-1]["flag"] = theme["flag"]
            packs[-1]["country"] = theme.get("country", theme["name"])
        print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size} bytes)")
    MANIFEST.write_text(
        json.dumps(
            {
                "site": "https://echo.gosnay.co.uk",
                "format": {
                    "extension": ".ringpack",
                    "header": "hassmic ring pack 1",
                    "leds": 12,
                    "slots": SLOTS,
                },
                "packs": packs,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {MANIFEST.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
