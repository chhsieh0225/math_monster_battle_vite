import type { SkillChoreography, SkillRadiance } from './skillChoreography.ts';
import { getChoreographyCadence } from './skillChoreography.ts';
import type { PlacePigment } from './signatureSkillMotion.ts';
import { clamp01, getPaintedFrame, getSkillBeat, tidalSeed } from './skillEffectModel.ts';
import type { BattleEffectClock, TidalLayout } from './skillEffectModel.ts';
import { line } from './signatureSkillArt.ts';

const COLORS = {
  cinder: { glow: '#ff8b34', core: '#fff4c9' },
  fold: { glow: '#39dabb', core: '#e1fff2' },
  null: { glow: '#54beff', core: '#ecfaff' },
  integral: { glow: '#efc56a', core: '#fff9df' },
  orbit: { glow: '#7cdbdf', core: '#f3ffed' },
  axiom: { glow: '#96cfff', core: '#fff5d2' },
};

export function isHolyRadiance(radiance?: SkillRadiance): boolean {
  return radiance === 'integral' || radiance === 'orbit' || radiance === 'axiom';
}

/** Fine illuminated brushwork with a colored rim remains legible on sunlit marble. */
export function paintHolyForm(ctx: CanvasRenderingContext2D, plan: SkillChoreography, frame: number): boolean {
  if (plan.radiance !== 'integral' && plan.radiance !== 'axiom') return false;
  const { glow, core } = COLORS[plan.radiance];
  const gold = plan.radiance === 'integral';
  const stroke = (path: string, width = 1.5, alpha = 1) => {
    ctx.save(); ctx.shadowColor = glow; ctx.shadowBlur = 18;
    line(ctx, path, glow, width * 4, alpha * .48); ctx.restore();
    line(ctx, path, gold ? '#a98446' : '#497d9f', width * 3, alpha * .5);
    line(ctx, path, glow, width * 2, alpha * .85);
    line(ctx, path, core, width, alpha);
  };
  const veil = (path: string) => {
    const wash = ctx.createLinearGradient(-55, 70, 30, -75);
    wash.addColorStop(0, `${glow}05`); wash.addColorStop(.32, `${glow}3a`);
    wash.addColorStop(.6, `${core}bc`); wash.addColorStop(.79, `${glow}52`); wash.addColorStop(1, `${glow}08`);
    ctx.fillStyle = wash; ctx.fill(new Path2D(path));
  };
  if (plan.action === 'cut') {
    const tip = [[-10,-70],[36,-86],[87,-27],[90,48]][frame];
    veil(`M-95 77C-88-20-26-109 ${tip[0]} ${tip[1]}Q-40-52-95 77Z`);
    stroke(`M-92 71C-59-33-14-88 ${tip[0]} ${tip[1]}`, 2.6);
    stroke('M-65 34Q-35-33 26-58M-48 13-27 13M-34-13-16-13M-18-34-2-34', .9, .65);
    stroke('M43-64Q24-72 23-38T4-4', 1.5, .8);
  } else if (plan.action === 'rain') {
    veil('M0-103 13-79 8 35 30 43 24 51 6 45 6 78 0 90-6 78-6 45-24 51-30 43-8 35-13-79Z');
    stroke('M0-100-10-78-6 35M0-100 10-78 6 35M-27 43 0 39 27 43M0 48V81', 1.7);
    stroke('M0-92V33', 3);
    stroke('M-22 40-35 26-31 39-16 48M22 40 35 26 31 39 16 48M-4 63H4M-4 73H4', 1);
    stroke('M0 33 6 40 0 47-6 40Z', 1.5);
    const y = -72 + frame * 27;
    stroke(`M-19 ${y}H19M0 ${y - 10}V${y + 10}`, 1.5, .8);
  } else if (plan.action === 'halo') {
    stroke('M-12-83C-62-79-91-38-80 12C-68 65-21 90 23 77C67 66 91 18 76-26C65-62 33-82 5-83', 2.2);
    stroke('M-4-68C-51-67-77-28-63 19M-48 49C-5 82 53 53 64 12M65-9Q58-47 26-59', .9, .8);
    for (let i = 0; i < 12; i++) {
      ctx.save(); ctx.rotate(i * Math.PI / 6);
      stroke(`M0-83V-${i % 3 ? 90 : 96}`, i % 3 ? .8 : 1.5, .85); ctx.restore();
    }
    ctx.save(); ctx.rotate((frame - 1.5) * .04);
    stroke('M-13-62Q-27-70-28-49T-40-29M53 12Q69 8 59 25T52 46', 1.4); ctx.restore();
  } else if (plan.action === 'vector') {
    veil('M-98-7 34-8 18-27 99 0 18 27 34 8-98 7Z');
    stroke('M-94 0H93M24-23 91 0 24 23', 2.3);
    stroke('M-76-20H9M-76 20H9M-57-27V27M-31-23V23M-8-17V17', .8, .7);
    stroke(`M${-62 + frame * 24}-8v16`, 1.5, .85);
  } else if (plan.action === 'matrix') {
    // Open lattice panels, not solid shields laid over the target.
    stroke('M-52-79 46-73 53 75-47 81Z', 2.1);
    stroke('M-43-61-34-62V-43M29-60 38-59 39-42M-37 45-36 64-27 63M31 62 43 61 42 43', 1.8);
    for (let i = -1; i <= 1; i++) {
      stroke(`M${i * 23}-51v106M-33 ${i * 27}H36`, .8, .62);
    }
    const x = [-23,0,23,0][frame], y = [-27,0,27,0][frame];
    stroke(`M${x - 6} ${y - 9}h12v18h-12Z`, 1.4);
    stroke('M-19-58h14M12 60H26', 1, .8);
  } else if (plan.action === 'rift') {
    const offset = [-3,5,-5,2][frame];
    veil(`M0-102 11-61 5-28 18-1 7 25 ${offset} 100-9 44-6 15-17-9-8-43Z`);
    stroke(`M0-100 8-61 2-28 14-1 3 25 ${offset} 95`, 3);
    stroke('M9-27 42-47H64L82-65M-11 15-35 32H-57L-79 48M7 28 32 51H53', 1.2);
    stroke('M42-47V-58H57M-35 32V44H-49M32 51V64H46', .8, .7);
  } else return false;
  return true;
}

