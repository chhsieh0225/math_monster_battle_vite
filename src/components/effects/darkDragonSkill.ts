import { line, wash } from './signatureSkillArt.ts';
import { clamp01, getPaintedFrame, getSkillBeat, tidalSeed } from './skillEffectModel.ts';
import type { BattleEffectClock, TidalLayout } from './skillEffectModel.ts';
import type { SkillAction } from './skillChoreography.ts';
import type { PlacePigment } from './signatureSkillMotion.ts';

const TAU = Math.PI * 2;
const ease = (v: number) => 1 - (1 - clamp01(v)) ** 3;

/** Light rims an opaque carbon core; additive black would disappear entirely. */
function blackArc(ctx: CanvasRenderingContext2D, path: string, width = 2, fire = false) {
  const rim = fire ? '#f58aac' : '#c6a1ff';
  ctx.save(); ctx.shadowColor = rim; ctx.shadowBlur = 32;
  line(ctx, path, rim, width * 6, .68); ctx.restore();
  line(ctx, path, fire ? '#7d294f' : '#665093', width * 4.3, .8);
  line(ctx, path, fire ? '#ffe6e9' : '#f1e5ff', width * 2.7, 1);
  line(ctx, path, '#110f1c', width * 1.5, .98);
}

function fireTongue(ctx: CanvasRenderingContext2D, frame: number) {
  const bend = [-7, 6, 11, -3][frame];
  const outline = `M-101-3C-62-7-44-30-15-25C6-47 20-23 38-${50 + bend}Q63-88 94-74Q70-47 82-29Q109-9 88 4C110 23 84 47 70 39Q82 68 51 84Q53 51 26 45Q8 59-11 32C-44 28-64 5-101 3Z`;
  ctx.save(); ctx.shadowBlur = 24; ctx.shadowColor = '#b870be';
  wash(ctx, outline, ['#090a12', '#171320', '#39253c'], 39 + frame, false); ctx.restore();
  wash(ctx, `M-96 0Q-45-7-15 10C12 33 19 9 14-4Q10-22 34-${30 + bend}Q24-8 46 1Q65 13 75-11C78 20 57 34 42 22Q49 46 63 59C31 58 22 31-5 27Q-49 13-96 0Z`,
    ['#1c1428', '#52253f', '#b55b92'], 17 + frame, false);
  wash(ctx, 'M-83 0Q-44 0-16 14Q3 29 21 23Q10 40-11 25Q-42 9-83 0Z M30 9Q48 29 61 17Q52 38 38 26Z',
    ['#623051', '#a64d77', '#d98ab7'], 55 + frame, false);
  // Small separated curls keep the silhouette reading as turbulent fire, not cloth.
  for (let i = 0; i < 5; i++) {
    ctx.save(); ctx.translate(-18 + i * 23, (i % 2 ? -1 : 1) * (13 + i * 4));
    ctx.rotate((i % 2 ? -1 : 1) * (.28 + frame * .03));
    wash(ctx, 'M-14 2Q-4-8 8-5Q15-7 20-17Q23-4 11 3Q4 9-14 2Z',
      ['#180f25', '#7b3d78', '#c986c4'], 70 + i + frame, false);
    line(ctx, 'M5-3Q15-3 19-13', '#e2b7ed', .85, .74);
    ctx.restore();
  }
  blackArc(ctx, `M-70-5Q-38-21-17-19M37-${45 + bend}Q58-73 80-73M71 34Q78 55 55 74`, 1, true);
  line(ctx, 'M-28 19Q-1 44 16 31M43-18Q52-2 66-9M82-19Q96-7 83 2', '#dac2ff', 1.1, .88);
  wash(ctx, `M31-${76 + bend}Q47-99 64-94Q46-85 42-69Z M81 49Q101 53 95 70Q94 57 80 59Z`,
    ['#2c1c3b', '#784871', '#dbc1f1'], frame, false);
}

const BOLTS = [
  'M-8-99 8-76-10-61 11-42-4-23 14-7-5 15 10 32-6 49 7 70 0 99',
  'M-8-99-19-78 1-62-13-43 8-24-9-4 12 17-8 36 6 54-5 76 0 99',
  'M-8-99 5-79-13-62 5-43-10-22 9-4-12 16 9 35-7 56 6 75 0 99',
  'M-8-99-17-77 4-59-9-40 11-22-7-3 14 18-4 37 10 57-7 78 0 99',
];
const BRANCHES = [
  'M11-42 30-48 27-28 49-19 45-2M-5 15-27 6-34 24-53 30M-6 49-29 59-24 75',
  'M-13-43-33-39-29-22-48-12M12 17 32 8 39 25 59 32M6 54 26 64 22 79',
  'M5-43 29-48 25-29 43-22M-12 16-31 5-29 25-49 38M9 35 31 42 38 60',
  'M-9-40-28-47-35-27-56-19M14 18 32 7 42 26 62 23M-4 37-27 51-22 70',
];

