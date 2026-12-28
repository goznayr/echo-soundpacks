import { useEffect, useRef } from "react";
import { black, previewFrameAt, type RingDesign, type Rgb } from "../lib/ringpack";

type View = "ring" | "band";

const RING_R = 0.8;
const RING_W = 0.12;
const RING_SIGMA = 0.3;
const RING_OFF: Rgb = [38, 44, 51];
const BAND_SHIFT = 5;

function ledAngle(i: number, n: number) {
  return -Math.PI / 2 + (i * 2 * Math.PI) / n;
}

function lit(c: Rgb) {
  return c[0] + c[1] + c[2] > 0;
}

function lightAt(px: Rgb[], u: number): Rgb {
  const n = px.length;
  const out: Rgb = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const c = px[i];
    if (!lit(c)) continue;
    let d = Math.abs(u - i) % n;
    if (d > n / 2) d = n - d;
    if (d > 1.5) continue;
    const w = Math.exp(-(d * d) / (2 * RING_SIGMA * RING_SIGMA));
    out[0] += c[0] * w;
    out[1] += c[1] * w;
    out[2] += c[2] * w;
  }
  return out;
}

function bandLed(p: number, n: number) {
  return (p + BAND_SHIFT) % n;
}

function drawPuck(ctx: CanvasRenderingContext2D, size: number, px: Rgb[], talker: boolean) {
  const c = size / 2;
  const r = c * RING_R;
  const w = c * RING_W;
  ctx.clearRect(0, 0, size, size);

  const body = ctx.createRadialGradient(c, c * 0.92, c * 0.1, c, c, c);
  body.addColorStop(0, "#2c3238");
  body.addColorStop(0.75, "#1d2227");
  body.addColorStop(1, "#14181b");
  ctx.beginPath();
  ctx.arc(c, c, c * 0.985, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.02);
  ctx.strokeStyle = "rgba(255,255,255,.07)";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.lineWidth = w * 1.5;
  ctx.strokeStyle = "#101316";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.lineWidth = w;
  ctx.strokeStyle = `rgb(${RING_OFF.join(",")})`;
  ctx.stroke();

  const n = px.length || 12;
  const slices = Math.max(72, Math.min(240, Math.round(size * 1.2)));
  const cols = Array.from({ length: slices }, (_, k) => lightAt(px, (k * n) / slices));
  const any = cols.some((col) => col[0] + col[1] + col[2] >= 3);
  if (any) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = w;
    ctx.lineCap = "butt";
    if (typeof ctx.createConicGradient === "function") {
      const grad = ctx.createConicGradient(-Math.PI / 2, c, c);
      cols.forEach((col, k) => {
        grad.addColorStop(k / slices, `rgb(${Math.min(255, Math.round(col[0]))},${Math.min(255, Math.round(col[1]))},${Math.min(255, Math.round(col[2]))})`);
      });
      const first = cols[0];
      grad.addColorStop(1, `rgb(${Math.min(255, Math.round(first[0]))},${Math.min(255, Math.round(first[1]))},${Math.min(255, Math.round(first[2]))})`);
      ctx.beginPath();
      ctx.arc(c, c, r, 0, Math.PI * 2);
      ctx.strokeStyle = grad;
      ctx.stroke();
    } else {
      cols.forEach((col, k) => {
        if (col[0] + col[1] + col[2] < 3) return;
        const a0 = -Math.PI / 2 + ((k - 0.5) * 2 * Math.PI) / slices;
        ctx.beginPath();
        ctx.arc(c, c, r, a0, a0 + (2 * Math.PI) / slices + 0.01);
        ctx.strokeStyle = `rgb(${Math.round(col[0])},${Math.round(col[1])},${Math.round(col[2])})`;
        ctx.stroke();
      });
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const colour = px[i];
      if (!lit(colour)) continue;
      const a = ledAngle(i, n);
      const x = c + Math.cos(a) * r;
      const y = c + Math.sin(a) * r;
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, w * 1.8);
      bloom.addColorStop(0, `rgba(${colour[0]},${colour[1]},${colour[2]},0.85)`);
      bloom.addColorStop(0.45, `rgba(${colour[0]},${colour[1]},${colour[2]},0.28)`);
      bloom.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(x, y, w * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(c, c, c * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = "#0e1419";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,.06)";
  ctx.stroke();

  if (talker) {
    const a = ledAngle(10.5, n);
    ctx.save();
    ctx.translate(c + Math.cos(a) * c * 0.96, c + Math.sin(a) * c * 0.96);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, c * 0.05);
    ctx.lineTo(-c * 0.06, -c * 0.055);
    ctx.lineTo(c * 0.06, -c * 0.055);
    ctx.closePath();
    ctx.fillStyle = "#f2c94c";
    ctx.fill();
    ctx.restore();
  }
}

