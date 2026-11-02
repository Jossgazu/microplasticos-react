import { useEffect, useRef } from "react";

type Fragment = {
  x: number;
  y: number;
  size: number;
  sides: number;
  angle: number;
  spin: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  fiber: boolean;
};

const PALETTE = ["#0c5f54", "#0a3f39", "#c08a3e", "#c96a4e", "#46514d"];

/**
 * Ambient field of drifting microplastic fragments (canvas 2D).
 * Decorative only — aria-hidden, pointer-events none, static frame when
 * prefers-reduced-motion is set.
 */
export default function ParticleField({ density = 46 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let w = 0;
    let h = 0;
    let fragments: Fragment[] = [];

    const rand = (min: number, max: number) => min + Math.random() * (max - min);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const seed = () => {
      fragments = Array.from({ length: density }, () => {
        const fiber = Math.random() < 0.3;
        return {
          x: rand(0, w),
          y: rand(0, h),
          size: fiber ? rand(14, 34) : rand(2.5, 8),
          sides: Math.floor(rand(3, 7)),
          angle: rand(0, Math.PI * 2),
          spin: rand(-0.0022, 0.0022),
          vx: rand(-0.12, 0.12),
          vy: rand(-0.07, 0.07),
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          alpha: rand(0.25, 0.7),
          fiber,
        };
      });
    };

    const drawFragment = (f: Fragment) => {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.globalAlpha = f.alpha;
      ctx.strokeStyle = f.color;
      ctx.fillStyle = f.color;
      ctx.lineWidth = 1.1;
      if (f.fiber) {
        // elongated fiber: slightly curved segment
        ctx.beginPath();
        ctx.moveTo(-f.size / 2, 0);
        ctx.quadraticCurveTo(0, f.size * 0.18, f.size / 2, 0);
        ctx.stroke();
      } else {
        // irregular polygon shard
        ctx.beginPath();
        for (let i = 0; i < f.sides; i++) {
          const a = (i / f.sides) * Math.PI * 2;
          const r = f.size * (0.62 + ((i * 37) % 10) / 26);
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.globalAlpha = f.alpha * 0.16;
        ctx.fill();
        ctx.globalAlpha = f.alpha * 0.8;
        ctx.stroke();
      }
      ctx.restore();
    };

    const step = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of fragments) {
        f.x += f.vx;
        f.y += f.vy;
        f.angle += f.spin;
        if (f.x < -40) f.x = w + 40;
        if (f.x > w + 40) f.x = -40;
        if (f.y < -40) f.y = h + 40;
        if (f.y > h + 40) f.y = -40;
        drawFragment(f);
      }
      raf = requestAnimationFrame(step);
    };

    resize();
    seed();
    if (reduced) {
      ctx.clearRect(0, 0, w, h);
      fragments.forEach(drawFragment);
    } else {
      step();
    }

    const onResize = () => {
      resize();
      seed();
      if (reduced) {
        ctx.clearRect(0, 0, w, h);
        fragments.forEach(drawFragment);
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [density]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
