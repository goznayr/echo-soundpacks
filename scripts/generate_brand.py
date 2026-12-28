#!/usr/bin/env python3
"""Rasterise favicons, Apple touch icon, and the Open Graph image."""
from __future__ import annotations

import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FONT_REG = "/usr/share/fonts/truetype/macos/Inter-Regular.ttf"
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
FONT_SEMI = "/usr/share/fonts/truetype/macos/Inter-SemiBold.ttf"


def raster_svg(svg: Path, png: Path, size: int) -> None:
    subprocess.check_call(
        ["rsvg-convert", "-w", str(size), "-h", str(size), "-o", str(png), str(svg)]
    )


def make_og() -> None:
    w, h = 1200, 630
    img = Image.new("RGB", (w, h), "#0b0e11")
    draw = ImageDraw.Draw(img, "RGBA")
    # subtle grid
    for x in range(0, w, 40):
        draw.line([(x, 0), (x, h)], fill=(63, 214, 239, 12))
    for y in range(0, h, 40):
        draw.line([(0, y), (w, y)], fill=(63, 214, 239, 12))
    # glow
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((620, 40, 1180, 600), fill=(63, 214, 239, 38))
    glow = glow.filter(ImageFilter.GaussianBlur(48))
    img = Image.alpha_composite(img.convert("RGBA"), glow)
    draw = ImageDraw.Draw(img, "RGBA")

    # Echo-like ring
    cx, cy, r = 930, 315, 168
    draw.ellipse((cx - r - 18, cy - r - 18, cx + r + 18, cy + r + 18), outline=(63, 214, 239, 50), width=10)
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(63, 214, 239, 230), width=14)
    draw.ellipse((cx - 78, cy - 78, cx + 78, cy + 78), fill=(18, 24, 30, 255), outline=(90, 110, 122, 180), width=2)
    # waveform
    import math

    pts = []
    for i in range(90):
        t = i / 89
        x = cx - 58 + t * 116
        y = cy + math.sin(t * math.pi * 4) * 22 * (0.35 + 0.65 * math.sin(t * math.pi))
        pts.append((x, y))
    draw.line(pts, fill=(63, 214, 239, 255), width=4)

    title = ImageFont.truetype(FONT_BOLD, 72)
    sub = ImageFont.truetype(FONT_MED, 28)
    small = ImageFont.truetype(FONT_REG, 22)
    draw.text((72, 168), "Echo Sound Packs", font=title, fill=(236, 242, 246, 255))
    draw.text((72, 262), "Sound packs and light rings for echo-dot-assist", font=sub, fill=(154, 176, 188, 255))
    draw.text((72, 430), "echo.gosnay.co.uk", font=small, fill=(63, 214, 239, 255))
    img.convert("RGB").save(PUBLIC / "og-image.png", "PNG", optimize=True)


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    svg = PUBLIC / "favicon.svg"
    raster_svg(svg, PUBLIC / "apple-touch-icon.png", 180)
    raster_svg(svg, PUBLIC / "icon-192.png", 192)
    raster_svg(svg, PUBLIC / "icon-512.png", 512)
    raster_svg(svg, PUBLIC / "favicon-32.png", 32)
    ico_src = Image.open(PUBLIC / "favicon-32.png").convert("RGBA")
    ico16 = ico_src.resize((16, 16), Image.Resampling.LANCZOS)
    ico_src.save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32)])
    ico16.save(PUBLIC / "favicon-16.png")
    make_og()
    print("brand assets written")


if __name__ == "__main__":
    main()
