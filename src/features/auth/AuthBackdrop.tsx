import { useEffect, useRef } from 'react';

// Animated anime-fight backdrop for the login/register screens, drawn on a
// canvas so it stays light on mid-range phones (no video file to download).
// Two fighters clash under a full moon: speed lines, energy auras, sparks and
// shockwaves. Falls back to the CSS gradient behind it if canvas is blocked,
// and stays still for people who prefer reduced motion.
export default function AuthBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Deterministic stars / rooftops so the scene does not jump between frames.
    const stars = Array.from({ length: 90 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 89.3) % 60) / 100,
      r: 0.6 + ((i * 7) % 10) / 8,
      p: i * 0.7,
    }));
    const towers = Array.from({ length: 14 }, (_, i) => ({
      x: i / 14,
      w: 0.045 + ((i * 31) % 10) / 400,
      h: 0.12 + ((i * 47) % 20) / 100,
    }));

    type Spark = { x: number; y: number; vx: number; vy: number; life: number; gold: boolean };
    let sparks: Spark[] = [];

    const fighter = (
      x: number,
      y: number,
      s: number,
      flip: number,
      t: number,
      color: string,
      glow: string,
    ) => {
      const bob = Math.sin(t * 3 + x) * 6 * s;
      const punch = Math.max(0, Math.sin(t * 2.2 + (flip > 0 ? 0 : Math.PI))) ** 3;
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.scale(flip * s, s);
      // aura
      const aura = ctx.createRadialGradient(0, -40, 4, 0, -40, 95);
      aura.addColorStop(0, glow);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, -40, 62 + Math.sin(t * 6) * 6, 98, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineCap = 'round';
      // spiky hair + head
      ctx.beginPath();
      ctx.arc(6, -92, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = -2.4 + i * 0.55;
        ctx.moveTo(6 + Math.cos(a) * 10, -96 + Math.sin(a) * 10);
        ctx.lineTo(6 + Math.cos(a) * 30, -108 + Math.sin(a) * 26);
        ctx.lineTo(6 + Math.cos(a + 0.3) * 11, -94 + Math.sin(a + 0.3) * 11);
      }
      ctx.fill();
      // torso leaning into the punch
      ctx.lineWidth = 17;
      ctx.beginPath();
      ctx.moveTo(0, -78);
      ctx.lineTo(10 + punch * 10, -34);
      ctx.stroke();
      // punching arm + fist glow
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(4, -70);
      ctx.lineTo(34 + punch * 42, -66 - punch * 6);
      ctx.stroke();
      const fist = ctx.createRadialGradient(
        40 + punch * 42,
        -66 - punch * 6,
        1,
        40 + punch * 42,
        -66 - punch * 6,
        26,
      );
      fist.addColorStop(0, 'rgba(255,240,190,0.95)');
      fist.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = fist;
      ctx.beginPath();
      ctx.arc(40 + punch * 42, -66 - punch * 6, 26, 0, Math.PI * 2);
      ctx.fill();
      // guard arm and legs in a fighting stance
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(2, -68);
      ctx.lineTo(24, -48);
      ctx.lineTo(14, -34);
      ctx.stroke();
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(8, -34);
      ctx.lineTo(30, -6);
      ctx.lineTo(38, 26);
      ctx.moveTo(8, -34);
      ctx.lineTo(-20, -10);
      ctx.lineTo(-34, 24);
      ctx.stroke();
      // scarf / coat tail flowing behind
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-2, -76);
      ctx.quadraticCurveTo(-38, -70 + Math.sin(t * 5) * 8, -58, -46 + Math.cos(t * 4) * 10);
      ctx.stroke();
      ctx.restore();
      return punch;
    };

    const draw = (now: number) => {
      const t = now / 1000;
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#160733');
      sky.addColorStop(0.55, '#2e1252');
      sky.addColorStop(1, '#12061f');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + s.p));
        ctx.fillStyle = '#f3ecfb';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // moon with a gold halo
      const mx = w * 0.5;
      const my = h * 0.24;
      const mr = Math.min(w, h) * 0.13;
      const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.6);
      halo.addColorStop(0, 'rgba(229,189,87,0.5)');
      halo.addColorStop(1, 'rgba(229,189,87,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(mx - mr * 2.6, my - mr * 2.6, mr * 5.2, mr * 5.2);
      ctx.fillStyle = '#f7e7bd';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,150,80,0.35)';
      ctx.beginPath();
      ctx.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.16, 0, Math.PI * 2);
      ctx.arc(mx + mr * 0.35, my + mr * 0.3, mr * 0.12, 0, Math.PI * 2);
      ctx.fill();

      // rooftops
      ctx.fillStyle = '#0d0420';
      for (const b of towers) ctx.fillRect(b.x * w, h - b.h * h, b.w * w, b.h * h);
      ctx.fillStyle = 'rgba(229,189,87,0.75)';
      for (let i = 0; i < 46; i++) {
        if (Math.sin(i * 12.9) > -0.2)
          ctx.fillRect((((i * 61) % 97) / 100) * w, h * (0.78 + ((i * 29) % 18) / 100), 3, 4);
      }
      ctx.fillStyle = '#0a0318';
      ctx.fillRect(0, h * 0.94, w, h * 0.06);

      // speed lines rushing past
      ctx.strokeStyle = 'rgba(215,190,255,0.35)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 26; i++) {
        const y = (((i * 83) % 90) / 100) * h;
        const speed = 260 + (i % 5) * 90;
        const x = w - ((t * speed + i * 173) % (w + 240)) + 120;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 46 + (i % 4) * 22, y);
        ctx.stroke();
      }

      const groundY = h * 0.93;
      const scale = Math.min(w, 900) / 620;
      const dash = Math.sin(t * 2.2) * w * 0.035;
      const p1 = fighter(w * 0.3 + dash, groundY, scale, 1, t, '#1b0b36', 'rgba(140,80,255,0.4)');
      const p2 = fighter(w * 0.7 - dash, groundY, scale, -1, t, '#241003', 'rgba(255,170,40,0.38)');

      // clash flash + sparks when both punches land
      const clash = Math.min(p1, p2);
      if (clash > 0.55 && sparks.length < 90) {
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * Math.PI * 2;
          const v = 60 + Math.random() * 220;
          sparks.push({
            x: w / 2,
            y: groundY - 72 * scale,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 40,
            life: 1,
            gold: Math.random() > 0.4,
          });
        }
      }
      if (clash > 0.3) {
        const flash = ctx.createRadialGradient(
          w / 2,
          groundY - 72 * scale,
          2,
          w / 2,
          groundY - 72 * scale,
          130 * scale,
        );
        flash.addColorStop(0, `rgba(255,244,200,${0.75 * clash})`);
        flash.addColorStop(1, 'rgba(255,190,60,0)');
        ctx.fillStyle = flash;
        ctx.beginPath();
        ctx.arc(w / 2, groundY - 72 * scale, 130 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(229,189,87,${0.55 * clash})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(
          w / 2,
          groundY - 60 * scale,
          (60 + clash * 150) * scale,
          (18 + clash * 42) * scale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      sparks = sparks.filter((s) => s.life > 0);
      for (const s of sparks) {
        s.x += s.vx / 60;
        s.y += s.vy / 60;
        s.vy += 5;
        s.life -= 0.025;
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.gold ? '#e5bd57' : '#c9a6ff';
        ctx.fillRect(s.x, s.y, 3, 3);
      }
      ctx.globalAlpha = 1;

      // soft vignette so the form card stays readable
      const shade = ctx.createLinearGradient(0, 0, 0, h);
      shade.addColorStop(0, 'rgba(10,3,24,0.25)');
      shade.addColorStop(0.6, 'rgba(10,3,24,0.45)');
      shade.addColorStop(1, 'rgba(10,3,24,0.78)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    };

    if (reduced) {
      draw(1200);
    } else {
      const loop = (now: number) => {
        if (!document.hidden) draw(now);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="auth-backdrop" aria-hidden="true" />;
}