/** Eight baked tiles: four moving contours, ember, wet light, rupture, low mist. */
export function paintDarkDragonTile(ctx: CanvasRenderingContext2D, tile: number, action: SkillAction, night: boolean) {
  const fire = action === 'breath';
  if (tile < 4) {
    if (fire) fireTongue(ctx, tile);
    else if (action === 'claws') {
      const tip = [[5,-83],[36,-87],[68,-68],[92,-39]][tile];
      wash(ctx, `M-91 84C-77-19-25-100 ${tip[0]} ${tip[1]}Q-29-43-91 84Z`,
        ['#100e19', '#2c1f40', '#695081'], tile + 81, false);
      blackArc(ctx, `M-89 80C-60-22-12-90 ${tip[0]} ${tip[1]}`, 2.5);
      blackArc(ctx, 'M-59 17-39 13-43-2-17-16M-26-35-9-44 1-37 17-49', .8);
      line(ctx, 'M-78 54Q-63 3-33-26M-17-52 5-66', '#e8d9ff', .65, .8);
    } else if (action === 'vortex') {
      const bend = [-8, 6, 11, -2][tile];
      // An open storm arc, not a solid vortex covering the victim's face.
      wash(ctx, `M-91 33C-104-27-38-91 40-61Q-39-65-70-5Q-76 13-65 23L-84 15Z M16 65Q79 65 91-9Q103 47 42 76Z`,
        ['#12101f', '#342344', '#70518c'], 91 + tile, false);
      blackArc(ctx, `M-86 25C-95-21-47-74 ${bend}-67L${bend + 14}-76 37-60 55-63 73-45M84-17 91-1 80 8 83 30 65 42 62 56 40 62 28 73 12 67`, 2.2);
      blackArc(ctx, 'M-73-9-89-26-81-41M65 42 88 49 97 39M-39-57-42-79-25-91', .8);
      line(ctx, 'M-71 37Q-42 72-3 67M28-50Q59-43 69-21', '#b4a6dd', .8, .6);
    } else {
      blackArc(ctx, BOLTS[tile], 6);
      blackArc(ctx, BRANCHES[tile], 1.55);
      line(ctx, 'M-27-67-36-57M29-12 40-5M-31 42-41 53', '#d6caff', .7, .65);
    }
  } else if (tile === 4) {
    ctx.save(); ctx.shadowBlur = 22; ctx.shadowColor = fire ? '#ed7f9e' : '#b49cff';
    wash(ctx, 'M-4-68Q-25-21-12 0Q-24 27 0 63Q22 23 12-1Q22-30-4-68Z',
      ['#442440', '#c187b7', '#f7e5f8'], 11, false); ctx.restore();
    line(ctx, 'M-3-42Q-11-10 0 29', '#fff3fb', 2.2);
  } else if (tile === 5) {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 105);
    glow.addColorStop(0, fire ? '#f6b4ce9c' : '#cfc1ff99');
    glow.addColorStop(.28, fire ? '#b96c9b60' : '#a68ae35e');
    glow.addColorStop(.63, '#77598e29'); glow.addColorStop(1, '#3d274e00');
    ctx.fillStyle = glow; ctx.fillRect(-110, -110, 220, 220);
    // Broken horizontal glints suggest reflected flame/current, not an opaque ellipse.
    for (let i = 0; i < 9; i++) {
      const y = -65 + i * 16, half = (1 - Math.abs(i - 4) / 5) * 70;
      line(ctx, `M${-half} ${y}q${half * .55} ${i % 2 ? -5 : 6} ${half * .9} 0M${half * .15} ${y + 3}h${half * .65}`,
        fire ? '#f3c1d5' : '#d2c5ff', 1.3 + i % 3 * .6, .22 + (i % 3) * .08);
    }
  } else if (tile === 6) {
    for (let i = 0; i < 7; i++) {
      ctx.save(); ctx.rotate(i / 7 * TAU + tidalSeed(i + 502) * .25);
      blackArc(ctx, `M${i % 2 ? 24 : 37} 0l13-8 10 7 8-10 18 4 11-7`, 1.3, fire);
      if (fire) {
        wash(ctx, 'M36 5Q47-20 67-28Q53-7 82-9Q69 16 36 5Z', ['#211323', '#79445b', '#d27b9d'], i, false);
        line(ctx, 'M46 4Q60-3 67-16', '#f1bdd3', 1.3, .8);
      }
      ctx.restore();
    }
  } else {
    // Soft lobes with no hard texture boundary. This tile is always placed below the face.
    for (let i = 0; i < 8; i++) {
      const x = -58 + i * 17, y = Math.sin(i * 2.1) * 21, radius = 31 + i % 3 * 5;
      const mist = ctx.createRadialGradient(x, y, 0, x, y, radius);
      mist.addColorStop(0, '#16131ec4'); mist.addColorStop(.43, '#29213285');
      mist.addColorStop(.72, night ? '#79608635' : '#4e3e642d'); mist.addColorStop(1, '#513b6300');
      ctx.fillStyle = mist; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
  }
}

