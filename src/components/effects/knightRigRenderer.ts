import { Application, Container, Filter, GlProgram, MeshPlane, Rectangle, RenderTexture, Sprite, Texture, UniformGroup } from 'pixi.js';
import { KNIGHT_MOVES, KNIGHT_POSES, KNIGHT_MESH, KNIGHT_ART_SCALE, RIG_ORIGIN, RIG_SIZE, deformKnightVertex, knightVertexWeights, knightLayout, knightPose, knightReleaseSocket, knightSwordTip } from './knightRigModel.ts';
import type { KnightMove, KnightCast, RigOptions } from './knightRigModel.ts';
import { getTidalLayout, tidalSeed } from './skillEffectModel.ts';
import type { BattleEffectClock } from './skillEffectModel.ts';
import { getSkillRecipe } from './skillRecipes.ts';
import { getSkillChoreography } from './skillChoreography.ts';
import { paintChoreographyAtlas } from './skillPigmentArt.ts';
import { drawChoreographedSkill } from './skillPigmentMotion.ts';
import type { PlacePigment } from './signatureSkillMotion.ts';

const BASE = import.meta.env.BASE_URL;
const vertex = `precision highp float; in vec2 aPosition; out vec2 vTextureCoord;
uniform vec4 uInputSize; uniform vec4 uOutputFrame; uniform vec4 uOutputTexture;
void main() { vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * 2.0 / uOutputTexture.x - 1.0;
  p.y = p.y * 2.0 * uOutputTexture.z / uOutputTexture.y - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0); vTextureCoord = aPosition * uOutputFrame.zw * uInputSize.zw; }`;

function surfaceFilter(reflection = false) {
  const uniforms = new UniformGroup({ uTime: { value: 0, type: 'f32' }, uPower: { value: .2, type: 'f32' } });
  const fragment = reflection ? `precision highp float; in vec2 vTextureCoord; out vec4 finalColor;
    uniform sampler2D uTexture; uniform vec4 uInputClamp; uniform float uTime;
    void main(){ vec2 p = vTextureCoord; p.x += sin(p.y*110.0+uTime)*.0018;
      vec4 c = texture(uTexture, clamp(p,uInputClamp.xy,uInputClamp.zw));
      float depth = vTextureCoord.y / uInputClamp.w;
      finalColor = c * (1.0 - smoothstep(.04,.95,depth)) * .32;
      finalColor.rgb *= vec3(.78,.88,1.0); }`
    : `precision highp float; in vec2 vTextureCoord; out vec4 finalColor; uniform sampler2D uTexture;
    uniform vec4 uInputSize; uniform vec4 uInputClamp; uniform float uTime; uniform float uPower;
    float alphaAt(vec2 p){ return texture(uTexture,clamp(p,uInputClamp.xy,uInputClamp.zw)).a; }
    void main(){ vec2 p = vTextureCoord; vec4 c = texture(uTexture,p); vec2 d=uInputSize.zw*1.5;
      float edge=max(0.0,c.a-min(alphaAt(p-vec2(d.x,0.0)),alphaAt(p-vec2(0.0,d.y))));
      float sweep=pow(max(0.0,sin(p.y*18.0-uTime*1.5)),14.0);
      float metal=smoothstep(.36,.78,max(c.r,max(c.g,c.b))/max(c.a,.001));
      vec3 light=vec3(1.0,.86,.52)*(edge*(.16+uPower*.55)+sweep*metal*c.a*.10);
      finalColor=vec4(min(vec3(c.a),c.rgb+light),c.a); }`;
  return { filter: new Filter({ glProgram: GlProgram.from({ vertex, fragment, name: reflection ? 'knight-marble-reflection' : 'knight-rim-light' }),
    resources: { rigUniforms: uniforms }, resolution: reflection ? 1 : 'inherit', padding: 2 }), uniforms };
}

function softTexture() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot create soft lighting texture');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gradient.addColorStop(0, '#ffffffc0'); gradient.addColorStop(.3, '#ffffff70'); gradient.addColorStop(1, '#ffffff00');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128);
  return Texture.from(canvas);
}

