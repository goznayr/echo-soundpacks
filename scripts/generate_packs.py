#!/usr/bin/env python3
"""Synthesize the eight starter sound packs for echo-dot-assist.

Each pack covers all 13 replaceable sound IDs. Output is 48 kHz mono 16-bit PCM
WAV plus an uncompressed USTAR .soundpack (pack.json first), matching
echo-dot-assist web/tar.js and src/hassmic/sounds.c sound_own_check.

    python3 scripts/generate_packs.py
"""
from __future__ import annotations

import hashlib
import io
import json
import math
import tarfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "packs"
RATE = 48000
PEAK_DB = -1.5
RMS_TARGET_DB = -13.0
MTIME = 1700000000

SOUND_IDS = [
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
]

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

# Target lengths used while composing, all inside the firmware limits.
DUR = {
    "wake": 0.36,
    "touch": 0.28,
    "mics_off": 0.55,
    "mics_on": 0.55,
    "volume": 0.16,
    "bluetooth_on": 0.62,
    "bluetooth_off": 0.58,
    "identify": 2.05,
    "drop_in": 0.72,
    "call_on": 0.48,
    "call_off": 0.62,
    "ring_in": 3.20,
    "ring_out": 3.00,
}


def midi(n: float) -> float:
    return 440.0 * (2.0 ** ((n - 69.0) / 12.0))


def n_samples(dur: float) -> int:
    return max(1, int(round(dur * RATE)))


def timeline(dur: float) -> np.ndarray:
    return np.arange(n_samples(dur), dtype=np.float64) / RATE


def fade(x: np.ndarray, fade_in: float = 0.004, fade_out: float = 0.012) -> np.ndarray:
    y = np.array(x, dtype=np.float64, copy=True)
    ni = min(len(y), max(1, int(fade_in * RATE)))
    no = min(len(y), max(1, int(fade_out * RATE)))
    if ni:
        y[:ni] *= np.linspace(0.0, 1.0, ni)
    if no:
        y[-no:] *= np.linspace(1.0, 0.0, no)
    return y


