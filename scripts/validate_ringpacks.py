#!/usr/bin/env python3
"""Validate every generated .ringpack against echo-dot-assist's checks.

Mirrors ringdesign.c rd_parse / pack field rules and web/ring.js packParse
for version-1 shareable packs: header, UTF-8 field lengths, 12-LED frames,
loop bounds, and 1-based use indices.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK_DIR = ROOT / "public" / "ringpacks"
MANIFEST = ROOT / "public" / "ringpacks.json"

HEADER = "hassmic ring pack 1"
LEDS = 12
MAX_FRAMES = 1000
MAX_MS = 60000
NAME_MAX = 47
ABOUT_MAX = 199
SHOTS = {"halo", "lineup", "sequence", "trail"}
SLOTS = {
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
}
REQUIRED_SLOTS = {
    "listen",
    "end",
    "think",
    "talk",
    "error",
    "timer",
    "volume",
    "mute",
    "unmute",
    "dnd",
    "identify",
    "bt_pairing",
}
FRAME_RE = re.compile(r"^(\d+):([0-9A-Fa-f,]+)$")
HEX_RE = re.compile(r"^[0-9A-Fa-f]{6}$")
SLOT_RE = re.compile(r"^[a-z_]+$")

failures: list[str] = []


def fail(msg: str) -> None:
    failures.append(msg)
    print(f"FAIL  {msg}")


def ok(msg: str) -> None:
    print(f"ok    {msg}")


def field_ok(value: str, max_bytes: int, allow_empty: bool) -> str | None:
    raw = value.encode("utf-8")
    if not allow_empty and not raw:
        return "empty"
    if len(raw) > max_bytes:
        return f"{len(raw)} bytes, max {max_bytes}"
    if any(b < 0x20 or b == 0x7F for b in raw):
        return "control character"
    return None


def parse_design(lines: list[str], start: int, pack: str) -> tuple[dict | None, int]:
    """Parse a design block starting after the 'design' line. Returns (design, index of 'end')."""
    name = "Design"
    leds = 0
    loop: int | None = None
    frames: list[tuple[int, list[str]]] = []
    i = start
    while i < len(lines):
        line = lines[i]
        if line == "end":
            break
        if not line or line.startswith("#"):
            i += 1
            continue
        if line.startswith("name "):
            name = line[5:]
            err = field_ok(name, NAME_MAX, allow_empty=True)
            if err:
                fail(f"{pack}: design name {err}")
            if len(name.encode("utf-8")) >= 48:
                fail(f"{pack}: design name too long")
        elif line.startswith("leds "):
            if frames:
                fail(f"{pack}: leds after frames")
            try:
                leds = int(line[5:])
            except ValueError:
                fail(f"{pack}: bad leds")
                leds = 0
            if leds != LEDS:
                fail(f"{pack}: leds {leds}, expected {LEDS}")
        elif line.startswith("loop "):
            value = line[5:]
            if value == "once":
                loop = -1
            else:
                try:
                    loop = int(value)
                except ValueError:
                    fail(f"{pack}: bad loop {value!r}")
                    loop = 0
                if loop < 0 or loop >= MAX_FRAMES:
                    fail(f"{pack}: loop {loop} out of range")
        elif line[0].isdigit():
            m = FRAME_RE.match(line)
            if not m:
                fail(f"{pack}: bad frame line {line!r}")
                i += 1
                continue
            ms = int(m.group(1))
            if not (1 <= ms <= MAX_MS):
                fail(f"{pack}: frame ms {ms} out of range")
            if not leds:
                fail(f"{pack}: leds before the frames")
            colours = m.group(2).split(",")
            if len(colours) != LEDS:
                fail(f"{pack}: frame has {len(colours)} colours, expected {LEDS}")
            for c in colours:
                if not HEX_RE.match(c):
                    fail(f"{pack}: colour {c!r} is not RRGGBB")
            expected_len = LEDS * 7 - 1
            if len(m.group(2)) != expected_len:
                fail(f"{pack}: frame colour payload length {len(m.group(2))}, expected {expected_len}")
            frames.append((ms, colours))
            if len(frames) > MAX_FRAMES:
                fail(f"{pack}: more than {MAX_FRAMES} frames")
        else:
            fail(f"{pack}: not a design line {line!r}")
        i += 1
    else:
        fail(f"{pack}: design block missing end")
        return None, i
    if not frames:
        fail(f"{pack}: a design needs a frame")
    if not (1 <= len(frames) <= MAX_FRAMES):
        fail(f"{pack}: {len(frames)} frames")
    if loop is None:
        loop = 0
    if loop >= len(frames):
        fail(f"{pack}: the loop starts after the last frame")
    if leds != LEDS:
        fail(f"{pack}: design {name!r} leds {leds}")
    return {"name": name, "leds": leds, "loop": loop, "frames": frames}, i


def check_pack(path: Path) -> None:
    raw = path.read_bytes()
    if b"\r" in raw:
        fail(f"{path.name}: CR line endings, expected LF")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        fail(f"{path.name}: not UTF-8")
        return
    if not text.endswith("\n"):
        fail(f"{path.name}: missing trailing newline")
    lines = text.split("\n")
    if lines and lines[-1] == "":
        lines = lines[:-1]
    if not lines or lines[0] != HEADER:
        fail(f"{path.name}: first line must be {HEADER!r}")
        return

    name = ""
    author = ""
    about = ""
    shot = ""
    designs: list[dict] = []
    uses: list[tuple[str, str]] = []
    seen_slots: set[str] = set()
    i = 1
    while i < len(lines):
        line = lines[i]
        if not line:
            i += 1
            continue
        if line.startswith("name "):
            name = line[5:]
            err = field_ok(name, NAME_MAX, allow_empty=False)
            if err:
                fail(f"{path.name}: pack name {err}")
        elif line.startswith("author "):
            author = line[7:]
            err = field_ok(author, NAME_MAX, allow_empty=True)
            if err:
                fail(f"{path.name}: author {err}")
        elif line.startswith("about "):
            about = line[6:]
            err = field_ok(about, ABOUT_MAX, allow_empty=True)
            if err:
                fail(f"{path.name}: about {err}")
        elif line.startswith("shot "):
            shot = line[5:]
            if shot not in SHOTS:
                fail(f"{path.name}: shot {shot!r} not in {sorted(SHOTS)}")
        elif line == "design":
            design, end_at = parse_design(lines, i + 1, path.name)
            if design:
                designs.append(design)
            i = end_at
        elif line.startswith("use "):
            parts = line.split(" ")
            if len(parts) != 3:
                fail(f"{path.name}: use line {line!r}")
            else:
                _, slot, what = parts
                if not SLOT_RE.match(slot) or slot not in SLOTS:
                    fail(f"{path.name}: unknown slot {slot!r}")
                if slot in seen_slots:
                    fail(f"{path.name}: slot {slot} used twice")
                seen_slots.add(slot)
                uses.append((slot, what))
        else:
            fail(f"{path.name}: not a pack line {line!r}")
        i += 1

    if not name:
        fail(f"{path.name}: a pack needs a name")
    if not designs:
        fail(f"{path.name}: no designs")
    if len(designs) > 100:
        fail(f"{path.name}: more than 100 designs")

    assigned = {}
    for slot, what in uses:
        if what == "stock":
            assigned[slot] = 0
            continue
        if what == "0":
            fail(f"{path.name}: use {slot} 0 is invalid; use stock")
            continue
        try:
            n = int(what)
        except ValueError:
            fail(f"{path.name}: use {slot} {what!r} is not an index or stock")
            continue
        if n < 1 or n > len(designs):
            fail(f"{path.name}: use {slot} {n} is not a 1-based design index")
        assigned[slot] = n

    missing = REQUIRED_SLOTS - set(assigned)
    if missing:
        fail(f"{path.name}: missing required slots {sorted(missing)}")

    listen_idx = assigned.get("listen")
    if listen_idx:
        first = designs[listen_idx - 1]["frames"][0][1]
        # talker pair should be among the brighter LEDs on the opening listen frame
        def lum(h: str) -> int:
            return int(h[0:2], 16) + int(h[2:4], 16) + int(h[4:6], 16)

        pair = lum(first[10]) + lum(first[11])
        others = sorted((lum(first[i]) for i in range(12) if i not in (10, 11)), reverse=True)
        if pair < (others[0] + others[1] if others else 0):
            fail(f"{path.name}: listen opening frame should accent LEDs 10 and 11")

    vol_idx = assigned.get("volume")
    if vol_idx:
        first = designs[vol_idx - 1]["frames"][0][1]
        if len(set(first)) < 2:
            fail(f"{path.name}: volume first frame should map distinct colours across LEDs")

    if not failures or not any(path.name in f for f in failures[-20:]):
        ok(f"{path.name}: {len(designs)} designs, {len(uses)} slots, shot {shot or 'halo'}")
    else:
        # still print a summary if this pack had issues mixed with earlier ones
        pack_fails = [f for f in failures if f.startswith(path.name)]
        if not pack_fails:
            ok(f"{path.name}: {len(designs)} designs, {len(uses)} slots, shot {shot or 'halo'}")


def main() -> int:
    packs = sorted(PACK_DIR.glob("*.ringpack"))
    if len(packs) != 20:
        fail(f"expected 20 .ringpack files, found {len(packs)}")
    if MANIFEST.exists():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        ids = [p["id"] for p in manifest.get("packs", [])]
        if len(ids) != 20:
            fail(f"ringpacks.json lists {len(ids)} packs")
        for pid in ids:
            if not (PACK_DIR / f"{pid}.ringpack").exists():
                fail(f"ringpacks.json references missing {pid}.ringpack")
        shots = {p["id"]: p.get("shot") for p in manifest.get("packs", [])}
        expected_shots = {
            "lcars-bridge": "halo",
            "jarvis-core": "halo",
            "quantum-leap": "sequence",
            "aurora-borealis": "trail",
            "sunset-ember": "halo",
            "cyberpunk-neon": "lineup",
            "late-night-amber": "halo",
            "retro-arcade": "lineup",
            "poland": "halo",
            "gibraltar": "halo",
            "united-kingdom": "sequence",
            "spain": "halo",
            "united-states": "lineup",
            "ireland": "sequence",
            "italy": "sequence",
            "france": "sequence",
            "germany": "trail",
            "japan": "halo",
            "ukraine": "halo",
            "brazil": "lineup",
        }
        country_ids = {
            "poland",
            "gibraltar",
            "united-kingdom",
            "spain",
            "united-states",
            "ireland",
            "italy",
            "france",
            "germany",
            "japan",
            "ukraine",
            "brazil",
        }
        tagged = {p["id"]: p.get("tags", []) for p in manifest.get("packs", [])}
        for pid in country_ids:
            if "countries" not in tagged.get(pid, []):
                fail(f"ringpacks.json {pid} is missing the countries tag")
            if not next((p.get("flag") for p in manifest.get("packs", []) if p["id"] == pid), None):
                fail(f"ringpacks.json {pid} is missing a country flag badge")
        for pid, shot in expected_shots.items():
            if shots.get(pid) != shot:
                fail(f"ringpacks.json {pid} shot {shots.get(pid)!r}, expected {shot}")
    else:
        fail("public/ringpacks.json missing")
    before = len(failures)
    for path in packs:
        check_pack(path)
    print()
    if failures:
        print(f"{len(failures)} failure(s)")
        return 1
    print(f"all {len(packs)} ring packs passed")
    return 0 if not failures else 1


if __name__ == "__main__":
    sys.exit(main())