/** Pure presentation: all rupture/ember beats require the battle's actual contact event. */
export function drawDarkDragonSkill(clock: BattleEffectClock, layout: TidalLayout, put: PlacePigment, action: SkillAction) {
  const f = getPaintedFrame(clock);
  if (!f.visible) return;
  const { source: a, target: b, width, height, direction: dir } = layout;
  const { contact, contactAge: age, tier, flight: p } = f;
  const size = Math.min(width * .43, height * .41, b.size * 1.24, 236) * (.88 + tier * .04);
  const floor = Math.min(height - 12, b.cy + b.size * .31);
  const sx = a.emission?.cx ?? a.cx + dir * a.size * .23;
  const sy = a.emission?.cy ?? a.cy - a.size * .1;
  const dx = b.cx - sx, dy = b.cy - sy, angle = Math.atan2(dy, dx);
  const phase = (contact ? age : f.age) / 195;
  const endFade = contact ? clamp01((500 - age) / 70) : 1;
  const place: PlacePigment = (tile, x, y, w, h, rotation = 0, alpha = 1, flip = 1, additive = false) => {
    if (alpha <= .002 || w <= .01 || h <= .01) return;
    put(tile, x, y, Math.min(width, w), Math.min(height, h), rotation, clamp01(alpha), flip, additive);
  };
  const form = (x: number, y: number, w: number, h: number, rotation: number, alpha: number, offset = 0, flip = 1) => {
    const frame = ((phase + offset) % 1) * 4, index = Math.floor(frame), mix = frame - index;
    const opacity = clamp01(alpha);
    place(index, x, y, w, h, rotation, opacity * (1 - mix) / Math.max(.001, 1 - opacity * mix), flip);
    place((index + 1) % 4, x, y, w, h, rotation, opacity * mix, flip);
  };
  const ground = (x: number, strength: number, breadth = 1) => {
    const w = size * breadth, h = size * .22;
    const gx = Math.max(w / 2 + 3, Math.min(width - w / 2 - 3, x));
    const gy = Math.min(height - h / 2 - 3, floor);
    place(5, gx, gy, w, h, 0, strength * .76, 1, true);
    place(5, gx - dir * size * .04, gy + size * .06, w * .72, h * .52, 0, strength * .29, -1, true);
  };

  if (!contact) {
    const charge = Math.sin(p * Math.PI) * .58;
    place(5, sx, sy, size * .4, size * .4, phase, charge, 1, true);
    if (action === 'claws') return;
    if (action === 'thunder') {
      // Gather a dark cloud; no damaging bolt reaches the ground before contact.
      const cy = Math.max(size * .2 + 8, b.cy - size * .85);
      place(7, b.cx, cy, size * 1.08, size * .35, 0, p * .62);
      place(5, b.cx, cy, size * .65, size * .18, 0, p * .26, 1, true);
      return;
    }
  }

  if (action === 'claws') {
    for (let i = 0; i < 3; i++) {
      const beat = getSkillBeat(f, i * 64, 0, 210);
      if (!beat.visible || !beat.landed) continue;
      const sweep = ease((beat.age + 18) / 110);
      form(b.cx - dir * size * (.13 - sweep * .09), b.cy + (i - 1) * size * .19,
        size * (1.04 + sweep * .19), size * .77, dir * (-.22 + i * .1), beat.alpha, i * .24, dir);
      place(6, b.cx + dir * size * .16, b.cy + (i - 1) * size * .18,
        size * .4, size * .4, i * .7, beat.alpha * Math.exp(-beat.age / 85) * .72);
    }
    ground(b.cx, Math.exp(-age / 240) * endFade * .7);
  } else if (action === 'vortex') {
    const t = contact ? 1 : ease(p);
    const cx = sx + dx * t, cy = sy + dy * t;
    const growth = contact ? 1 + ease(age / 190) * .22 : .4 + p * .6;
    const alpha = contact ? (1 - clamp01((age - 190) / 280)) * endFade : .8;
    form(cx, cy, size * 1.18 * growth, size * .96 * growth, phase * 1.3 * dir, alpha);
    form(cx, cy, size * .78 * growth, size * .6 * growth, -phase * 1.8 * dir + 1.7, alpha * .65, .3);
    if (contact) {
      for (let i = 0; i < 2 + Number(tier === 3); i++) {
        const beat = getSkillBeat(f, i * 105, 0, 150);
        if (!beat.visible || !beat.landed) continue;
        const turn = i * 2.25 + .4;
        place(6, b.cx + Math.cos(turn) * size * .25, b.cy + Math.sin(turn) * size * .22,
          size * .67, size * .67, turn, beat.alpha * .87);
      }
      ground(b.cx, alpha * .8, 1.2);
    }
  } else if (action === 'breath') {
    // One widening, curling plume avoids the repeated flat edges of a tiled beam.
    const reach = contact ? 1 : ease(p);
    const retreat = contact ? clamp01((age - 100) / 180) : 0;
    const alpha = contact ? (1 - clamp01((age - 100) / 220)) * endFade : clamp01(p * 5);
    if (retreat < 1) {
      const t = (reach + retreat) * .5, length = Math.hypot(dx, dy) * (reach - retreat);
      place(5, sx + dx * t, sy + dy * t, length, size * .8, angle, alpha * .25, 1, true);
      form(sx + dx * t, sy + dy * t, length * 1.12, size * (.65 + reach * .4), angle, alpha * .93);
    }
    if (contact) {
      for (let i = 0; i < 2 + Number(tier === 3); i++) {
        const beat = getSkillBeat(f, i * 90, 0, 210);
        if (!beat.visible || !beat.landed) continue;
        const rise = ease((beat.age + 25) / 150);
        const x = b.cx + dir * (i - 1) * size * .23;
        form(x, floor - size * (.12 + rise * .24), size * .83 * rise, size * .52,
          -Math.PI / 2 + (i - 1) * .16, beat.alpha * .86, i * .27);
        place(6, x, b.cy + size * .1, size * .61, size * .61, i, beat.alpha * .55);
      }
      ground(b.cx, endFade * (1 - clamp01((age - 150) / 300)) * .85, 1.25);
    }
  } else {
    const count = 2 + tier;
    for (let i = 0; i < count; i++) {
      const beat = getSkillBeat(f, i * 78, 0, i ? 140 : 225);
      if (!beat.visible || !beat.landed) continue;
      const side = [0, -.29, .32, -.15, .17][i];
      const x = Math.max(size * .28, Math.min(width - size * .28, b.cx + side * size));
      const strikeH = Math.min(height * .72, size * (i ? 1.05 : 1.62));
      const y = Math.max(strikeH / 2 + 5, floor - strikeH * .46);
      const w = size * (i ? .5 : .78);
      place(5, x, y, w * .72, strikeH * .9, 0, beat.alpha * (i ? .16 : .32), 1, true);
      form(x, y, w, strikeH, side * .13, beat.alpha, i * .18);
      place(6, x, floor - size * .09, size * (.52 + ease(beat.age / 100) * .3), size * .48,
        i * .9, beat.alpha * .92);
      ground(x, beat.alpha * (i ? .38 : .85), i ? .65 : 1.25);
    }
  }

  if (!contact) return;
  // Mist parts laterally at ankle height, never an opaque fog card across either face.
  const smokeAlpha = Math.sin(clamp01((age + 10) / 510) * Math.PI) * endFade;
  for (let i = 0; i < 3; i++) {
    const side = i - 1;
    const w = size * (.65 + age / 1400), h = size * .26;
    const x = Math.max(w / 2, Math.min(width - w / 2, b.cx + side * size * (.19 + age / 1700)));
    const y = Math.max(b.cy + h / 2, Math.min(height - h / 2 - 2, floor - size * .04));
    place(7, x, y, w, h, side * .045, smokeAlpha * .37, side || 1);
  }
  for (let i = 0; i < 3 + tier; i++) {
    const local = (age - i * 14) / 430;
    if (local <= 0 || local >= 1) continue;
    const seed = tidalSeed(i + 924), turn = i * 2.4;
    const reach = size * (.13 + ease(local) * .4);
    const s = size * (.038 + seed * .028);
    place(4, b.cx + Math.cos(turn) * reach, b.cy + Math.sin(turn) * reach * .48 - local * size * .25,
      s, s * 1.8, turn + local, Math.sin(local * Math.PI) * endFade * .83, 1, true);
  }
}