def env_exp(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / RATE
    a = np.clip(t / max(attack, 1e-4), 0.0, 1.0)
    d = np.exp(-t / max(decay, 1e-4))
    return a * d


def env_adsr(n: int, a: float, d: float, s: float, r: float, sustain: float = 0.7) -> np.ndarray:
    t = np.arange(n, dtype=np.float64) / RATE
    dur = n / RATE
    out = np.zeros(n, dtype=np.float64)
    for i, ti in enumerate(t):
        if ti < a:
            out[i] = ti / max(a, 1e-4)
        elif ti < a + d:
            out[i] = 1.0 - (1.0 - sustain) * ((ti - a) / max(d, 1e-4))
        elif ti < max(dur - r, a + d):
            out[i] = sustain
        else:
            remain = max(dur - ti, 0.0)
            out[i] = sustain * (remain / max(r, 1e-4))
    return out


def sine(freq: float, dur: float, phase: float = 0.0) -> np.ndarray:
    t = timeline(dur)
    return np.sin(2.0 * math.pi * freq * t + phase)


def square_soft(freq: float, dur: float, harmonics: int = 9) -> np.ndarray:
    t = timeline(dur)
    y = np.zeros_like(t)
    for k in range(1, harmonics + 1, 2):
        y += np.sin(2.0 * math.pi * freq * k * t) / k
    return y * (4.0 / math.pi)


def triangle(freq: float, dur: float, harmonics: int = 8) -> np.ndarray:
    t = timeline(dur)
    y = np.zeros_like(t)
    for i, k in enumerate(range(1, harmonics + 1, 2)):
        y += ((-1) ** i) * np.sin(2.0 * math.pi * freq * k * t) / (k * k)
    return y * (8.0 / (math.pi ** 2))


def fm(carrier: float, ratio: float, index: float, dur: float, index_decay: float | None = None) -> np.ndarray:
    t = timeline(dur)
    idx = np.full_like(t, index)
    if index_decay:
        idx = index * np.exp(-t / index_decay)
    mod = np.sin(2.0 * math.pi * carrier * ratio * t)
    return np.sin(2.0 * math.pi * carrier * t + idx * mod)


def noise(dur: float, rng: np.random.Generator) -> np.ndarray:
    return rng.uniform(-1.0, 1.0, n_samples(dur))


def one_pole_lp(x: np.ndarray, cutoff: float) -> np.ndarray:
    a = math.exp(-2.0 * math.pi * cutoff / RATE)
    y = np.empty_like(x)
    acc = 0.0
    b = 1.0 - a
    for i, v in enumerate(x):
        acc = b * v + a * acc
        y[i] = acc
    return y


def one_pole_hp(x: np.ndarray, cutoff: float) -> np.ndarray:
    return x - one_pole_lp(x, cutoff)


def mix_at(dest: np.ndarray, src: np.ndarray, at: float, gain: float = 1.0) -> None:
    start = int(round(at * RATE))
    if start >= len(dest):
        return
    end = min(len(dest), start + len(src))
    dest[start:end] += src[: end - start] * gain


def tone(freq: float, dur: float, attack: float, decay: float, kind: str = "sine") -> np.ndarray:
    n = n_samples(dur)
    if kind == "square":
        osc = square_soft(freq, dur)
    elif kind == "tri":
        osc = triangle(freq, dur)
    else:
        osc = sine(freq, dur)
    return osc[:n] * env_exp(n, attack, decay)


def chord(freqs: list[float], dur: float, attack: float, decay: float, kind: str = "sine") -> np.ndarray:
    y = np.zeros(n_samples(dur), dtype=np.float64)
    g = 1.0 / max(len(freqs), 1)
    for f in freqs:
        y += tone(f, dur, attack, decay, kind) * g
    return y


def bell(freq: float, dur: float, decay: float, brightness: float = 1.0) -> np.ndarray:
    n = n_samples(dur)
    t = np.arange(n, dtype=np.float64) / RATE
    partials = [
        (1.00, 1.00, decay),
        (2.01, 0.42 * brightness, decay * 0.55),
        (2.99, 0.22 * brightness, decay * 0.38),
        (4.18, 0.12 * brightness, decay * 0.24),
        (5.43, 0.07 * brightness, decay * 0.16),
    ]
    y = np.zeros(n, dtype=np.float64)
    for ratio, amp, dec in partials:
        y += amp * np.sin(2.0 * math.pi * freq * ratio * t) * np.exp(-t / dec)
    y *= np.clip(t / 0.003, 0.0, 1.0)
    return y


def marimba(freq: float, dur: float) -> np.ndarray:
    n = n_samples(dur)
    t = np.arange(n, dtype=np.float64) / RATE
    y = (
        np.sin(2.0 * math.pi * freq * t) * np.exp(-t / 0.18)
        + 0.35 * np.sin(2.0 * math.pi * freq * 3.98 * t) * np.exp(-t / 0.06)
        + 0.12 * np.sin(2.0 * math.pi * freq * 9.1 * t) * np.exp(-t / 0.03)
    )
    y *= np.clip(t / 0.002, 0.0, 1.0)
    return y


def rhodes(freq: float, dur: float) -> np.ndarray:
    n = n_samples(dur)
    body = fm(freq, 1.0, 1.6, dur, index_decay=0.22)
    tine = 0.28 * fm(freq * 2.0, 1.0, 0.8, dur, index_decay=0.08)
    y = (body + tine) * env_exp(n, 0.006, 0.42)
    return y


def click(dur: float, rng: np.random.Generator, hp: float, lp: float, decay: float) -> np.ndarray:
    n = n_samples(dur)
    x = noise(dur, rng) * env_exp(n, 0.0006, decay)
    x = one_pole_hp(x, hp)
    x = one_pole_lp(x, lp)
    return x


def gated_rms(y: np.ndarray) -> float:
    peak = float(np.max(np.abs(y))) if len(y) else 0.0
    if peak < 1e-12:
        return 0.0
    active = y[np.abs(y) >= peak * 0.02]
    if len(active) < 32:
        active = y
    return math.sqrt(float(np.mean(active * active)))


def normalize(x: np.ndarray, rms_db: float = RMS_TARGET_DB, peak_db: float = PEAK_DB) -> np.ndarray:
    y = np.array(x, dtype=np.float64, copy=True)
    peak = np.max(np.abs(y)) if len(y) else 0.0
    if peak < 1e-9:
        raise RuntimeError("silent buffer")
    y /= peak
    rms = gated_rms(y)
    target_rms = 10.0 ** (rms_db / 20.0)
    peak_lim = 10.0 ** (peak_db / 20.0)
    if rms > 1e-9:
        y *= target_rms / rms
    peak = np.max(np.abs(y))
    if peak > peak_lim:
        y *= peak_lim / peak
    rms = gated_rms(y)
    if rms < target_rms * 0.9:
        lift = min(target_rms / max(rms, 1e-9), peak_lim / max(np.max(np.abs(y)), 1e-9))
        y *= lift
    peak = np.max(np.abs(y))
    if peak > peak_lim:
        y *= peak_lim / peak
    return y


def ensure_min_len(x: np.ndarray, min_s: float = 0.12) -> np.ndarray:
    need = n_samples(min_s)
    if len(x) >= need:
        return x
    y = np.zeros(need, dtype=np.float64)
    y[: len(x)] = x
    return y


def trim_to(x: np.ndarray, max_s: float) -> np.ndarray:
    return x[: n_samples(max_s)]


def write_wav(path: Path, samples: np.ndarray) -> None:
    pcm = np.clip(np.round(samples * 32767.0), -32767, 32767).astype("<i2")
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())


def wav_bytes(samples: np.ndarray) -> bytes:
    buf = io.BytesIO()
    pcm = np.clip(np.round(samples * 32767.0), -32767, 32767).astype("<i2")
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