/** Air, glints and a hollow corona share existing tiles; no per-frame filters. */
function paintHolyAir(ctx: CanvasRenderingContext2D, tile: number, glow: string, core: string) {
  ctx.shadowColor = glow; ctx.shadowBlur = 16;
  if (tile === 4) {
    const sheen = ctx.createLinearGradient(-20, -110, 25, 110);
    sheen.addColorStop(0, `${glow}00`); sheen.addColorStop(.44, core);
    sheen.addColorStop(.57, `${core}ec`); sheen.addColorStop(1, `${glow}00`);
    ctx.fillStyle = sheen;
    ctx.fill(new Path2D('M0-115Q-9-22-26 0Q-9 16 0 115Q9 19 26 0Q9-22 0-115Z'));
    ctx.strokeStyle = core; ctx.lineWidth = 2;
    ctx.stroke(new Path2D('M-50 0Q0-5 50 0M0-54V55'));
  } else if (tile === 5) {
    // Uneven tapered washes read as drifting mist, not a solid disk or fog wall.
    for (let i = 0; i < 3; i++) {
      ctx.save(); ctx.translate((i - 1) * 14, (i - 1) * 38); ctx.rotate((i - 1) * .08);
      const wash = ctx.createLinearGradient(-230, -45, 230, 65);
      wash.addColorStop(0, `${glow}00`); wash.addColorStop(.24, `${glow}26`);
      wash.addColorStop(.5, `${core}68`); wash.addColorStop(.74, `${glow}30`); wash.addColorStop(1, `${glow}00`);
      ctx.fillStyle = wash;
      ctx.fill(new Path2D('M-230 40C-157-19-94-61-13-25S149 29 230-26C160 68 93 65 4 17S-151 5-230 40Z'));
      ctx.strokeStyle = `${core}39`; ctx.lineWidth = 2.2;
      ctx.stroke(new Path2D('M-161 10C-92-35-41-31 9-9S106 37 161 12')); ctx.restore();
    }
  } else {
    ctx.strokeStyle = `${core}c9`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, 112, 85, -.2, .15, 2.7); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 0, 137, 99, .18, 3.25, 5.9); ctx.stroke();
    for (let i = 0; i < 9; i++) {
      ctx.save(); ctx.rotate(i * Math.PI * 2 / 9 + .13);
      const end = -148 - i % 3 * 19;
      const ray = ctx.createLinearGradient(0, -53, 0, end);
      ray.addColorStop(0, `${glow}00`); ray.addColorStop(.4, `${core}be`); ray.addColorStop(1, `${glow}00`);
      ctx.fillStyle = ray; ctx.fill(new Path2D(`M0-53Q-4-94-6 ${end}L5 ${end + 9}Q4-94 0-53Z`)); ctx.restore();
    }
  }
}

