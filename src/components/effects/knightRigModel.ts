import { clamp01 } from './skillEffectModel.ts';

export type KnightMove = 'cut' | 'rain' | 'halo';
export type KnightAction = KnightMove | 'hurt';
export type RigMode = 'hybrid' | 'frames';
export const KNIGHT_MOVES = {
  cut: { name: '微分光刃', skillId: 'limit_knight:0', release: 400, flight: 360, end: 1400 },
  rain: { name: '積分劍雨', skillId: 'limit_knight:1', release: 560, flight: 400, end: 1600 },
  halo: { name: '極限聖環', skillId: 'limit_knight:2', release: 560, flight: 400, end: 1600 },
} as const;
export const KNIGHT_CLIPS = { ...KNIGHT_MOVES, hurt: { name: '受擊', end: 800 } } as const;
export type KnightCast = { move: KnightAction; start: number };
export type RigOptions = { mode: RigMode; light: boolean; reflection: boolean; paused: boolean; reduced: boolean };
export const RIG_SIZE = 768;
export const RIG_ORIGIN = { x: 390, y: 270 };
export const KNIGHT_ART_SCALE = 1.32;
export const KNIGHT_MESH = { columns: 33, rows: 25 } as const;

// Per-pose registration and blade tips measured on the unchanged 512 x 384 cells.
export const KNIGHT_POSES = [
  { root: 217, tip: [32, 331], soft: true },
  { root: 223, tip: [32, 331], soft: true },
  { root: 245, tip: [238, 31], soft: true },
  { root: 270, tip: [497, 202], soft: false },
  { root: 236, tip: [419, 364], soft: false },
  { root: 224, tip: [32, 331], soft: true },
  { root: 249, tip: [20, 350], soft: false },
  { root: 259, tip: [420, 357], soft: false },
] as const;
const smooth = (v: number) => { const t = clamp01(v); return t * t * (3 - 2 * t); };

/** Both A/B modes use identical drawings and beats. Only secondary motion differs. */
export function knightFrame(action?: KnightAction, age = 0) {
  if (!action || age < 0 || age >= KNIGHT_CLIPS[action].end) return 0;
  if (action === 'hurt') return age < 150 ? 6 : age < 290 ? 7 : age < 530 ? 5 : 0;
  const spec = KNIGHT_MOVES[action];
  if (age < 80) return 0;
  if (age < 150) return 1;
  if (age < spec.release) return 2;
  if (action !== 'cut') return age < spec.release + spec.flight ? 2 : age < spec.end - 240 ? 5 : 0;
  return age < spec.release + 110 ? 3 : age < spec.end - 480 ? 4 : age < spec.end - 190 ? 5 : 0;
}

export function knightPose(time: number, action?: KnightAction, age = 0, reduced = false) {
  const frame = knightFrame(action, age), active = action && age >= 0 && age < KNIGHT_CLIPS[action].end;
  const spec = active && action !== 'hurt' ? KNIGHT_MOVES[action] : null;
  const charge = spec ? smooth(age / spec.release) * (1 - smooth((age - spec.release) / 150)) : 0;
  const recovery = spec ? Math.max(0, age - spec.release - (action === 'cut' ? 110 : spec.flight)) : 0;
  const settle = recovery ? Math.sin(recovery / 105) * Math.exp(-recovery / 180) : 0;
  const pulse = reduced ? 0 : Math.sin(time / 700);
  const response = active && action === 'hurt' ? Math.sin(Math.min(1, age / 200) * Math.PI) * Math.exp(-age / 280) : 0;
  const wind = spec ? Math.sin(clamp01(age / spec.end) * Math.PI) : 0;
  return { frame, soft: KNIGHT_POSES[frame].soft && !reduced,
    bob: reduced ? 0 : pulse * 2.4 - charge * 3 + settle * 2,
    shift: reduced ? 0 : charge * 5 - settle * 7 + response * 15,
    lean: reduced ? 0 : pulse * .003 + charge * .012 + settle * .014 + response * .045,
    wingL: pulse * .045 + charge * .022,
    wingR: (reduced ? 0 : Math.sin(time / 700 - .32)) * -.045 - charge * .022,
    capeL: reduced ? 0 : Math.sin(time / 700 - 1.25) * 3.5 + wind * 4 + settle * 4,
    capeR: reduced ? 0 : Math.sin(time / 700 - 1.7) * 3 + wind * 3 + settle * 4,
    breath: pulse * .8,
    light: active && action === 'hurt' ? Math.exp(-age / 65) : spec ? Math.sin(Math.PI * clamp01(age / spec.end)) : .12,
  };
}
export type KnightPose = ReturnType<typeof knightPose>;

