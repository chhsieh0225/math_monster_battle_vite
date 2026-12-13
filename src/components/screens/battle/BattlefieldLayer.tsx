import { memo, useEffect, useRef } from 'react';
import type { BattlefieldId, BattlefieldState } from '../../../data/battlefields.ts';
import './BattlefieldLayer.css';

type Props = { field: BattlefieldState; paused: boolean; lowPerf: boolean };
const TAU = Math.PI * 2;

// Distant, incomplete motifs leave the two actor lanes clear; never full-screen flashes.
function fieldMotif(id: BattlefieldId): Path2D {
  const path = new Path2D();
  const curve = (fn: (t: number) => [number, number], steps = 70) => {
    for (let i = 0; i <= steps; i++) {
      const [x, y] = fn(i / steps);
      if (i === 0) path.moveTo(x, y); else path.lineTo(x, y);
    }
  };
  switch (id) {
    case 'boss':
      path.arc(490, 125, 90, .13, TAU - .32);
      path.moveTo(583, 125); path.arc(490, 125, 103, .22, Math.PI * 1.7);
      for (let i = 0; i < 9; i++) {
        const a = i * TAU / 9;
        path.moveTo(490 + Math.cos(a) * 110, 125 + Math.sin(a) * 110);
        path.lineTo(490 + Math.cos(a) * 121, 125 + Math.sin(a) * 121);
      }
      break;
    case 'boss_hydra':
      for (let i = 0; i < 3; i++) curve(t => [t * 1100 - 50, 455 + i * 28 + Math.sin(t * TAU * 1.4 + i) * 13]);
      break;
    case 'boss_crazy_dragon':
      for (let i = 0; i < 4; i++) curve(t => [t * 1150 - 75, 85 + i * 29 + Math.sin(t * 5 + i) * 15 + t * 90]);
      path.moveTo(670, 35); path.lineTo(645, 91); path.lineTo(668, 86); path.lineTo(629, 146);
      break;
    case 'boss_sword_god':
      for (let i = 0; i < 7; i++) {
        const x = 120 + i * 124; const y = 38 + i % 3 * 25;
        path.moveTo(x, y); path.lineTo(x - 30, y + 94);
        path.moveTo(x - 12, y + 16); path.lineTo(x + 6, y + 22);
      }
      curve(t => [t * 1100 - 50, 195 + Math.sin(t * 6) * 15]);
      break;
    case 'limit_knight':
      for (let i = 0; i < 4; i++) curve(t => [260 + t * 480, 85 + i * 24 + 70 * Math.exp(-t * 4)]);
      path.moveTo(235, 80); path.bezierCurveTo(200, 40, 230, 260, 190, 220);
      path.moveTo(780, 90); path.bezierCurveTo(745, 50, 775, 270, 735, 230);
      break;
    case 'topology_knight':
      for (let i = 0; i < 2; i++) curve(t => {
        const a = t * TAU;
        return [500 + Math.cos(a) * (182 + i * 35), 142 + Math.sin(a * 2) * (48 + i * 8)];
      });
      break;
    case 'algebra_knight':
      for (let i = 0; i < 4; i++) {
        path.moveTo(320 + i * 112, 62); path.lineTo(280 + i * 112, 220);
        path.moveTo(320 - i * 13, 62 + i * 52); path.lineTo(656 - i * 13, 62 + i * 52);
      }
      path.moveTo(288, 56); path.lineTo(267, 56); path.lineTo(224, 230); path.lineTo(245, 230);
      path.moveTo(680, 56); path.lineTo(701, 56); path.lineTo(658, 230); path.lineTo(637, 230);
      break;
    case 'divergence_demon':
      for (let i = 0; i < 7; i++) curve(t => [500 + (i - 3) * (15 + t * t * 140), 240 - t * 215]);
      break;
    case 'manifold_demon':
      for (let i = 0; i < 3; i++) curve(t => {
        const a = t * TAU;
        return [500 + Math.cos(a) * (185 + Math.cos(a * 3) * 25 + i * 9), 142 + Math.sin(a * 2) * (47 + i * 8)];
      });
      break;
    case 'nullity_demon':
      for (let i = 0; i < 3; i++) {
        const x = 435 - i * 23, y = 75 + i * 18;
        path.rect(x, y, 160, 112);
      }
      for (const [x, y] of [[435, 75], [595, 75], [435, 187], [595, 187]]) {
        path.moveTo(x, y); path.lineTo(x - 46, y + 36);
      }
      break;
  }
  return path;
}