/** Bake light around existing painted contours; keep the eight-tile GPU allocation. */
export function bakeGuardianRadiance(atlas: HTMLCanvasElement, radiance: SkillRadiance) {
  const ctx = atlas.getContext('2d');
  const tile = document.createElement('canvas'); tile.width = tile.height = 512;
  const ink = tile.getContext('2d');
  if (!ctx || !ink) throw new Error('Guardian radiance texture unavailable');
  const { glow, core } = COLORS[radiance];
  const holy = isHolyRadiance(radiance);
  for (let i = 0; i < 8; i++) {
    const x = i % 4 * 512, y = Math.floor(i / 4) * 512;
    ink.clearRect(0, 0, 512, 512); ink.drawImage(atlas, x, y, 512, 512, 0, 0, 512, 512);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, 512, 512); ctx.clip();
    ctx.clearRect(x, y, 512, 512);
    if (holy && i >= 4 && i <= 6) {
      ctx.translate(x + 256, y + 256); paintHolyAir(ctx, i, glow, core); ctx.restore(); continue;
    }
    ctx.shadowColor = glow; ctx.shadowBlur = i < 4 ? 17 : 25;
    ctx.drawImage(tile, x, y); ctx.shadowBlur = 0;
    ctx.drawImage(tile, x, y);
    ctx.translate(x + 256, y + 256);
    if (i === 4) {
      ctx.strokeStyle = core; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.shadowColor = glow; ctx.shadowBlur = 13;
      ctx.beginPath(); ctx.moveTo(-27, -68); ctx.quadraticCurveTo(-42, -20, -36, 14); ctx.stroke();
    } else if (i === 5 || i === 6) {
      // Irregular, feathered pools sit behind the paint, not over the actor's face.
      ctx.globalCompositeOperation = 'destination-over';
      for (let j = 0; j < 3; j++) {
        const cx = (j - 1) * 65, cy = j % 2 * 21 - 12;
        const gradient = ctx.createRadialGradient(cx, cy, 1, cx, cy, 132 + j * 12);
        gradient.addColorStop(0, `${core}${i === 6 ? '85' : '38'}`);
        gradient.addColorStop(.35, `${glow}44`); gradient.addColorStop(1, `${glow}00`);
        ctx.fillStyle = gradient; ctx.fillRect(-250, -250, 500, 500);
      }
    }
    ctx.restore();
  }
  tile.width = tile.height = 1;
}