/** One context owns the actors, their floor response and the existing skill painter. No battle state writes. */
export async function createKnightRigRenderer(host: HTMLElement, signal: AbortSignal, onLost: () => void) {
  const app = new Application();
  const textures: Texture[] = [], images: HTMLImageElement[] = [];
  const actor = new Container();
  const rim = surfaceFilter(), mirror = surfaceFilter(true);
  let actorGeometry: MeshPlane['geometry'] | undefined;
  const slices: Texture[] = [];
  let ready = false, disposed = false;
  const lost = (event: Event) => { event.preventDefault(); onLost(); };
  const dispose = () => {
    if (disposed) return; disposed = true;
    rim.filter.destroy(); mirror.filter.destroy();
    if (ready) { app.canvas.removeEventListener('webglcontextlost', lost); app.destroy(true, { children: true }); }
    else { app.stage.destroy({ children: true }); app.renderer?.destroy({ removeView: true }); }
    actor.destroy({ children: true });
    actorGeometry?.destroy();
    for (const slice of slices) slice.destroy(false);
    for (const texture of textures.reverse()) texture.destroy(Boolean(texture.source && !texture.source.destroyed));
    for (const img of images) img.src = '';
  };
  try {
    await app.init({ preference: 'webgl', width: 1, height: 1, resolution: Math.min(2, window.devicePixelRatio || 1),
      backgroundAlpha: 0, antialias: true, autoDensity: true, autoStart: false, sharedTicker: false });
    ready = true; app.stop(); signal.throwIfAborted();
    app.canvas.addEventListener('webglcontextlost', lost);
    const load = async (path: string) => {
      signal.throwIfAborted(); const img = new Image(); images.push(img); img.src = BASE + path;
      await img.decode(); signal.throwIfAborted();
      const texture = Texture.from(img); textures.push(texture); return texture;
    };
    const backgroundTexture = await load('backgrounds/guardians/limit-sanctum-v1.webp');
    const oldTexture = await load('sprites/visual-pilot/limit-knight-v1.webp');
    const playerTexture = await load('sprites/visual-pilot/fire-hatchling-v2.webp');
    const frames = (source: Texture) => Array.from({ length: 8 }, (_, i) => {
      const texture = new Texture({ source: source.source, frame: new Rectangle(i % 4 * 512, Math.floor(i / 4) * 384, 512, 384) });
      slices.push(texture); return texture;
    });
    const oldFrames = frames(oldTexture), playerFrames = frames(playerTexture);
    const original = new Sprite(oldFrames[0]);
    const skin = new MeshPlane({ texture: oldFrames[0], verticesX: KNIGHT_MESH.columns, verticesY: KNIGHT_MESH.rows });
    actorGeometry = skin.geometry;
    const vertices = skin.geometry.getAttribute('aPosition').buffer;
    const rest = Float32Array.from(vertices.data);
    const weights = KNIGHT_POSES.map((_, frame) => Array.from({ length: rest.length / 2 }, (_, i) =>
      knightVertexWeights(rest[i * 2], rest[i * 2 + 1], frame)));
    const point = { x: 0, y: 0 };
    actor.addChild(original, skin);
    for (const sprite of [original, skin]) sprite.scale.set(-KNIGHT_ART_SCALE, KNIGHT_ART_SCALE);
    const actorTexture = RenderTexture.create({ width: RIG_SIZE, height: RIG_SIZE, resolution: 1 }); textures.push(actorTexture);
    const soft = softTexture(); textures.push(soft);
    const background = new Sprite(backgroundTexture); background.anchor.set(.5);
    const floorLayer = new Container(), actors = new Container(), effects = new Container(), air = new Container();
    app.stage.addChild(background, floorLayer, effects, actors, air);
    const softSprite = (parent: Container, color: number) => { const s = new Sprite(soft); s.anchor.set(.5); s.tint = color; parent.addChild(s); return s; };
    const knightShadow = softSprite(floorLayer, 0x282c3b), playerShadow = softSprite(floorLayer, 0x282c3b);
    const reflected = new Sprite(actorTexture); reflected.pivot.set(RIG_ORIGIN.x, RIG_ORIGIN.y + 360); reflected.filters = [mirror.filter]; floorLayer.addChild(reflected);
    const playerReflection = new Sprite(playerFrames[0]); playerReflection.pivot.set(301, 368); playerReflection.alpha = .12; playerReflection.tint = 0x718694; floorLayer.addChild(playerReflection);
    const groundLight = softSprite(floorLayer, 0xffdd9f); groundLight.blendMode = 'add';
    const knight = new Sprite(actorTexture); knight.pivot.set(RIG_ORIGIN.x, RIG_ORIGIN.y); knight.filters = [rim.filter]; actors.addChild(knight);
    const player = new Sprite(playerFrames[0]); player.pivot.set(301, 368); actors.addChild(player);
    const chargeLight = softSprite(effects, 0xffe4a3); chargeLight.blendMode = 'add';
    const mist = Array.from({ length: 12 }, () => softSprite(air, 0xcbdce2));
    const motes = Array.from({ length: 12 }, () => { const s = softSprite(air, 0xffedbf); s.blendMode = 'add'; return s; });
    const pool = Array.from({ length: 64 }, () => { const s = new Sprite(); s.anchor.set(.5); effects.addChild(s); return s; });
    const atlases = new Map<KnightMove, Texture[]>();
    for (const move of ['cut', 'rain', 'halo'] as const) {
      signal.throwIfAborted();
      const id = KNIGHT_MOVES[move].skillId;
      const baked = paintChoreographyAtlas(getSkillChoreography(id)!, getSkillRecipe(id)!, 'light', 'sunlit');
      const root = Texture.from(baked); textures.push(root);
      app.renderer.texture.initSource(root.source);
      const tiles = Array.from({ length: 8 }, (_, i) => new Texture({ source: root.source, frame: new Rectangle(i % 4 * 512, Math.floor(i / 4) * 512, 512, 512) }));
      slices.push(...tiles); atlases.set(move, tiles);
      // Yield between expensive one-time pigment bakes, not during a cast.
      await new Promise<void>(resolve => window.setTimeout(resolve, 0));
    }
    signal.throwIfAborted(); host.appendChild(app.canvas);
    app.canvas.setAttribute('aria-label', '極限翼騎士八格原畫與輔助骨架混合試作'); app.canvas.setAttribute('role', 'img');
    const residentTextureMiB = textures.reduce((total, t) => total + t.source.width * t.source.height * 4, 0) / 1048576;
    let previousWidth = 0, previousHeight = 0;
    return {
      resolution: app.renderer.resolution, residentTextureMiB,
      draw(time: number, width: number, height: number, options: RigOptions, cast?: KnightCast) {
        if (disposed) return;
        if (width !== previousWidth || height !== previousHeight) { app.renderer.resize(width, height); previousWidth = width; previousHeight = height; }
        const layout = knightLayout(width, height), { scale, x, y, floor, playerX, playerY, playerScale } = layout;
        const age = cast ? time - cast.start : 0, move = cast?.move;
        const skill = move && move !== 'hurt' ? move : null, spec = skill ? KNIGHT_MOVES[skill] : null;
        const impactAge = spec ? age - spec.release - spec.flight : -1;
        const hit = impactAge >= 0 && impactAge < 500;
        const pose = knightPose(time, move, age, options.reduced || options.mode === 'frames');
        const cover = Math.max(width / backgroundTexture.width, height / backgroundTexture.height);
        background.position.set(width / 2, height / 2); background.scale.set(cover);
        actor.position.set(RIG_ORIGIN.x + pose.shift, RIG_ORIGIN.y + 360 + pose.bob);
        actor.rotation = pose.lean;
        const art = KNIGHT_POSES[pose.frame];
        original.texture = skin.texture = oldFrames[pose.frame];
        original.pivot.set(art.root, 368); skin.pivot.set(art.root, 368);
        original.visible = options.mode === 'frames'; skin.visible = !original.visible;
        if (skin.visible) {
          for (let i = 0; i < rest.length; i += 2) {
            deformKnightVertex(rest[i], rest[i + 1], weights[pose.frame][i / 2], pose, point);
            vertices.data[i] = point.x; vertices.data[i + 1] = point.y;
          }
          vertices.update();
        }
        app.renderer.render({ container: actor, target: actorTexture, clear: true });
        knight.position.set(x, y); knight.scale.set(scale); knight.filters = options.light ? [rim.filter] : [];
        rim.uniforms.uniforms.uTime = options.reduced ? 0 : time / 1000; rim.uniforms.uniforms.uPower = pose.light;
        reflected.visible = playerReflection.visible = options.reflection;
        reflected.position.set(x, floor); reflected.scale.set(scale, -scale * .38);
        mirror.uniforms.uniforms.uTime = options.reduced ? 0 : time / 600;
        knightShadow.position.set(x, floor + 3); knightShadow.width = scale * 260; knightShadow.height = scale * 44; knightShadow.alpha = .55;
        playerShadow.position.set(playerX, playerY); playerShadow.width = playerScale * 270; playerShadow.height = playerScale * 42; playerShadow.alpha = .65;
        const recoil = hit && !options.reduced ? Math.sin(impactAge / 36) * Math.exp(-impactAge / 100) * 5 : 0;
        player.texture = playerFrames[hit && impactAge < 190 ? 6 : 0]; player.position.set(playerX + recoil, playerY); player.scale.set(-playerScale, playerScale);
        player.tint = options.light && hit && impactAge < 90 ? 0xffefc9 : 0xffffff;
        playerReflection.texture = player.texture; playerReflection.position.set(playerX, playerY + 1); playerReflection.scale.set(-playerScale, -playerScale * .28);
        groundLight.position.set(hit ? playerX : x, hit ? playerY : floor); groundLight.width = scale * 400; groundLight.height = scale * 70;
        groundLight.alpha = options.light ? hit ? Math.exp(-impactAge / 160) * .6 : pose.light * .23 : 0;
        const tip = knightSwordTip(pose), socket = { x: x + tip.x * scale, y: y + tip.y * scale };
        chargeLight.position.set(socket.x, socket.y); chargeLight.width = chargeLight.height = scale * 130;
        chargeLight.alpha = options.light && spec && age < spec.release ? Math.sin(age / spec.release * Math.PI) * .85 : 0;
        for (const sprite of pool) sprite.visible = false;
        if (cast && spec && age >= spec.release) {
          const source = knightReleaseSocket(layout, skill!, cast.start, options.reduced || options.mode === 'frames');
          const base = getTidalLayout(width, height, true);
          const effectLayout = { ...base, direction: -1,
            source: { ...base.source, cx: source.x, cy: source.y, size: scale * 300 },
            target: { ...base.target, cx: playerX, cy: playerY - playerScale * 142, size: layout.targetSize } };
          const clock: BattleEffectClock = { lastAt: time, paused: false, flightAge: age - spec.release, contactAge: Math.max(0, impactAge),
            effect: { type: 'light', lvl: 13, idx: 0, skillId: spec.skillId, flightMs: spec.flight,
              ...(hit || impactAge >= 500 ? { impact: { outcome: 'hit' as const, at: cast.start + spec.release + spec.flight } } : {}) } };
          const tiles = atlases.get(skill!)!; let cursor = 0;
          const put: PlacePigment = (tile, px, py, w, h, rotation = 0, alpha = 1, flip = 1, additive = false) => {
            if (cursor >= pool.length || alpha < .001) return;
            const s = pool[cursor++]; s.visible = true; s.texture = tiles[tile]; s.position.set(px, py);
            s.width = w; s.height = h; s.scale.x = Math.abs(s.scale.x) * flip; s.rotation = rotation;
            s.alpha = Math.min(1, Math.max(0, alpha)); s.blendMode = additive ? 'add' : 'normal';
          };
          drawChoreographedSkill(clock, effectLayout, put);
          // Drawings change angle at release; sample that pose's actual blade tip, never the recovering arm.
          if (skill === 'cut' && impactAge < 0) {
            const p = Math.min(1, (age - spec.release) / spec.flight), eased = p * p * (3 - 2 * p);
            const dx = effectLayout.target.cx - source.x, dy = effectLayout.target.cy - source.y;
            put(0, source.x + dx * eased, source.y + dy * eased, scale * 140, scale * 190, Math.atan2(dy, dx) + Math.PI / 2, .88, -1);
          }
        }
        mist.forEach((s, i) => {
          const seed = tidalSeed(i + 71), drift = options.reduced ? 0 : Math.sin(time / 3300 + i) * width * .025;
          const px = width * (.08 + seed * .84) + drift, near = Math.exp(-Math.abs(px - playerX) / (width * .16));
          const dispersion = hit ? (1 - Math.exp(-impactAge / 110)) * Math.exp(-impactAge / 600) * near : 0;
          s.position.set(px + (px < playerX ? -1 : 1) * dispersion * width * .13, floor + 15 + i % 3 * 11);
          s.width = width * (.13 + seed * .12); s.height = height * .04; s.alpha = .1 * (1 - dispersion);
        });
        motes.forEach((s, i) => {
          const phase = options.reduced ? i / motes.length : (time / 4200 + i / motes.length) % 1;
          s.position.set(x + Math.sin(i * 2.4 + phase) * scale * 290, floor - phase * scale * 440);
          s.width = s.height = (2 + i % 3) * Math.max(.7, scale); s.alpha = options.light ? Math.sin(phase * Math.PI) * .65 : 0;
        });
        app.render();
      },
      destroy() {
        if (disposed) return;
        dispose();
      },
    };
  } catch (error) { dispose(); throw error; }
}