/** One bounded ambient canvas, independent of combat. No React updates per frame. */
export const BattlefieldLayer = memo(function BattlefieldLayer({ field, paused, lowPerf }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const { id, active, phase, color, accent } = field;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return;
    const motif = fieldMotif(id);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const glow = document.createElement('canvas');
    glow.width = glow.height = 96;
    const glowCtx = glow.getContext('2d');
    if (!glowCtx) return;
    const radial = glowCtx.createRadialGradient(48, 48, 0, 48, 48, 48);
    radial.addColorStop(0, `${color}aa`);
    radial.addColorStop(.3, `${color}44`);
    radial.addColorStop(1, `${color}00`);
    glowCtx.fillStyle = radial;
    glowCtx.fillRect(0, 0, 96, 96);
    let width = 0, height = 0, frame = 0, last = 0, previous = 0, visible = true;
    const strength = active ? 1 : .5;
    const draw = () => {
      if (!width || !height) return;
      const t = clock.current / 1000;
      ctx.setTransform(canvas.width / 1000, 0, 0, canvas.height / 600, 0, 0);
      ctx.clearRect(0, 0, 1000, 600);
      const sinking = id === 'nullity_demon';
      const windy = id === 'boss_crazy_dragon';
      // Soft pigment wash is baked once, not a per-frame blur/filter pass.
      for (let i = 0; i < 7; i++) {
        const x = i * 175 - 50 + Math.sin(t * .13 + i * 2) * 28;
        const y = 450 + Math.sin(i * 2 + t * .16) * 24;
        ctx.globalAlpha = (.18 + .11 * strength) * (1 + (phase - 1) * .08);
        ctx.drawImage(glow, x - 170, y - 55, 340, 110);
      }
      ctx.save();
      ctx.translate(Math.sin(t * .14) * 5, Math.sin(t * .23) * 4);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (id.endsWith('_knight') || id === 'boss_sword_god') {
        // A quiet pigment edge keeps light legible against the sunlit painted arenas.
        ctx.strokeStyle = '#405569'; ctx.globalAlpha = .16 * strength; ctx.lineWidth = 4; ctx.stroke(motif);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = .085 * strength; ctx.lineWidth = 9; ctx.stroke(motif);
      ctx.globalAlpha = .26 * strength; ctx.lineWidth = 2.2; ctx.stroke(motif);
      ctx.strokeStyle = accent; ctx.globalAlpha = .38 * strength; ctx.lineWidth = .7; ctx.stroke(motif);
      ctx.restore();
      const count = width < 500 ? 18 : 26;
      for (let i = 0; i < count; i++) {
        const seed = ((i * 73.31 + 19.7) % 101) / 101;
        const cycle = (t * (.018 + seed * .016) + seed) % 1;
        const x = (i * 131.7 + Math.sin(t * .3 + i) * 17 + (windy ? t * 24 : 0)) % 1100 - 50;
        const y = sinking ? 25 + cycle * 520 : 555 - cycle * 520;
        const fade = Math.sin(cycle * Math.PI);
        // Clear the middle depth of the stage, even behind translucent sprite edges.
        const laneFade = y > 240 && y < 430 ? .28 : 1;
        const radius = 1.2 + seed * 1.8;
        ctx.globalAlpha = fade * laneFade * strength * .8;
        ctx.drawImage(glow, x - radius * 6, y - radius * 6, radius * 12, radius * 12);
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.ellipse(x, y, radius * .65, radius, windy ? .8 : 0, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    const running = () => !paused && !lowPerf && !motion.matches && !document.hidden && visible;
    const tick = (now: number) => {
      frame = 0;
      if (!running()) return;
      if (now - last >= 1000 / 24) {
        if (previous) clock.current += Math.min(100, now - previous);
        previous = now; last = now; draw();
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame); frame = 0; previous = 0; last = 0;
      if (!document.hidden && visible) draw();
      if (running()) frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width; height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      sync();
    };
    const resizeObserver = new ResizeObserver(resize);
    const visibilityObserver = new IntersectionObserver(entries => {
      visible = entries[0]?.isIntersecting ?? true; sync();
    });
    resizeObserver.observe(canvas); visibilityObserver.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect(); visibilityObserver.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      glow.width = glow.height = 1;
    };
  }, [id, active, phase, color, accent, paused, lowPerf]);
  return <canvas ref={ref} className="battlefield-canvas" data-field={id} data-resonance={active} aria-hidden="true" />;
});