/** Local light and air only. Damage, pause and impact timing stay battle-owned. */
export function drawGuardianRadiance(clock: BattleEffectClock, layout: TidalLayout, put: PlacePigment, plan: SkillChoreography) {
  const f = getPaintedFrame(clock);
  const { radiance, action } = plan;
  if (!f.visible || !radiance) return;
  const holy = isHolyRadiance(radiance);
  const { source: a, target: b, width, height, direction: dir } = layout;
  const size = Math.min(width * .39, height * .35, b.size * 1.15, 205);
  const time = f.contact ? f.contactAge : f.age;
  const phase = time / 530;
  const strength = .72 + f.tier * .09;
  const floor = Math.min(height - size * .12 - 8, b.cy + b.size * .28);
  const light = (tile: number, x: number, y: number, w: number, h: number, alpha: number, angle = 0) => {
    const radius = Math.hypot(w, h) * .5;
    put(tile, Math.max(radius, Math.min(width - radius, x)), Math.max(radius, Math.min(height - radius, y)),
      w, h, angle, clamp01(alpha), 1, true);
  };
  if (!f.contact) {
    const charge = Math.sin(f.flight * Math.PI) * strength;
    const sx = a.cx + dir * a.size * .2, sy = a.cy - a.size * .06;
    light(7, sx, sy, size * .38, size * .38, charge * .48, -phase * dir);
    light(5, a.cx, a.cy + a.size * .27, size * .7, size * .16, charge * .26);
    // Traveling motes are glyph light, not hit debris. No predicted impact burst.
    for (let i = 0; i < 2 + f.tier; i++) {
      const t = clamp01(f.flight - i * .09), seed = tidalSeed(i + 603);
      const flutter = Math.sin(phase * 4 + seed * 6) * size * .12;
      const s = size * (.055 + seed * .035);
      light(7, sx + (b.cx - sx) * t, sy + (b.cy - sy) * t + flutter,
        s, s * 1.2, Math.sin(t * Math.PI) * .62, phase + i);
    }
    return;
  }
  const cadence = getChoreographyCadence(plan, f.tier);
  const beatIndex = cadence ? Math.min(cadence.count - 1, Math.floor(f.contactAge / cadence.gap)) : 0;
  const beat = cadence ? getSkillBeat(f, beatIndex * cadence.gap, 0, cadence.tail) : null;
  const pulse = Math.exp(-(beat?.age ?? f.contactAge) / 95) * (beat?.alpha ?? f.fade) * strength;
  const side = action === 'rain' && beatIndex ? (beatIndex % 2 ? -1 : 1) * Math.ceil(beatIndex / 2) : 0;
  const pulseX = b.cx + side * size * .23;
  light(5, pulseX, floor, size * (1 + f.decay * .2), size * .21, pulse * .72);
  light(6, pulseX, b.cy + size * .12, size * .64, size * .64, pulse * .46, phase * .17);
  if (holy) {
    // A low, slowly separating veil leaves the head and wings unobscured.
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      light(5, b.cx + side * size * (.1 + f.decay * .18), floor - size * (.03 + i * .08),
        size * (.9 + i * .12), size * .2, f.fade * (.34 - i * .06), side * -.08);
    }
    for (let i = 0; i < 2 + f.tier; i++) {
      const local = (f.contactAge - i * 17) / 440;
      if (local <= 0 || local >= 1) continue;
      const turn = i * Math.PI * 2 / (2 + f.tier) + local * 1.8;
      let x = Math.cos(turn) * size * .46, y = Math.sin(turn) * size * .31;
      if (radiance === 'orbit') {
        x = Math.cos(turn) * size * .47;
        y = Math.sin(turn * (action === 'knot' ? 2 : 1)) * size * .25;
      } else if (action === 'rain') {
        x = (i - (1 + f.tier) / 2) * size * .23;
        y = size * (-.48 + local * .8);
      } else if (action === 'cut' || action === 'vector') {
        x = dir * (local - .5) * size * .9;
        y = action === 'cut' ? Math.sin(local * Math.PI) * -size * .32 : (i % 2 ? 1 : -1) * size * .08;
      } else if (radiance === 'axiom') {
        const side = i % 2 ? 1 : -1;
        x = side * size * (action === 'rift' ? .16 + local * .12 : .39);
        y = size * (.29 - local * .74);
      }
      const s = size * (.06 + tidalSeed(i + 719) * .025);
      light(4, b.cx + x, b.cy + y, s, s * 1.55,
        Math.sin(local * Math.PI) * f.fade * .88, radiance === 'orbit' ? turn : -.12 * dir);
    }
    return;
  }
  if (radiance !== 'cinder') {
    for (let i = 0; i < 3; i++) {
      const drift = Math.sin(phase * 2 + i * 2.3) * size * .15;
      light(5, b.cx + (i - 1) * size * .22 + drift, floor - size * (.06 + i * .08),
        size * (.75 + i * .07), size * .17, f.fade * (.12 - i * .018), -.12 + i * .1);
    }
  }
  for (let i = 0; i < 2 + f.tier; i++) {
    const seed = tidalSeed(i + 701), local = (f.contactAge - i * 13) / 410;
    if (local <= 0 || local >= 1) continue;
    const turn = seed * Math.PI * 2, reach = size * (.12 + local * .49);
    const s = size * (.045 + seed * .035);
    light(4, b.cx + Math.cos(turn) * reach,
      b.cy + Math.sin(turn) * reach * .55 - local * size * (radiance === 'cinder' ? .38 : .17),
      s, s * (radiance === 'null' ? 1 : 1.8), Math.sin(local * Math.PI) * f.fade * .7, turn + phase);
  }
}
