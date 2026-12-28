#!/usr/bin/env python3
"""Validate every generated .soundpack against echo-dot-assist's checks.

Mirrors web/tar.js packRead and src/hassmic/sounds.c sound_own_check:
USTAR tar, pack.json first, hassmic_sounds == 1, string name, PCM WAV
format 1 / mono / 16-bit / 48000 Hz, duration limits, non-silent, no clipping.
"""
from __future__ import annotations

import json
import math
import struct
import sys
import tarfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACK_DIR = ROOT / "public" / "packs"
MANIFEST = ROOT / "public" / "packs.json"

SOUND_IDS = {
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
}

MAX_SECS = {
    "wake": 2,
    "touch": 2,
    "mics_off": 5,
    "mics_on": 5,
    "volume": 2,
    "bluetooth_on": 5,
    "bluetooth_off": 5,
    "identify": 5,
    "drop_in": 2,
    "call_on": 2,
    "call_off": 5,
    "ring_in": 30,
    "ring_out": 30,
}

RATE = 48000
MIN_SECS = 0.1
CLIP_PEAK = 32767  # full-scale clip
failures: list[str] = []


def fail(msg: str) -> None:
    failures.append(msg)
    print(f"FAIL  {msg}")


def ok(msg: str) -> None:
    print(f"ok    {msg}")


def parse_wav(data: bytes) -> dict:
    if len(data) < 44 or data[0:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ValueError("not a RIFF WAVE")
    pos = 12
    fmt = ch = rate = bits = None
    pcm = None
    while pos + 8 <= len(data):
        chunk = data[pos : pos + 4]
        size = struct.unpack_from("<I", data, pos + 4)[0]
        body = pos + 8
        if body + size > len(data):
            raise ValueError("chunk runs past end")
        if chunk == b"fmt " and size >= 16:
            fmt, ch, rate = struct.unpack_from("<HHI", data, body)
            bits = struct.unpack_from("<H", data, body + 14)[0]
        elif chunk == b"data" and ch:
            pcm = data[body : body + size]
            break
        pos = body + size + (size & 1)
    if fmt is None or pcm is None:
        raise ValueError("missing fmt or data")
    return {"fmt": fmt, "ch": ch, "rate": rate, "bits": bits, "pcm": pcm}


def check_wav(pack: str, sid: str, data: bytes) -> None:
    label = f"{pack}/{sid}.wav"
    try:
        info = parse_wav(data)
    except ValueError as e:
        fail(f"{label}: {e}")
        return
    if info["fmt"] != 1 or info["ch"] != 1 or info["bits"] != 16 or info["rate"] != RATE:
        fail(
            f"{label}: expected PCM mono 16-bit {RATE} Hz, got "
            f"format {info['fmt']}, {info['ch']} ch, {info['bits']} bit, {info['rate']} Hz"
        )
        return
    pcm = info["pcm"]
    if len(pcm) % 2:
        fail(f"{label}: odd PCM byte count")
        return
    n = len(pcm) // 2
    secs = n / RATE
    if secs < MIN_SECS:
        fail(f"{label}: too short ({secs:.3f}s)")
    if secs > MAX_SECS[sid]:
        fail(f"{label}: too long ({secs:.3f}s > {MAX_SECS[sid]}s)")
    samples = struct.unpack("<" + "h" * n, pcm)
    peak = max(abs(s) for s in samples)
    if peak == 0:
        fail(f"{label}: silent")
        return
    if peak >= CLIP_PEAK:
        fail(f"{label}: clipping (peak {peak})")
    rms = math.sqrt(sum(s * s for s in samples) / n) / 32768.0
    if rms < 0.005:
        fail(f"{label}: near-silent (RMS {20 * math.log10(rms):.1f} dBFS)")
    # Confirm the stdlib wave reader agrees.
    with wave.open(__import__("io").BytesIO(data), "rb") as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2 or w.getframerate() != RATE:
            fail(f"{label}: wave module disagrees with header parse")
    ok(f"{label}: {secs:.3f}s peak={peak} rms={20 * math.log10(max(rms, 1e-12)):.1f} dBFS")


def check_pack(path: Path) -> None:
    print(f"\n== {path.name} ==")
    raw = path.read_bytes()
    if len(raw) < 1024:
        fail(f"{path.name}: too small to be a tar")
        return
    # USTAR magic at offset 257 of the first header.
    if raw[257:262] != b"ustar":
        fail(f"{path.name}: missing ustar magic")
    try:
        tar = tarfile.open(path, "r:")
    except tarfile.TarError as e:
        fail(f"{path.name}: not a readable tar ({e})")
        return
    with tar:
        members = tar.getmembers()
        names = [m.name for m in members]
        if not names:
            fail(f"{path.name}: empty archive")
            return
        if names[0] != "pack.json":
            fail(f"{path.name}: pack.json is not first (got {names[0]!r})")
        else:
            ok(f"{path.name}: pack.json first")
        if any(m.type not in (tarfile.REGTYPE, tarfile.AREGTYPE) for m in members):
            fail(f"{path.name}: non-regular entries present")
        try:
            head = json.loads(tar.extractfile("pack.json").read().decode("utf-8"))
        except Exception as e:
            fail(f"{path.name}: pack.json unreadable ({e})")
            return
        if head.get("hassmic_sounds") != 1:
            fail(f"{path.name}: hassmic_sounds !== 1")
        if not isinstance(head.get("name"), str) or not head["name"].strip():
            fail(f"{path.name}: name is not a non-empty string")
        else:
            ok(f"{path.name}: name={head['name']!r}")
        wav_ids = []
        for m in members:
            if m.name == "pack.json":
                continue
            if not m.name.endswith(".wav") or "/" in m.name:
                fail(f"{path.name}: unexpected entry {m.name!r}")
                continue
            sid = m.name[:-4]
            if sid not in SOUND_IDS:
                fail(f"{path.name}: invalid sound id {sid!r}")
                continue
            wav_ids.append(sid)
            check_wav(path.stem, sid, tar.extractfile(m).read())
        missing = SOUND_IDS - set(wav_ids)
        extra = set(wav_ids) - SOUND_IDS
        if missing:
            fail(f"{path.name}: missing IDs {sorted(missing)}")
        if extra:
            fail(f"{path.name}: extra IDs {sorted(extra)}")
        if len(wav_ids) != len(set(wav_ids)):
            fail(f"{path.name}: duplicate WAV entries")
        if not missing and not extra:
            ok(f"{path.name}: all 13 sound IDs present")


def main() -> int:
    packs = sorted(PACK_DIR.glob("*.soundpack"))
    if len(packs) != 12:
        fail(f"expected 12 .soundpack files, found {len(packs)}")
    if MANIFEST.exists():
        manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
        ids = [p["id"] for p in manifest.get("packs", [])]
        if len(ids) != 12:
            fail(f"packs.json lists {len(ids)} packs")
        for pid in ids:
            if not (PACK_DIR / f"{pid}.soundpack").exists():
                fail(f"packs.json references missing {pid}.soundpack")
    else:
        fail("public/packs.json missing")
    for path in packs:
        check_pack(path)
    print()
    if failures:
        print(f"{len(failures)} failure(s)")
        return 1
    print(f"all {len(packs)} packs passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