def write_soundpack(path: Path, name: str, wavs: dict[str, bytes]) -> None:
    pack_json = json.dumps({"hassmic_sounds": 1, "name": name}, separators=(",", ":")).encode("utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(path, "w", format=tarfile.USTAR_FORMAT) as tar:
        info = tarfile.TarInfo("pack.json")
        info.size = len(pack_json)
        info.mtime = MTIME
        info.mode = 0o644
        info.uid = 0
        info.gid = 0
        info.uname = ""
        info.gname = ""
        tar.addfile(info, io.BytesIO(pack_json))
        for sid in SOUND_IDS:
            data = wavs[sid]
            wi = tarfile.TarInfo(f"{sid}.wav")
            wi.size = len(data)
            wi.mtime = MTIME
            wi.mode = 0o644
            wi.uid = 0
            wi.gid = 0
            wi.uname = ""
            wi.gname = ""
            tar.addfile(wi, io.BytesIO(data))


# ---------------------------------------------------------------------------
# Pack voices
# ---------------------------------------------------------------------------

def lcars(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    a4, e5, a5, d5 = midi(69), midi(76), midi(81), midi(74)
    if sid == "wake":
        mix_at(y, tone(a4, 0.11, 0.004, 0.07, "tri"), 0.00, 0.9)
        mix_at(y, tone(e5, 0.16, 0.004, 0.09, "tri"), 0.10, 1.0)
        mix_at(y, tone(a5, 0.14, 0.003, 0.08), 0.20, 0.45)
    elif sid == "touch":
        mix_at(y, tone(e5, 0.08, 0.002, 0.04, "tri"), 0.00, 0.9)
        mix_at(y, tone(a5, 0.12, 0.002, 0.06, "tri"), 0.07, 0.8)
    elif sid == "volume":
        mix_at(y, tone(a5, 0.07, 0.0015, 0.035, "tri"), 0.00, 0.85)
        mix_at(y, tone(e5, 0.06, 0.0015, 0.03), 0.05, 0.4)
    elif sid == "mics_off":
        mix_at(y, tone(a5, 0.14, 0.004, 0.08, "tri"), 0.00)
        mix_at(y, tone(e5, 0.16, 0.004, 0.10, "tri"), 0.12)
        mix_at(y, tone(a4, 0.22, 0.004, 0.14, "tri"), 0.26)
    elif sid == "mics_on":
        mix_at(y, tone(a4, 0.14, 0.004, 0.08, "tri"), 0.00)
        mix_at(y, tone(e5, 0.16, 0.004, 0.10, "tri"), 0.12)
        mix_at(y, tone(a5, 0.22, 0.004, 0.14, "tri"), 0.26)
    elif sid == "bluetooth_on":
        mix_at(y, tone(d5, 0.16, 0.004, 0.09, "tri"), 0.00)
        mix_at(y, tone(a5, 0.28, 0.004, 0.16, "tri"), 0.14)
        mix_at(y, chord([e5, a5], 0.22, 0.006, 0.14), 0.32, 0.7)
    elif sid == "bluetooth_off":
        mix_at(y, tone(a5, 0.16, 0.004, 0.09, "tri"), 0.00)
        mix_at(y, tone(d5, 0.18, 0.004, 0.11, "tri"), 0.14)
        mix_at(y, tone(a4, 0.22, 0.005, 0.14, "tri"), 0.30)
    elif sid == "identify":
        for i, f in enumerate([a4, e5, a5, e5, a4, e5, a5, midi(84)]):
            mix_at(y, tone(f, 0.22, 0.004, 0.12, "tri"), 0.04 + i * 0.24, 0.9)
        mix_at(y, chord([a4, e5, a5], 0.42, 0.01, 0.28), 1.58, 0.7)
    elif sid == "drop_in":
        mix_at(y, tone(e5, 0.12, 0.003, 0.07, "tri"), 0.00)
        mix_at(y, tone(a5, 0.12, 0.003, 0.07, "tri"), 0.14)
        mix_at(y, tone(e5, 0.12, 0.003, 0.07, "tri"), 0.28)
        mix_at(y, tone(midi(84), 0.22, 0.004, 0.12), 0.44, 0.7)
    elif sid == "call_on":
        mix_at(y, tone(a4, 0.12, 0.004, 0.07, "tri"), 0.00)
        mix_at(y, tone(e5, 0.14, 0.004, 0.08, "tri"), 0.12)
        mix_at(y, chord([a4, e5, a5], 0.22, 0.006, 0.14), 0.24, 0.8)
    elif sid == "call_off":
        mix_at(y, chord([a4, e5], 0.16, 0.005, 0.10), 0.00)
        mix_at(y, tone(e5, 0.14, 0.004, 0.09, "tri"), 0.16)
        mix_at(y, tone(a4, 0.26, 0.005, 0.16, "tri"), 0.30)
    elif sid == "ring_in":
        for i in range(4):
            t0 = 0.08 + i * 0.78
            mix_at(y, tone(a4, 0.18, 0.004, 0.10, "tri"), t0, 0.8)
            mix_at(y, tone(e5, 0.18, 0.004, 0.10, "tri"), t0 + 0.16, 0.9)
            mix_at(y, tone(a5, 0.22, 0.004, 0.12, "tri"), t0 + 0.32, 0.75)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.10 + i * 0.95
            mix_at(y, tone(d5, 0.28, 0.008, 0.18, "tri"), t0, 0.85)
            mix_at(y, tone(a4, 0.34, 0.008, 0.22, "tri"), t0 + 0.30, 0.7)
    y = one_pole_lp(y, 6200)
    return fade(y, 0.003, 0.02)


def jarvis(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    c4, g4, c5, e5, g5 = midi(60), midi(67), midi(72), midi(76), midi(79)

    def shimmer(freq: float, dur: float) -> np.ndarray:
        n = n_samples(dur)
        base = sine(freq, dur) * env_exp(n, 0.012, 0.28)
        air = 0.18 * sine(freq * 2.003, dur) * env_exp(n, 0.02, 0.18)
        fifth = 0.22 * sine(freq * 1.5, dur) * env_exp(n, 0.016, 0.22)
        return base + air + fifth

    if sid == "wake":
        mix_at(y, shimmer(g4, 0.22), 0.00, 0.85)
        mix_at(y, shimmer(c5, 0.24), 0.10, 1.0)
    elif sid == "touch":
        mix_at(y, shimmer(e5, 0.22), 0.00, 0.9)
    elif sid == "volume":
        mix_at(y, shimmer(g5, 0.14), 0.00, 0.7)
    elif sid == "mics_off":
        mix_at(y, shimmer(g5, 0.22), 0.00)
        mix_at(y, shimmer(e5, 0.24), 0.14)
        mix_at(y, shimmer(c5, 0.28), 0.28)
    elif sid == "mics_on":
        mix_at(y, shimmer(c5, 0.22), 0.00)
        mix_at(y, shimmer(e5, 0.24), 0.14)
        mix_at(y, shimmer(g5, 0.28), 0.28)
    elif sid == "bluetooth_on":
        mix_at(y, shimmer(g4, 0.28), 0.00)
        mix_at(y, shimmer(c5, 0.34), 0.16)
        mix_at(y, shimmer(g5, 0.28), 0.32, 0.7)
    elif sid == "bluetooth_off":
        mix_at(y, shimmer(g5, 0.24), 0.00)
        mix_at(y, shimmer(c5, 0.28), 0.16)
        mix_at(y, shimmer(g4, 0.28), 0.30)
    elif sid == "identify":
        for i, f in enumerate([c5, e5, g5, e5, c5, g4]):
            mix_at(y, shimmer(f, 0.42), 0.06 + i * 0.30, 0.8)
        mix_at(y, shimmer(c5, 0.5), 1.55, 0.7)
    elif sid == "drop_in":
        mix_at(y, shimmer(e5, 0.28), 0.00)
        mix_at(y, shimmer(g5, 0.32), 0.18)
        mix_at(y, shimmer(c5, 0.30), 0.38, 0.75)
    elif sid == "call_on":
        mix_at(y, shimmer(g4, 0.22), 0.00)
        mix_at(y, shimmer(c5, 0.28), 0.12)
        mix_at(y, shimmer(e5, 0.26), 0.24, 0.8)
    elif sid == "call_off":
        mix_at(y, shimmer(e5, 0.22), 0.00)
        mix_at(y, shimmer(c5, 0.26), 0.16)
        mix_at(y, shimmer(g4, 0.30), 0.32)
    elif sid == "ring_in":
        for i in range(4):
            t0 = 0.06 + i * 0.78
            mix_at(y, shimmer(c5, 0.36), t0, 0.85)
            mix_at(y, shimmer(g5, 0.40), t0 + 0.22, 0.8)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.08 + i * 0.96
            mix_at(y, shimmer(g4, 0.50), t0, 0.8)
            mix_at(y, shimmer(c5, 0.46), t0 + 0.34, 0.75)
    y = one_pole_lp(y, 5400)
    return fade(y, 0.006, 0.03)


def quantum(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    notes = [midi(n) for n in (72, 74, 76, 79, 81, 84)]  # C pentatonic

    def blip(freq: float, dur: float) -> np.ndarray:
        n = n_samples(dur)
        yb = square_soft(freq, dur, 7) * env_exp(n, 0.003, 0.07)
        yb += 0.25 * sine(freq * 2, dur)[:n] * env_exp(n, 0.002, 0.04)
        return one_pole_lp(yb, 4800)

    if sid == "wake":
        mix_at(y, blip(notes[0], 0.10), 0.00)
        mix_at(y, blip(notes[2], 0.10), 0.09)
        mix_at(y, blip(notes[4], 0.14), 0.18)
    elif sid == "touch":
        mix_at(y, blip(notes[3], 0.09), 0.00)
        mix_at(y, blip(notes[5], 0.12), 0.08)
    elif sid == "volume":
        mix_at(y, blip(notes[5], 0.08), 0.00, 0.8)
    elif sid == "mics_off":
        mix_at(y, blip(notes[5], 0.10), 0.00)
        mix_at(y, blip(notes[3], 0.10), 0.12)
        mix_at(y, blip(notes[1], 0.14), 0.24)
        mix_at(y, blip(notes[0], 0.16), 0.36)
    elif sid == "mics_on":
        mix_at(y, blip(notes[0], 0.10), 0.00)
        mix_at(y, blip(notes[1], 0.10), 0.12)
        mix_at(y, blip(notes[3], 0.12), 0.24)
        mix_at(y, blip(notes[5], 0.16), 0.36)
    elif sid == "bluetooth_on":
        mix_at(y, blip(notes[1], 0.10), 0.00)
        mix_at(y, blip(notes[3], 0.10), 0.12)
        mix_at(y, blip(notes[5], 0.18), 0.24)
        mix_at(y, blip(notes[4], 0.16), 0.40, 0.7)
    elif sid == "bluetooth_off":
        mix_at(y, blip(notes[5], 0.10), 0.00)
        mix_at(y, blip(notes[3], 0.10), 0.12)
        mix_at(y, blip(notes[1], 0.18), 0.26)
    elif sid == "identify":
        seq = [0, 2, 4, 5, 4, 2, 0, 2, 4, 5]
        for i, idx in enumerate(seq):
            mix_at(y, blip(notes[idx], 0.12), 0.05 + i * 0.18, 0.85)
    elif sid == "drop_in":
        mix_at(y, blip(notes[4], 0.10), 0.00)
        mix_at(y, blip(notes[2], 0.10), 0.12)
        mix_at(y, blip(notes[4], 0.10), 0.24)
        mix_at(y, blip(notes[5], 0.18), 0.38)
    elif sid == "call_on":
        mix_at(y, blip(notes[0], 0.10), 0.00)
        mix_at(y, blip(notes[2], 0.10), 0.11)
        mix_at(y, blip(notes[4], 0.16), 0.22)
    elif sid == "call_off":
        mix_at(y, blip(notes[4], 0.10), 0.00)
        mix_at(y, blip(notes[2], 0.12), 0.14)
        mix_at(y, blip(notes[0], 0.20), 0.28)
    elif sid == "ring_in":
        seq = [0, 2, 4, 5, 4, 2]
        for r in range(3):
            for i, idx in enumerate(seq):
                mix_at(y, blip(notes[idx], 0.11), 0.04 + r * 1.05 + i * 0.15, 0.8)
    elif sid == "ring_out":
        for r in range(3):
            t0 = 0.08 + r * 0.96
            mix_at(y, blip(notes[2], 0.22), t0, 0.85)
            mix_at(y, blip(notes[0], 0.28), t0 + 0.28, 0.75)
    return fade(y, 0.002, 0.016)


def minimal(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    c5, e5, g5, a5, c6 = midi(72), midi(76), midi(79), midi(81), midi(84)

    def glass(freq: float, dur: float) -> np.ndarray:
        n = n_samples(dur)
        return (
            0.7 * sine(freq, dur) * env_exp(n, 0.01, 0.32)
            + 0.22 * sine(freq * 2.01, dur) * env_exp(n, 0.012, 0.18)
            + 0.08 * sine(freq * 3.02, dur) * env_exp(n, 0.014, 0.10)
        )

    if sid == "wake":
        mix_at(y, marimba(e5, 0.28), 0.00, 0.9)
        mix_at(y, glass(g5, 0.26), 0.10, 0.55)
    elif sid == "touch":
        mix_at(y, marimba(g5, 0.24), 0.00, 0.85)
    elif sid == "volume":
        mix_at(y, marimba(a5, 0.14), 0.00, 0.7)
    elif sid == "mics_off":
        mix_at(y, marimba(g5, 0.22), 0.00)
        mix_at(y, marimba(e5, 0.24), 0.14)
        mix_at(y, glass(c5, 0.28), 0.28, 0.7)
    elif sid == "mics_on":
        mix_at(y, marimba(c5, 0.22), 0.00)
        mix_at(y, marimba(e5, 0.24), 0.14)
        mix_at(y, glass(g5, 0.28), 0.28, 0.7)
    elif sid == "bluetooth_on":
        mix_at(y, marimba(e5, 0.24), 0.00)
        mix_at(y, glass(c6, 0.36), 0.16, 0.7)
    elif sid == "bluetooth_off":
        mix_at(y, glass(g5, 0.24), 0.00)
        mix_at(y, marimba(e5, 0.28), 0.18)
    elif sid == "identify":
        for i, f in enumerate([c5, e5, g5, c6, g5, e5]):
            mix_at(y, marimba(f, 0.36), 0.08 + i * 0.30, 0.8)
            mix_at(y, glass(f * 2 if f < 900 else f, 0.28), 0.10 + i * 0.30, 0.25)
    elif sid == "drop_in":
        mix_at(y, marimba(g5, 0.26), 0.00)
        mix_at(y, glass(c6, 0.34), 0.18, 0.65)
        mix_at(y, marimba(e5, 0.28), 0.40, 0.6)
    elif sid == "call_on":
        mix_at(y, marimba(e5, 0.22), 0.00)
        mix_at(y, glass(g5, 0.28), 0.14, 0.6)
    elif sid == "call_off":
        mix_at(y, glass(g5, 0.24), 0.00)
        mix_at(y, marimba(c5, 0.32), 0.18)
    elif sid == "ring_in":
        for i in range(4):
            t0 = 0.08 + i * 0.78
            mix_at(y, marimba(e5, 0.32), t0, 0.85)
            mix_at(y, glass(g5, 0.36), t0 + 0.20, 0.55)
            mix_at(y, marimba(c6, 0.30), t0 + 0.40, 0.5)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.10 + i * 0.95
            mix_at(y, glass(g5, 0.42), t0, 0.7)
            mix_at(y, marimba(e5, 0.40), t0 + 0.32, 0.75)
    y = one_pole_lp(y, 7000)
    return fade(y, 0.004, 0.024)


def whisper(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = min(DUR[sid] * 1.08, MAX_SECS[sid] - 0.02)
    y = np.zeros(n_samples(d), dtype=np.float64)
    f3, a3, c4, e4, g4 = midi(53), midi(57), midi(60), midi(64), midi(67)

    def soft(freq: float, dur: float) -> np.ndarray:
        n = n_samples(dur)
        return (
            sine(freq, dur) * env_exp(n, 0.03, 0.38)
            + 0.18 * sine(freq * 2.0, dur) * env_exp(n, 0.04, 0.22)
        )

    if sid == "wake":
        mix_at(y, soft(c4, 0.28), 0.00)
        mix_at(y, soft(e4, 0.26), 0.10, 0.8)
    elif sid == "touch":
        mix_at(y, soft(e4, 0.24), 0.00, 0.75)
    elif sid == "volume":
        mix_at(y, soft(g4, 0.14), 0.00, 0.55)
    elif sid == "mics_off":
        mix_at(y, soft(e4, 0.26), 0.00)
        mix_at(y, soft(c4, 0.30), 0.18)
        mix_at(y, soft(a3, 0.28), 0.34, 0.8)
    elif sid == "mics_on":
        mix_at(y, soft(a3, 0.26), 0.00)
        mix_at(y, soft(c4, 0.28), 0.16)
        mix_at(y, soft(e4, 0.28), 0.32)
    elif sid == "bluetooth_on":
        mix_at(y, soft(c4, 0.30), 0.00)
        mix_at(y, soft(g4, 0.34), 0.20)
    elif sid == "bluetooth_off":
        mix_at(y, soft(g4, 0.26), 0.00)
        mix_at(y, soft(c4, 0.32), 0.20)
    elif sid == "identify":
        for i, f in enumerate([c4, e4, g4, e4, c4, a3]):
            mix_at(y, soft(f, 0.48), 0.08 + i * 0.30, 0.75)
    elif sid == "drop_in":
        mix_at(y, soft(e4, 0.30), 0.00)
        mix_at(y, soft(g4, 0.32), 0.22)
        mix_at(y, soft(c4, 0.28), 0.42, 0.7)
    elif sid == "call_on":
        mix_at(y, soft(c4, 0.24), 0.00)
        mix_at(y, soft(e4, 0.28), 0.16)
    elif sid == "call_off":
        mix_at(y, soft(e4, 0.26), 0.00)
        mix_at(y, soft(a3, 0.34), 0.20)
    elif sid == "ring_in":
        for i in range(4):
            t0 = 0.10 + i * 0.76
            mix_at(y, soft(c4, 0.42), t0, 0.8)
            mix_at(y, soft(e4, 0.40), t0 + 0.24, 0.7)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.12 + i * 0.94
            mix_at(y, soft(a3, 0.50), t0, 0.75)
            mix_at(y, soft(c4, 0.46), t0 + 0.34, 0.7)
    y = one_pole_lp(y, 1800)
    y = one_pole_lp(y, 2200)
    return fade(y, 0.012, 0.04)


def chiptune(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    scale = [midi(n) for n in (69, 72, 74, 76, 79, 81)]

    def chip(freq: float, dur: float) -> np.ndarray:
        n = n_samples(dur)
        raw = square_soft(freq, dur, 11) * env_adsr(n, 0.004, 0.03, 0.08, 0.06, 0.55)
        return one_pole_lp(raw, 4200)

    if sid == "wake":
        mix_at(y, chip(scale[0], 0.09), 0.00)
        mix_at(y, chip(scale[2], 0.09), 0.09)
        mix_at(y, chip(scale[4], 0.14), 0.18)
    elif sid == "touch":
        mix_at(y, chip(scale[3], 0.08), 0.00)
        mix_at(y, chip(scale[5], 0.12), 0.08)
    elif sid == "volume":
        mix_at(y, chip(scale[5], 0.08), 0.00, 0.75)
    elif sid == "mics_off":
        for i, idx in enumerate([5, 3, 2, 0]):
            mix_at(y, chip(scale[idx], 0.10), i * 0.11)
    elif sid == "mics_on":
        for i, idx in enumerate([0, 2, 3, 5]):
            mix_at(y, chip(scale[idx], 0.10), i * 0.11)
    elif sid == "bluetooth_on":
        mix_at(y, chip(scale[1], 0.10), 0.00)
        mix_at(y, chip(scale[3], 0.10), 0.12)
        mix_at(y, chip(scale[5], 0.18), 0.24)
    elif sid == "bluetooth_off":
        mix_at(y, chip(scale[5], 0.10), 0.00)
        mix_at(y, chip(scale[2], 0.12), 0.14)
        mix_at(y, chip(scale[0], 0.18), 0.28)
    elif sid == "identify":
        seq = [0, 2, 4, 5, 4, 2, 3, 5, 4, 2]
        for i, idx in enumerate(seq):
            mix_at(y, chip(scale[idx], 0.12), 0.05 + i * 0.18)
    elif sid == "drop_in":
        mix_at(y, chip(scale[4], 0.10), 0.00)
        mix_at(y, chip(scale[4], 0.10), 0.16)
        mix_at(y, chip(scale[5], 0.18), 0.32)
    elif sid == "call_on":
        mix_at(y, chip(scale[0], 0.09), 0.00)
        mix_at(y, chip(scale[3], 0.09), 0.10)
        mix_at(y, chip(scale[5], 0.16), 0.20)
    elif sid == "call_off":
        mix_at(y, chip(scale[5], 0.10), 0.00)
        mix_at(y, chip(scale[3], 0.12), 0.14)
        mix_at(y, chip(scale[0], 0.20), 0.28)
    elif sid == "ring_in":
        seq = [0, 2, 4, 5, 4, 2, 0, 4]
        for r in range(2):
            for i, idx in enumerate(seq):
                mix_at(y, chip(scale[idx], 0.12), 0.04 + r * 1.55 + i * 0.17, 0.8)
    elif sid == "ring_out":
        for r in range(3):
            t0 = 0.08 + r * 0.96
            mix_at(y, chip(scale[2], 0.24), t0)
            mix_at(y, chip(scale[0], 0.28), t0 + 0.30)
    return fade(y, 0.002, 0.014)


def mechanical(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)

    def thock(bright: float = 1.0) -> np.ndarray:
        body = click(0.09, rng, 180, 2400 * bright, 0.018)
        ping = 0.35 * bell(midi(78) * bright, 0.12, 0.05, 0.6)
        n = min(len(body), len(ping))
        out = np.zeros(max(len(body), len(ping)))
        out[: len(body)] += body
        out[:n] += ping[:n]
        return out

    def metal(freq: float, dur: float) -> np.ndarray:
        return bell(freq, dur, 0.22, 1.15)

    if sid == "wake":
        mix_at(y, thock(1.0), 0.00, 0.9)
        mix_at(y, metal(midi(76), 0.26), 0.08, 0.7)
    elif sid == "touch":
        mix_at(y, thock(1.15), 0.00, 1.0)
        mix_at(y, metal(midi(81), 0.16), 0.04, 0.35)
    elif sid == "volume":
        mix_at(y, thock(1.3), 0.00, 0.95)
        mix_at(y, metal(midi(84), 0.12), 0.01, 0.45)
    elif sid == "mics_off":
        mix_at(y, thock(0.9), 0.00)
        mix_at(y, metal(midi(64), 0.32), 0.10, 0.7)
        mix_at(y, click(0.08, rng, 120, 1400, 0.02), 0.28, 0.5)
    elif sid == "mics_on":
        mix_at(y, click(0.07, rng, 200, 2800, 0.016), 0.00, 0.7)
        mix_at(y, thock(1.05), 0.08)
        mix_at(y, metal(midi(76), 0.30), 0.16, 0.7)
    elif sid == "bluetooth_on":
        mix_at(y, thock(1.0), 0.00)
        mix_at(y, metal(midi(72), 0.28), 0.10, 0.7)
        mix_at(y, metal(midi(79), 0.30), 0.28, 0.65)
    elif sid == "bluetooth_off":
        mix_at(y, metal(midi(79), 0.22), 0.00, 0.7)
        mix_at(y, thock(0.85), 0.16)
        mix_at(y, metal(midi(67), 0.28), 0.26, 0.6)
    elif sid == "identify":
        for i in range(6):
            mix_at(y, thock(1.0 + 0.04 * (i % 2)), 0.08 + i * 0.30, 0.7)
            mix_at(y, metal(midi(72 + (i % 3) * 4), 0.34), 0.10 + i * 0.30, 0.65)
    elif sid == "drop_in":
        mix_at(y, thock(1.1), 0.00)
        mix_at(y, metal(midi(81), 0.28), 0.10, 0.7)
        mix_at(y, thock(1.0), 0.32, 0.7)
        mix_at(y, metal(midi(76), 0.26), 0.42, 0.6)
    elif sid == "call_on":
        mix_at(y, thock(1.0), 0.00)
        mix_at(y, metal(midi(74), 0.28), 0.10, 0.7)
    elif sid == "call_off":
        mix_at(y, metal(midi(74), 0.22), 0.00, 0.7)
        mix_at(y, thock(0.8), 0.18)
        mix_at(y, metal(midi(65), 0.30), 0.28, 0.6)
    elif sid == "ring_in":
        for i in range(4):
            t0 = 0.06 + i * 0.78
            mix_at(y, thock(1.05), t0, 0.7)
            mix_at(y, metal(midi(76), 0.36), t0 + 0.06, 0.75)
            mix_at(y, metal(midi(83), 0.32), t0 + 0.28, 0.55)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.08 + i * 0.96
            mix_at(y, metal(midi(71), 0.42), t0, 0.75)
            mix_at(y, thock(0.9), t0 + 0.36, 0.55)
            mix_at(y, metal(midi(67), 0.36), t0 + 0.42, 0.6)
    y = one_pole_lp(y, 7800)
    return fade(y, 0.0015, 0.018)


def analog(sid: str, rng: np.random.Generator) -> np.ndarray:
    d = DUR[sid]
    y = np.zeros(n_samples(d), dtype=np.float64)
    # Fmaj7 / Cmaj colour
    f3, a3, c4, e4, g4, a4, c5 = midi(53), midi(57), midi(60), midi(64), midi(67), midi(69), midi(72)

    def keys(freqs: list[float], dur: float) -> np.ndarray:
        n = n_samples(dur)
        out = np.zeros(n, dtype=np.float64)
        g = 1.0 / len(freqs)
        for f in freqs:
            part = rhodes(f, dur)
            out[: min(n, len(part))] += part[:n] * g
        return out

    if sid == "wake":
        mix_at(y, keys([c4, e4], 0.30), 0.00)
        mix_at(y, keys([g4], 0.24), 0.10, 0.7)
    elif sid == "touch":
        mix_at(y, keys([e4, g4], 0.24), 0.00, 0.9)
    elif sid == "volume":
        mix_at(y, keys([a4], 0.14), 0.00, 0.7)
    elif sid == "mics_off":
        mix_at(y, keys([g4, c5], 0.22), 0.00)
        mix_at(y, keys([e4, g4], 0.24), 0.14)
        mix_at(y, keys([c4, e4], 0.28), 0.28)
    elif sid == "mics_on":
        mix_at(y, keys([c4, e4], 0.22), 0.00)
        mix_at(y, keys([e4, g4], 0.24), 0.14)
        mix_at(y, keys([g4, c5], 0.28), 0.28)
    elif sid == "bluetooth_on":
        mix_at(y, keys([f3, a3, c4], 0.34), 0.00)
        mix_at(y, keys([c4, e4, g4], 0.32), 0.22, 0.85)
    elif sid == "bluetooth_off":
        mix_at(y, keys([c4, e4, g4], 0.26), 0.00)
        mix_at(y, keys([f3, a3, c4], 0.32), 0.22)
    elif sid == "identify":
        prog = [[c4, e4, g4], [f3, a3, c4], [a3, c4, e4], [g4, c5], [c4, e4, g4], [f3, a3, c4, e4]]
        for i, ch in enumerate(prog):
            mix_at(y, keys(ch, 0.42), 0.06 + i * 0.31, 0.8)
    elif sid == "drop_in":
        mix_at(y, keys([e4, g4], 0.26), 0.00)
        mix_at(y, keys([g4, c5], 0.30), 0.20)
        mix_at(y, keys([c4, e4, g4], 0.28), 0.40, 0.75)
    elif sid == "call_on":
        mix_at(y, keys([c4, g4], 0.24), 0.00)
        mix_at(y, keys([e4, c5], 0.28), 0.16)
    elif sid == "call_off":
        mix_at(y, keys([e4, g4], 0.24), 0.00)
        mix_at(y, keys([c4, e4], 0.32), 0.20)
    elif sid == "ring_in":
        prog = [[c4, e4, g4], [a3, c4, e4], [f3, a3, c4], [g4, c5, e4]]
        for i, ch in enumerate(prog):
            mix_at(y, keys(ch, 0.55), 0.06 + i * 0.76, 0.85)
    elif sid == "ring_out":
        for i in range(3):
            t0 = 0.08 + i * 0.96
            mix_at(y, keys([g4, c5], 0.42), t0, 0.8)
            mix_at(y, keys([e4, g4], 0.40), t0 + 0.36, 0.7)
    y = one_pole_lp(y, 4800)
    # gentle tape-like saturation
    y = np.tanh(y * 1.15)
    return fade(y, 0.006, 0.03)


VOICES = {
    "lcars-bridge": lcars,
    "jarvis-hud": jarvis,
    "quantum-leap": quantum,
    "soft-minimalist": minimal,
    "late-night-whisper": whisper,
    "retro-8-bit": chiptune,
    "tactile-mechanical": mechanical,
    "warm-analog": analog,
}

PACKS = [
    {
        "id": "lcars-bridge",
        "name": "LCARS Bridge",
        "description": "Crisp starship-computer two-tone chirps and clean harmonic telemetry. Made for the Computer wake word.",
        "tags": ["sci-fi", "star-trek", "computer", "crisp"],
        "accent": "#f4a024",
        "wakeHint": "Computer",
    },
    {
        "id": "jarvis-hud",
        "name": "Jarvis HUD",
        "description": "Sleek, warm futuristic assistant chimes with soft shimmering harmonics.",
        "tags": ["sci-fi", "assistant", "warm", "hud"],
        "accent": "#e0b15a",
        "wakeHint": None,
    },
    {
        "id": "quantum-leap",
        "name": "Quantum Leap",
        "description": "Retro-futuristic bright synth blips and playful handlink tones. Made for the Ziggy wake word.",
        "tags": ["sci-fi", "retro", "playful", "ziggy"],
        "accent": "#4fd2ff",
        "wakeHint": "Ziggy",
    },
    {
        "id": "soft-minimalist",
        "name": "Soft Minimalist",
        "description": "Gentle wooden marimba and glass harmonics. Calm, short, and unobtrusive.",
        "tags": ["calm", "minimal", "acoustic", "soft"],
        "accent": "#cbb79a",
        "wakeHint": None,
    },
    {
        "id": "late-night-whisper",
        "name": "Late-Night Whisper",
        "description": "Ultra-soft, warm low-passed chimes designed not to startle anyone at night.",
        "tags": ["night", "quiet", "warm", "soft"],
        "accent": "#9b8ad4",
        "wakeHint": None,
    },
    {
        "id": "retro-8-bit",
        "name": "Retro 8-Bit",
        "description": "Clean, charming chiptune bleeps with polite envelopes.",
        "tags": ["retro", "chiptune", "arcade", "playful"],
        "accent": "#7dff78",
        "wakeHint": None,
    },
    {
        "id": "tactile-mechanical",
        "name": "Tactile Mechanical",
        "description": "Crisp, subtle acoustic clicks, thocks, and brushed-metal bell cues.",
        "tags": ["tactile", "mechanical", "click", "acoustic"],
        "accent": "#c5ced6",
        "wakeHint": None,
    },
    {
        "id": "warm-analog",
        "name": "Warm Analog",
        "description": "Lush electric-piano chordal pings and mellow tones.",
        "tags": ["analog", "warm", "keys", "mellow"],
        "accent": "#e07a5f",
        "wakeHint": None,
    },
]


def render_sound(pack_id: str, sid: str, rng: np.random.Generator) -> np.ndarray:
    raw = VOICES[pack_id](sid, rng)
    raw = ensure_min_len(raw, 0.12)
    raw = trim_to(raw, MAX_SECS[sid] - 0.01)
    # Night pack sits a touch quieter while staying inside the target window.
    rms = -14.0 if pack_id == "late-night-whisper" else RMS_TARGET_DB
    cooked = normalize(fade(raw, 0.002, 0.01), rms_db=rms)
    return cooked


def file_size(path: Path) -> int:
    return path.stat().st_size if path.exists() else 0


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {
        "site": "https://echo.gosnay.co.uk",
        "format": {
            "archive": "ustar",
            "extension": ".soundpack",
            "wav": {"encoding": "pcm", "format": 1, "channels": 1, "bits": 16, "rate": RATE},
            "ids": SOUND_IDS,
        },
        "packs": [],
    }
    for pack in PACKS:
        seed = int(hashlib.sha256(pack["id"].encode()).hexdigest()[:8], 16)
        rng = np.random.default_rng(seed)
        pack_dir = OUT / pack["id"]
        pack_dir.mkdir(parents=True, exist_ok=True)
        wavs: dict[str, bytes] = {}
        sounds_meta = []
        total = 0
        for sid in SOUND_IDS:
            samples = render_sound(pack["id"], sid, rng)
            data = wav_bytes(samples)
            wavs[sid] = data
            wav_path = pack_dir / f"{sid}.wav"
            wav_path.write_bytes(data)
            total += len(data)
            sounds_meta.append(
                {
                    "id": sid,
                    "url": f"/packs/{pack['id']}/{sid}.wav",
                    "bytes": len(data),
                    "duration": round(len(samples) / RATE, 3),
                }
            )
        pack_path = OUT / f"{pack['id']}.soundpack"
        write_soundpack(pack_path, pack["name"], wavs)
        manifest["packs"].append(
            {
                **{k: pack[k] for k in ("id", "name", "description", "tags", "accent", "wakeHint")},
                "soundCount": len(SOUND_IDS),
                "bytes": file_size(pack_path),
                "previewBytes": total,
                "download": f"/packs/{pack['id']}.soundpack",
                "sounds": sounds_meta,
            }
        )
        print(f"wrote {pack['name']}: {file_size(pack_path)} bytes")
    (ROOT / "public" / "packs.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"manifest: {len(PACKS)} packs")


if __name__ == "__main__":
    main()