/** Feather/cape weights exclude the helmet, blade, shield and legs. No perspective warp. */
export function knightVertexWeights(x: number, y: number, frame: number) {
  if (!KNIGHT_POSES[frame].soft) return [0, 0, 0, 0, 0];
  const raised = frame === 2;
  const left = raised ? smooth((201 - x) / 65) * smooth((y - 95) / 40) * smooth((224 - y) / 42)
    : smooth((184 - x) / 64) * smooth((203 - y) / 50);
  const right = raised ? smooth((x - 279) / 48) * smooth((y - 110) / 35) * smooth((210 - y) / 44)
    : smooth((x - 265) / 65) * smooth((198 - y) / 52);
  const lobe = (cx: number, cy: number, rx: number, ry: number) => Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2) ** 2;
  return [left, right, lobe(raised ? 151 : 164, 275, raised ? 38 : 25, 52),
    lobe(raised ? 282 : 279, 300, 16, 34), lobe(raised ? 248 : 217, 173, 25, 36)];
}

export function deformKnightVertex(x: number, y: number, weights: ArrayLike<number>, pose: KnightPose, out = { x: 0, y: 0 }) {
  out.x = x; out.y = y;
  if (!pose.soft) return out;
  const raised = pose.frame === 2;
  const lx = raised ? 191 : 170, ly = raised ? 184 : 142;
  const rx = raised ? 283 : 275, ry = raised ? 182 : 142;
  const lc = Math.cos(pose.wingL) - 1, ls = Math.sin(pose.wingL);
  const rc = Math.cos(pose.wingR) - 1, rs = Math.sin(pose.wingR);
  out.x += ((x - lx) * lc - (y - ly) * ls) * weights[0] + ((x - rx) * rc - (y - ry) * rs) * weights[1]
    + pose.capeL * weights[2] + pose.capeR * weights[3];
  out.y += ((x - lx) * ls + (y - ly) * lc) * weights[0] + ((x - rx) * rs + (y - ry) * rc) * weights[1] - pose.breath * weights[4];
  return out;
}

/** Uses the same drawing, registration and rigid body transform as the visible mesh. */
export function knightSwordTip(pose: KnightPose) {
  const art = KNIGHT_POSES[pose.frame];
  const px = -(art.tip[0] - art.root) * KNIGHT_ART_SCALE, py = (art.tip[1] - 368) * KNIGHT_ART_SCALE;
  return { x: pose.shift + px * Math.cos(pose.lean) - py * Math.sin(pose.lean),
    y: 360 + pose.bob + px * Math.sin(pose.lean) + py * Math.cos(pose.lean) };
}

export function knightLayout(width: number, height: number) {
  const scale = Math.min(width / 1350, height / 900), floor = height * .80;
  return { width, height, scale, floor, x: width * .70, y: floor - 360 * scale - 12,
    playerX: width * .23, playerY: floor + 10, playerScale: Math.min(width / 1220, height / 680),
    targetSize: Math.min(width * .24, height * .34) };
}

export function knightReleaseSocket(layout: ReturnType<typeof knightLayout>, move: KnightMove, start: number, reduced: boolean) {
  const age = KNIGHT_MOVES[move].release, p = knightSwordTip(knightPose(start + age, move, age, reduced));
  return { x: layout.x + p.x * layout.scale, y: layout.y + p.y * layout.scale };
}

export function summarizeRigFrames(intervals: readonly number[], cpu: readonly number[]) {
  const sorted = [...intervals].sort((a, b) => a - b), work = [...cpu].sort((a, b) => a - b);
  const percentile = (values: number[], p: number) => values.length ? values[Math.min(values.length - 1, Math.floor(values.length * p))] : 0;
  return { samples: sorted.length, frameP50: percentile(sorted, .5), frameP95: percentile(sorted, .95),
    frameP99: percentile(sorted, .99), cpuP95: percentile(work, .95), over33ms: sorted.filter(n => n > 33.34).length };
}