function drawBand(ctx: CanvasRenderingContext2D, size: number, px: Rgb[]) {
  ctx.clearRect(0, 0, size, size);
  const x0 = size * 0.04;
  const x1 = size * 0.96;
  const top = size * 0.22;
  const y0 = size * 0.58;
  const y1 = size * 0.72;
  const rr = size * 0.04;

  ctx.fillStyle = "#101316";
  roundRect(ctx, x0 - size * 0.02, top - size * 0.02, x1 - x0 + size * 0.04, y1 - top + size * 0.08, rr);
  ctx.fill();
  const g = ctx.createLinearGradient(0, top, 0, y1);
  g.addColorStop(0, "#22282e");
  g.addColorStop(1, "#171b1f");
  ctx.fillStyle = g;
  roundRect(ctx, x0, top, x1 - x0, y1 - top, rr);
  ctx.fill();

  ctx.save();
  roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 2);
  ctx.clip();
  ctx.fillStyle = "#07090a";
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  const n = px.length || 12;
  const width = x1 - x0;
  for (let x = 0; x < width; x++) {
    const f = ((x + 0.5) * n) / width - 0.5;
    const i = Math.floor(f);
    const u = f - i;
    const a = px[bandLed(Math.max(0, i), n)] ?? [0, 0, 0];
    const b = px[bandLed(Math.min(n - 1, i + 1), n)] ?? [0, 0, 0];
    const k = u * u * (3 - 2 * u);
    const r = Math.round(a[0] + (b[0] - a[0]) * k);
    const gg = Math.round(a[1] + (b[1] - a[1]) * k);
    const bb = Math.round(a[2] + (b[2] - a[2]) * k);
    ctx.fillStyle = `rgb(${r},${gg},${bb})`;
    ctx.fillRect(x0 + x, y0, 1, y1 - y0);
  }
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.filter = `blur(${Math.max(2, size * 0.02)}px)`;
  ctx.globalAlpha = 0.55;
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

type Props = {
  design: RingDesign | null;
  view?: View;
  size?: number;
  talker?: boolean;
  label?: string;
};

export function RingPreview({ design, view = "ring", size = 168, talker = false, label }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = true;
    const t0 = performance.now();
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((e) => e.isIntersecting);
      },
      { rootMargin: "80px" },
    );
    io.observe(canvas);

    const paint = (now: number) => {
      raf = requestAnimationFrame(paint);
      if (!visible) return;
      const px = !design
        ? black()
        : reduced
          ? design.frames[0]?.px ?? black(design.leds)
          : previewFrameAt(design, now - t0);
      if (view === "band") drawBand(ctx, size, px);
      else drawPuck(ctx, size, px, talker);
    };
    raf = requestAnimationFrame(paint);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [design, view, size, talker]);

  return (
    <canvas
      ref={ref}
      className="ring-canvas"
      role="img"
      aria-label={label ?? (view === "band" ? "Echo Show light band preview" : "Echo Dot light ring preview")}
    />
  );
}
