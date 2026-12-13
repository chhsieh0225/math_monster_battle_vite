# Painted Battle Effects

The production battle now supports all 110 existing skill recipe IDs through one
PixiJS/WebGL canvas. This includes seven starter families, four boss families,
three knights, three demons, Blue Moon Butterfly and ordinary/evolved enemy skills.
The count includes catalog aliases, not 110 newly designed gameplay abilities.
Damage formulas, unlocks, saves, sounds and actor atlases are unchanged. The
remaining playable families now have authored release/contact/recovery timings.

## Visual Direction

- Authored silhouettes, mineral colors, ink edges, broken highlights and baked
  directional brush strokes combined with transparent painted artwork. No
  full-screen blur. Existing actor/background art stays at its original quality.
- The complete catalog uses dedicated presentations: 104 IDs use 27 material
  families and 29 choreographies; five IDs use the three signature families;
  water:2 uses its dedicated water renderer.
  The old nine-motion renderer remains only as a fallback for future recipes
  without a choreography, not for any current catalog entry.
- Individual recipe marks retain crosscuts, guardian symbols and skill identity.
  Mastery levels 1/3/5 add layers, secondary strikes and material fragments,
  rather than scaling actors or covering the whole battlefield.
- Tidal Impact retains its separate curling wave meshes and flowing water shader,
  sharing the same WebGL context with the other skills.
- General-skill ink/highlights adapt to sunlit, night and neutral scenes when the
  atlas is baked. The contact pose holds a readable peak before fading instead
  of immediately washing into the background. This adds no post-process pass.

## Integration And Safety

`BattleSkillEffect` is persistent for a mounted battle. The battle flow, not the
renderer, owns release, contact, damage and completion. An impact only starts on
`AttackEffectVm.impact`; misses never produce contact, blocks retain the SVG
shield feedback, and immediate support hits do not invent a travel phase.

Real measured source/target anchors retain co-op slot and reverse PvP ownership.
Effects follow diagonal positions and cap their footprint against the arena and
target. Canvas is inside `.battle-arena` at z-index 3, below actors (4/6) and HUDs
(10), including during camera shake. It clips before the answer panel. Actor
placement and scale are not changed by the effect renderer.

A cast chooses GPU or SVG at launch. Late warmup never replaces an in-flight SVG.
Low FX, reduced motion, unavailable WebGL and context loss use the existing SVG
renderer. Unknown future recipes continue to use the original presentation.
Pause freezes the clock. Hidden tabs stop RAF and catch up on return. Finished
and idle effects have no RAF loop. Unmount destroys GPU resources and listeners.

## Resource Budget

- One application, transparent canvas and disabled application ticker per battle.
- 48 reused sprites; pigment textures are capped at 24 MiB and four atlases.
  Current authored atlases are 2048x1024 RGBA (8 MiB each), so at most three fit.
  LRU eviction happens before upload and explicitly destroys textures. This
  excludes CPU canvas backing, mipmaps, framebuffers and browser overhead.
- Water adds one 1024x768 wave texture, one 64x64 drop texture, three meshes,
  42 sprites and three rings. It is allocated only when needed.
- Shader batch initialization and selected-player/telegraphed-enemy texture
  preparation happen before attacks where possible, during idle question time.
  Fallback keeps gameplay responsive if the renderer is not ready.
- Canvas follows device pixel ratio. No automatic art downsampling is introduced.
- `painted-skills`, `tidalRenderer` and `tidal-pixi` are dynamic chunks excluded
  from PWA shell precache. They runtime-cache on first use, not at title startup.
- The old Tidal comparison route (`?visual=tidal`) is development-only. It is not
  in the production menu or portable app. Local QA fixtures remain in ignored
  `release/`; automated test files are not imported by the production entry.

## Verification

TypeScript, lint, model/catalog tests and production build checks cover the
integration. Browser QA exercises the recipe catalog in both directions, contact,
miss/block, pause/idle, low-FX fallback, context loss and unmount. Narrow layouts
and large enemies are inspected in the actual BattleScreen component.

Production PvP rounds also resolved Forest Storm and Flame Eruption correctly;
the fire cast used one GPU canvas with no duplicate SVG and no console errors.
Idle and paused one-second samples recorded zero WebGL draws.

These checks are not an equal-workload FPS benchmark or physical iPhone thermal
validation. A stronger visual style is also not a replacement for newly drawn
actor poses: existing eight-pose character animation remains unchanged.

## Signature Polish: Eruption, Wolf Cuts, Heavenfall

- `fire:2` (the current localized move is Explosive Flame / 爆炎轟) now uses
  five authored curling silhouettes, a two-layer hot core, ground propagation,
  separating smoke and ascending embers. Normal-alpha compensated keyframe
  blending prevents the mid-frame opacity dip and blends the last flame into
  the first without a loop seam.
- `wolf:0/1/2` share a five-drawing steel sweep atlas, but retain single,
  parallel and delayed crossing cuts. The blades sweep rather than merely
  expanding a fixed cross. Secondary cuts and fragments are visual, not
  additional damage events.
- `boss_sword_god:3` parts clouds, accelerates a decorated central sword downward,
  adds subordinate blades with mastery, and finishes with grounded dust and
  fragments. The target and health bars remain above the entire effect layer.
- Actor art files are NOT redrawn. Existing eight-pose atlases now use dedicated
  windup/release/follow-through curves. The wolf's single/co-op body joins the
  36-percent contact clock; the strike drawing is ready at 30 percent to cover
  CSS startup latency. Enemy casts retain 500ms contact, PvP retains its
  original 400/320ms strike, support begins on its immediate hit. Physical slot
  ownership is captured before delayed callbacks.
- These three families use one 2048x1024 atlas each (eight 512px cells). The
  shared LRU now evicts BEFORE upload and caps total pigment texture storage at
  24 MiB and four atlases. Wolf variants share an atlas. Water/CPU backing/framebuffer
  memory is additional. No new canvas, filters, full-screen blur or reduced
  image resolution was introduced. At most 32 placements per signature frame
  fit the existing 48-sprite pool.
- Signature recoveries finish within 500ms, before the enemy/support 540ms
  clear. Misses/blocks emit no hit art. Low FX/reduced motion/context loss keep
  the existing SVG fallback; idle and paused effects do not run a render loop.

Local browser sampling (Mac, 390x464 arena, 90 warm draws per skill) measured
about 1.2-2.2ms atlas preparation and 0.30ms p95 CPU render submission. These
numbers exclude GPU completion and are NOT a physical iPhone FPS/thermal test.
The local `release/signature-skills-qa.html` fixture does not load or save a game
and is not included in the production app.

## Complete Catalog Polish

`skillChoreography.ts` explicitly lists the remaining 104 IDs, their material,
action and density. A coverage test checks that each current recipe has exactly
one presentation, with no generic fallthrough, unknown or duplicate entries.
The new implementation stays in three cohesive modules, rather than one file
per move: catalog, baked art, and pure timeline choreography.

- Four contour drawings per material/action use compensated alpha blending;
  remaining cells hold material fragments, ground wash, impact and recipe mark.
- Bubble membranes, branching electrical orbs, burning rock cores, veined
  leaves, thorned roots, reflective frost mirrors, fractured ice, faceted stone
  pillars and opening lotus petals replace the old single moving emblem.
- Scythes retain a parallel pair; crosscuts intersect on delayed beats. Frost
  claws cut rather than throwing whole crystals. Slime eruption rises upright.
  The mechanical dragon cannon has compressed blue pulses, not water waves.
- Drain spells circle the target, then return only after confirmed contact.
  Chains retain transparent apertures, prison bars form around the target,
  and nine-head constriction uses coiling serpent contours.
- The three knights retain calculus curves, woven topology rings and vector /
  matrix structures. Rifts open with torn edges, not generic crescent projectiles.
- Fallen blades, feathers, ice and meteors use a main strike and smaller angled
  satellites. Mastery increases formation/layer detail within the same footprint.
- Summon, sweep and channel actor curves supplement the three signature curves.
  Enemy/PvP follow-through survives clearing the late lunge via derived display
  state. It does not add a battle timer or overwrite an active hurt/defeat clip.
  Early player clips recover once; no second follow-through is restarted later.
- All new recovery effects finish within 500ms, below the enemy/support 540ms
  clear. A sampled worst-case new frame uses 29 of the fixed 48 placements.
- Authored art/motion stays together in the lazy `painted-skills` chunk, avoiding
  a circular dependency that previously pulled GPU work into `battle-effects`.
  No additional raster downloads, filters, canvases, lower image resolution or
  new runtime dependency was introduced in this polish pass.

Verification: typecheck, lint, 1,164 tests and production build pass. Browser QA
rendered all 101 IDs in both directions, inspected catalog contact sheets and
flight/late samples, checked 320px/390px battle containers, actual early strike
poses, incoming actor recovery, co-op slot ownership, misses, blocks, low-FX and
WebGL-loss fallback. Idle and paused samples recorded zero GPU draws in one
second. Dedicated browser viewport checks also confirmed innerWidth 320/390
with heights 568/844. These are browser layout checks, not physical phone tests.

Eight warm-render samples on Mac (390x464 arena, DPR 2, 90 frames per skill) had
CPU draw-submit p95 of 0.30-0.50ms and atlas preparation of 1.1-4.7ms. Those exclude
GPU completion and physical iPhone thermal behavior. The final look is authored
vector/pigment-style effects over existing art, not newly hand-painted actor
frames, and automated coverage does not certify subjective AAA art quality.

## Electric Family Refinement

The little electric beast and both evolutions previously fired badge-like
orbs, flat upright bolt polygons and literal metal chain rings. Electric
presentations now use four baked branching filament contours, a small charged
orb, a caster-to-target discharge, staggered thunder strikes and interlacing
electrical restraints. The existing spectral-chain monster retains metal links.
All four player electric skills use the grounded channel body curve instead of
the summon hop or sweeping lunge; battle contact and damage clocks are unchanged.

- Orb scale follows the physical caster as well as the arena. Its travel no
  longer races behind the enemy early, leaving the flight unreadable.
- Filaments have fixed endpoints and split across shallow landscape arenas.
  Uneven after-strikes fade individually rather than standing as a bolt fence.
- Ivory cores, warm halos and local floor light are baked into the existing
  atlas. Electrical casts use CSS screen blending behind the actor layer; no
  full-screen flash, additional canvas, per-frame blur filter or new download.
  This remains 2D light compositing, not dynamic 3D surface lighting.
- The 2048x1024 atlas size, 24 MiB pigment cache and 48-sprite pool are unchanged.
  A four-millisecond-step sample of all four moves, both directions and five
  arena sizes peaked at 42 placements (including zero-alpha transition slots).

Verification: typecheck, zero-warning lint, 1,167 tests and production build.
Browser inspection covered all three actor forms, all four electric moves,
390px and 320px viewports, light/rock and dark/boss scenes. Misses and blocks
disabled painted contact, and idle/paused samples each recorded zero GPU draws
over one second. Warm draw submission p95 was 0.30ms for each electric move on
Mac; preparation measured 0.5-0.9ms. These CPU measurements exclude GPU completion
and compositor work, and are not physical iPhone performance measurements.

## Sequential Fire Meteors

`fire:3` and `monster:fire_rain` now have independent falling, contact and ember
phases. The first impact follows the real battle hit; subsequent visual impacts
arrive 92ms apart. Mastery tiers show three, four or five meteors. Each impact
has its own fade, so the final meteor is not dimmed by the first impact's age.
All recovery ends by 500ms without changing damage, actor motion or battle timers.
Other fire moves, stone meteors, lightning, water and grass remain unchanged.

Four flame contours surround a stable charred rock with molten seams. Warm
halos, ivory cracks, small impact flames and local floor light are baked into
the existing eight-cell atlas. Normal blending preserves the dark rock; no
full-canvas screen blend, runtime blur, extra texture download or new canvas.
The leading edge is anchored to each landing point, with bounded lateral spread
and top clearance. Actors and HUDs retain their higher drawing layers.

Verification: typecheck, zero-warning lint, 1,170 tests and production build.
Dense timeline checks stay at or below 20 placements within the existing pool
of 48. Browser inspection covered 320px/390px CSS viewports, outgoing/incoming
casts, light/rock and dark/boss scenes, miss/block and low-FX fallback. Idle and
paused samples each recorded zero GPU draws over one second. Two Mac warm-render
samples (90 frames, 390x464 arena) measured CPU submit p95 of 0.40-0.50ms and
atlas preparation of 2.0-5.9ms. These exclude GPU completion/compositing and do
not establish physical iPhone FPS or thermal performance.

## Steel And Blade Material Audit

Eleven steel-family moves and three physical sword-god presentations now have
explicit metal finishes, independent of the shared pigment or damage type:

| Family | Recipe IDs | Refinement |
| --- | --- | --- |
| Steel wolf, all forms | `wolf:0/1/2/3` | Reflective single, parallel and crossing cuts; bright sword-field edges |
| Steel slime and evolved form | `monster:slime_shard`, `monster:slime_forge` | Metal splinters and forged facets instead of ordinary rock surfaces |
| Iron dragon and evolved form | `monster:dragon`, `monster:dragon_cannon` | Titanium claw rims, mechanical pressure rings and a flowing bright core |
| Topology knight | `topology_knight:0/1/2` | Twisted metal slash, open linked bands and three interlocking orbital rings |
| Sword god | `boss_sword_god:0/1/3` | Silver blade faces, warm gilded edge light and metal contact sparks |

Dark steel planes, moving reflection bands, brushed grain and narrow ivory edge
light are baked into the existing atlases. Contact sparks replace solid star
bursts. Normal-alpha compositing retains the dark metal; no screen-wide white
wash, runtime blur/filter, new texture download or extra canvas. Actor art and
background files are unchanged. Candy crystal, ice, dream threads, ordinary
stone and the sword god's light rift deliberately keep their own materials.

Titanium claws extend slightly toward the attacking side so they remain visible
outside a large target silhouette. Cloud Sword Orbit uses four to six swords
around the target rather than immediately shrinking behind its centre. Infinite
Orbit uses three open metal rings instead of eight small repeated knot clusters.
Physical target slots, damage, hit clocks and the 500ms recovery limit are unchanged.

Verification: typecheck, zero-warning lint, 1,172 tests and production build.
Four-millisecond timeline sampling across all 14 moves, four arenas, both
directions and three mastery tiers peaked at 30 placements in the existing
48-sprite pool. The 2048x1024 atlas size and 24 MiB pigment cache remain unchanged.
All 14 presentations were inspected in the actual BattleScreen QA fixture,
including 320px/390px CSS viewports, steel/rock/heaven and dark-boss backgrounds.
Warm CPU draw-submit p95 measured 0.20-0.50ms over 90 frames per move on Mac;
uncached atlas preparation measured 1.1-5.3ms (wolf slashes reuse their atlas).
These measurements exclude GPU completion/compositing and physical phone thermal
behavior. This is authored 2D material compositing, not dynamic 3D metal lighting.

## Clear Ice Material Refinement

The ice tiger's three standard moves now use a dedicated clear-ice atlas painter:

- `tiger:0`: a thick faceted ice projectile, small mastery satellites, trapped
  fractures and bright edge reflections. The solid projectile breaks on the real hit.
- `tiger:1`: two or three beveled ice mirrors that travel from the caster, fan out,
  turn edge-on and shatter. No eight-badge orbit or opaque central face.
- `tiger:2`: three broad, chipped ice claws with 29ms staggered contacts, moving
  edge glints, fine fracture lines and tumbling translucent debris.
- `tiger:3`: the advanced icefall reuses the same clear-ice material on long prisms.

The broad face has low-alpha blue/cyan facets, while bevels carry stronger tint,
thin shadow/refraction lines, frost at chipped corners and cold-white highlights.
Four stable contour frames move the reflection rather than morphing the ice's
outline. This is authored 2D translucency, not a screen-reading refraction shader.
The background shows through; there is no full-screen white or blue veil. Atlas
glow is baked once, with normal-alpha compositing and no runtime blur/filter.
Existing actor clips, physical source/target anchors, hit timing, damage, layer
order, full DPR and the 500ms recovery limit are unchanged.

Verification: typecheck, zero-warning lint, 1,174 tests and production build passed.
Dense 4ms sampling across four arenas, both directions and all three mastery tiers
peaked at 23 placements in the existing 48-sprite pool. The eight-tile atlas and
24 MiB texture cache are unchanged. Mac warm CPU draw-submit p95 was 0.30-0.70ms
over 90 frames per move; uncached atlas preparation was 1.0-3.8ms. These are not
GPU completion times or physical iPhone frame-rate/thermal measurements.

## Lion Solar Material Refinement

The four lion moves now have a scoped `solar` pigment rather than borrowing
ordinary claws, moon crescents and fireballs. A single family module contains the
eight-tile atlas art and its matching choreography; other light/dark families
retain their own materials.

- `lion:0`: three staggered pearl-white pounce cuts with champagne edges and
  translucent trailing pigment. Mastery increases their breadth, not screen flash.
- `lion:1`: expanding open pressure fronts leave the physical caster's mouth.
  Their planes follow the attack direction, including reverse and diagonal casts.
- `lion:2`: a lion-profile solar-flame hunt with ivory core, translucent streaming
  mane and a brief crowned-lion impression on contact; no orange fireball.
- `lion:3`: a dark-edged eclipse corona and radiant mane, with a clear centre and
  viewport-safe bounds. The move retains its dark/light gameplay identity.

Uneven light bands, sparse rays, cool pearl accents, fine brush lines and baked
local glow distinguish this material from electric arcs and ice facets. Damage,
actor animation clocks and render-layer order are unchanged. Misses and blocks
do not emit contact rays. All effects expire within the existing 500ms recovery.
No new image downloads, canvas, runtime bloom or lower-resolution rendering.

Verification: typecheck, zero-warning lint, 1,177 tests and production build passed.
Dense 4ms timeline sampling of all four moves, four arenas, both directions and
all mastery tiers peaked at 21 placements out of the existing 48-sprite pool.
The eight-tile atlas and 24 MiB texture cache are unchanged. Mac CPU draw-submit
p95 was 0.30ms over 90 warm frames per move; preparation took 0.6-1.9ms. These
measurements exclude GPU completion and are not physical iPhone FPS measurements.
Visual checks include all four moves, small/final lion forms, dark and bright
heaven scenes, narrow 320px and normal layouts, outgoing and incoming attacks.

## Tactical contact art

`public/sprites/effects/tactics-v1.webp` is a transparent 1296 x 648 sheet. Each
432 x 216 cell is shown at the actor's registered ground line. Rows: roots,
frost, tide; solar, steel, embers; static, shadow ward, shed leaves. The roots
share a single image across complementary back and ankle clips; only the
foreground braid draws above the enemy. Contact spans in `spriteAnimationAssets`
come from cell 0 (alpha >= 140 in rows 330..367), not the rear-foot rig pivots.
Recheck spans when replacing artwork. Do not sample pixels during play.

The active question charges the physical caster. Persistent layers read combat
state; the contact snapshot on the existing attack effect describes what was
actually spent. Only a damaging counter can start the Pixi return stroke. Its
two 320 x 320 textures share the existing renderer and pause clock, not the
skill LRU. Low performance and reduced motion keep the still illustrations
without requiring WebGL. No additional damage or turn timers.

<details>
<summary>Art direction and generation prompts (built-in image_gen, transparent background)</summary>

The first source references the player-grass0 and player-grass2 portraits. The
second is a new sheet and the third references the second. Keep the original
order, split each sheet into four cells, soften the outermost edges for texture
sampling, and export as WebP (quality 95 with alpha).

**Source 1**

Create one exquisite, professionally hand-painted transparent sprite of a parasitic root snare for a 2D fantasy monster battle game, landscape 2:1 aspect ratio. The attached tiny green dragon character sprites are references ONLY for linework, palette, brushwork, how its tail leaves taper and the thorny bark on its horns, and the fine hand-painted 16-bit JRPG style. DO NOT DRAW ANY DRAGONS, CHARACTERS OR ANIMALS. Draw only the standalone spell effect as a CUTOUT ON TRANSPARENT ALPHA for compositing around an enemy's ankles. NO mock-up, no background, no ground surface, NO platform, no text.

Art direction: a very low, wide, ASYMMETRIC silhouette with a large completely empty open central space. It is a living wild tangle of twisting woody briar roots, rooted to the ground, gripping from both sides like a trap. One taller sinewy twisting woody stem with a few small hooked ivory thorns emerges on the LEFT and curls inward, a shorter cluster springs up on the RIGHT. Two low irregularly INTERTWINED horizontal tendrils with ochre longitudinal bark striations and bright olive moss accents weave sinuously across the extreme BOTTOM only, forming a LOW scraggly foreground braid, with several wispy tapering forked rootlets. In the middle three-fifths of the width, leave the top 82 percent of the canvas entirely EMPTY TRANSPARENT SPACE where a monster will later be placed. No arch over the top. Keep open top. On either side add a few small sharp lance-shaped pointed leaves with a deep malachite and jade shadow side and warm lime green sunlight along the upper edge, delicate midrib veins, and a restrained scattering of golden glowing pollen on tips. Distinct silhouette, intentional negative space, NOT a circular wreath, NOT a decorative frame, NOT a flat icon. Rich storybook gouache shading and crisp dark evergreen/brown ink outlines, layered hand-brushed details, beautifully irregular contour, sharp cel highlights, no heavy glow. Keep solid stems thick enough to read when the whole sprite is 128px wide. Entire artwork fully in frame including wisps, tightly framed with 4% transparent margin, only ONE connected growth, no shadows on a plane. True transparent background.

**Source 2**

Create a production-quality game art texture atlas: exactly FOUR very different HAND PAINTED fantasy elemental EFFECTS with real TRANSPARENT ALPHA, carefully laid out in a strict 2-column 2-row invisible grid. Landscape 2:1 overall canvas, each quadrant has aspect ratio 2:1. Think richly illustrated high-end storybook JRPG battle sprites painted with a fine gouache brush, detailed painterly dark outlines, shadowed hues and extremely bright highlights. These are environmental elements at the FEET of beasts, NOT characters or UI. Each effect forms its own wide low, slightly foreshortened patch at ground level. Leave the center upper two thirds of each patch OPEN and transparent for the creature. Asymmetry and taper. Precise required placement: each effect fills most of ITS quadrant, never crosses into another, CENTERED at x=25% or 75%, y=25% or 75%. A CLEAR TRANSPARENT MARGIN on all sides of each sprite and a clean empty transparent horizontal and vertical gutter separating them. Four separate illustrations, no drawn grid. Neither big floating objects nor icons.
TOP LEFT: Translucent glacial ICE CRYSTAL cluster spreading out of fine frost cracks across the ground. Several tilted jagged pale aqua icy prisms with sapphire refracted edges and crystal clear white specular faces rising on each outer edge, especially the right, leaving the middle empty. Thin airy cold mist and scattered snow dust, fine silver frost.
TOP RIGHT: a small swirling arc of TURQUOISE SEA WATER curling from left, dipping low in the middle and breaking at the right like a foamy tidal wave. Deep teal shadow, jade translucency, calligraphic ivory sea froth, detailed separated spray. No ice.
BOTTOM LEFT: divine GOLDEN LIGHT collecting on the ground, a pair of ethereal swept-up little clusters of pale golden lion mane feathers made from sunlight and wind, translucent pale honey wisps with just a few precise golden flecks of light, slightly taller left. No metal. Open airy centre.
BOTTOM RIGHT: SILVER STEEL battle spirit, three short brushed silver and blue-steel metallic crescent blade slivers sweeping up diagonally as if striking the ground, layered with thin hairline speed strokes, small flying hot gold sparks, bright blue-white razor edges. OPEN CENTER. No ring. No sun or spark icons. No swords, no hilts.
Absolutely no ground slab, no background, no borders or card badges, no checkerboard, no words, no text or symbols, no circles, no characters, no monster, no props, no watermarks. Fully isolated sprites with crisp silhouettes and delicate internal detail at game scale.

**Source 3**

Create a high-end JRPG effects atlas with real transparent alpha. Exactly FOUR separate fully isolated horizontal magical battle effects in four equal quadrants (2x2 invisible grid on a horizontal widescreen 2:1 image, each quadrant also 2:1). Transparent background. As if by the same master illustrator as the attached game effects sheet: same arrangement and footprint size, same quality of hand-painted Japanese storybook sprite art, nuanced dark strokes, very fine painterly texture, strong value contrast, highlights, vibrant richly shaded details. Replace ALL four sprites entirely; make four NEW unique effects. No ice, water, feathers, or metal. For each, the tactical effect wraps AROUND the base of an invisible monster, so the CENTER of each sprite MUST BE OPEN and transparent. Extremely low in middle, taller on ONE side, wisps and specks of light. No creature or text. Keep clean transparent gutters between all 4 effects. Precise layout:
TOP LEFT: burning ground, two small tongues of brilliant fire spring gold, vermilion, tiny low charred embers, calligraphic curling flames trailing irregular sparks and a wisp of smoke at sides. Taller on LEFT. Mostly flame not stone.
TOP RIGHT: a delicate network of jagged arcing golden electrical discharges with ivory bright cores jumping from both sides of a low arc of sparkling electric filaments. Forks dip toward the thin middle with pale amber halos at tips and a couple of glowing sparks. Lightning in the air not rock. Taller on RIGHT.
BOTTOM LEFT: dark dragon ward, scaly obsidian purple dragon scales, pointed, lit by exquisite violet glowing cracks and a trace of shadowy half-transparent ink smoke like black flames sweeping up from each edge of the ground. Tiny glints in the ink. Bright violet/sapphire glints, no circular outline, not a whole dragon nor any organ. Open center.
BOTTOM RIGHT: a subtle scatter of freshly plucked curling dark and lime green lanceolate leaves swept up from ground (five separated individually painted emerald leaves, some golden pollen, tiny fragments of warm brown bark and two ivory flower petals). Loose organic scattering NOT a wreath.
No backdrop or floor, no tiles or boxes, no characters, no solid circular rings, no generic icons. Do not crop any art, leave a clear transparent safety margin and keep each drawing wholly in its own quadrant. High resolution, sharp details and color, soft hand painted organic style.

</details>

## Skill paintings and actor recovery

`public/sprites/effects/skills-v1.webp` is one 1024 x 1280 RGBA sheet (5 MiB
decoded, 8 columns by 10 rows). The 80 cells are shared by 110 IDs via
`skillArtwork.ts`. All 44 playable slots have their own paintings. In-game
cards, enemy tells, answer prompts and the near-foot release use the same
mapping. The optional image loads at low priority. A missing sheet leaves
the previous icons and procedural paint available.

Many organic projectiles and fragments reuse the paintings in the four
contour cells of the existing 24 MiB Pixi texture cache. Shape-specific
effects (including lightning, ice, solar, tidal, guardian and signature
effects) retain their authored motion. No new WebGL context, permanent
game loop or combat timer. In the SVG fallback, a cropped image can
replace the existing shape. A texture prepared without art can be
replaced while warming, never on the next frame of a live cast.

A registered actor uses its own portrait on failure. The mounted sheet
must load with the correct dimensions; retry at 350 ms and 1800 ms after
each failure, then on reconnect or returning to the tab. A single clipped
image and the specular mask share the same step timing and cel indices.
The portrait, sheet and cast position use the same frame calibration.

Manual checks: 320 x 568 and 390 x 844 browser layouts, co-op, malformed
and missing images, and temporary HTTP 503 responses on both sides. All
65 sheet/portrait pairs decoded in the browser and a five-sample smoke
pass exercised all 110 skill IDs. This is not a physical-device benchmark.

<details>
<summary>Built-in image generation: common prompt plus five row specifications</summary>

Five separate transparent 4 x 4 PNGs, each 1254 x 1254. In order below:
cut at rounded quarter boundaries, inset 3 px per 128 px cell, feather
outer alpha to avoid neighboring texture bleed, attenuate the last set's
translucent haze and pack row-major into WebP at quality 95. For each
generation, prepend the common paragraph to that set's specification.

Create a new SQUARE 4 by 4 sprite sheet for a hand-painted JRPG. Exactly SIXTEEN different isolated beautiful, dynamic elemental attack brush strokes on true TRANSPARENT ALPHA. Invisible regular grid of FOUR ROWS AND FOUR COLUMNS of SQUARE CELLS. A single effect centered within each square. Each occupies 83 percent of its own square, leave clear transparent gutters between sprites. No overlap. No captions, letters, glyphs, frames, grid lines, borders, UI, opaque background, ground, checkerboard or cast shadows. No circles around sprites. No characters. NO extra objects.
Unified premium storybook fantasy game paint style. Delicately tapered fine gouache painting, sharp ink shadow edges, glowing highlights painted by hand; dynamic strong sweeping diagonal silhouettes with a few little flecks and strands trailing. A sense of motion from lower LEFT to upper RIGHT. Rich contrast, vivid luminous colors with tiny ivory-gold paint sparks, shadowed deep colored outlines, readable at small scale. No plastic, no flat clip art, no realism.

**Set 1**

TOP ROW left to right: (1) brilliant vermilion curling FIRE comet with golden core, (2) translucent turquoise curling sea WAVE with calligraphic ivory foam and spray, (3) single curved pointed fresh jade green LEAF blade with luminous yellow veins, trailing two tiny flying leaves, (4) forked golden LIGHTNING bolt with white center and glowing yellow arcs.
SECOND ROW: (1) a whorl of brilliant GOLDEN lion mane made of radiant warm sunlight and windswept wisps, (2) three curved SILVER metallic claw slashes sweeping up together with cobalt steel shadows and gleaming white razor edges, (3) a long translucent jagged ICE spear with a few little fragments, glacial cyan refraction, (4) black fire comet with amethyst edges, dark dragon scales and purple-black smoke trail.
THIRD ROW: (1) a heavy swishing curved woody bramble VINE whip with ivory thorns and a few green leaves, (2) a long jagged black OBSIDIAN thorn erupting with glowing PURPLE cracks, (3) a dripping swirling TOXIC POISON splash with a few little flying drops, magenta fuchsia and violet with green glimmers, (4) one divine silver white angel FEATHER with thin streaks of pale blue and gold.
BOTTOM ROW: (1) craggy amber granite ROCK meteor with floating rubble and hot orange cracks, (2) luminous ethereal lavender and rose fairy BUTTERFLY with iridescent wings and stardust, (3) bright slender ornate ivory-gold fantasy sword of light pointing diagonally up right, (4) swirling mint teal spectral ghost flame with blue shadows and whippy flowing trails.
IMPORTANT: exactly sixteen equal sized sprites, with transparent padding on ALL sides of each, all on same sheet.

**Set 2**

TOP ROW, ice magic, left to right: (1) a snow-white and sapphire frosty snowball orb studded with crystal needles, (2) single angled glacial ice MIRROR, translucent hexagonal sheet of glass refracting ultra pale icy rim light, white specular streak, (3) THREE diagonal sweeping curved icicle claw slashes together with a few chips, (4) a large watchful frosty blue tiger eye surrounded by a blizzard of ice.
SECOND ROW, lightning: (1) turbulent spherical ball of luminous electric sparks, (2) single concentrated golden lightning STRIKE reaching downward off a dark blue storm cloud, (3) three separate thin lightning bolts crashing down together, golden blinding light with purple undertones, (4) three jagged black iron links of a chain with glowing golden lightning wrapping around them.
THIRD ROW water: (1) one large turquoise shimmering iridescent water BUBBLE with three smaller droplets, (2) a long elegant glowing thin cerulean rushing wave crescent whiplash with spray, (3) a huge crashing turquoise wall of water with white froth, (4) a spiraling deep indigo swirling whirlpool funnel with sapphire blue highlights.
BOTTOM ROW fire and nature: (1) a billowing crescent streak of red and gold flame, (2) a volcanic explosion fire plume erupting upwards with lava sparks and smoke, (3) a red-hot glowing black lava meteor with amber-gold flames, tumbling diagonally down to the left, (4) a tornado formed out of forest green and bright yellow green leaves swirling in a helix.
IMPORTANT: exactly sixteen equal sized sprites, transparent padding on ALL sides, all on same sheet. No words or letters.

**Set 3**

TOP ROW silver steel magic, left to right: (1) A polished glinting split steel shield with a soaring silver wolf silhouette in profile, (2) ONE sweeping silver crescent slash, blue steel and pale glinting trailing lines, (3) two intersecting sharp icy blue steel slashes with gold sparks, (4) three shining silver blades pointing downwards raining down.
SECOND ROW sun lion magic of pale golden light: (1) three slashing golden luminous claw marks, (2) ROARING golden heavenly lion head in profile, (3) a blazing golden leaping lion silhouette made of divine ethereal fire, (4) eclipse of a black sun surrounded by brilliant corona of curling luminous golden flame, hot white rim.
THIRD ROW dark dragon magic: (1) Three obsidian claw marks with fiery indigo highlights, (2) a swirling black hole vortex inky black center with violet lightning around perimeter, (3) dragon head profile breathing black amethyst FIRE, (4) dark storm cloud with raging black lightning with white centers edged in purple.
BOTTOM ROW hydra venom magic: (1) curving pair of serpent fangs dripping viridian venom, (2) curling hazardous wave of iridescent toxic lime GREEN liquid, (3) a single vicious striking teal and purple cobra head with fangs, (4) three-headed hydra emerging from billowing teal and violet smoke.
IMPORTANT: exactly sixteen equal sized sprites, transparent padding on ALL sides. No borders. No words or letters.

**Set 4**

TOP ROW crimson dragon: (1) a fierce diagonal pair of red metallic dragon claw slashes, (2) large red and black dragon wing cutting through air, (3) a jet of intense scarlet and gold dragon fire roaring to the right, (4) three red hot flaming meteor feathers falling.
SECOND ROW sword god: (1) very sharp curved stroke of gleaming ivory-gold metal cutting through the air, (2) a floating array of FIVE golden blades forming an arc, (3) a brilliant diagonal space rift splitting through midnight blue space with molten gold edges, (4) one long bright ivory-gold divine celestial sword descending point down, trailing golden ribbons.
THIRD ROW mathematical angel knights LIGHT: (1) a gleaming long slender glowing ivory arrow with golden feathers, pointing diagonally downwards, (2) a twisting ribbon of pale gold and turquoise fluid metal interweaving in a luminous infinity knot, (3) translucent cyan crystal cube breaking into smaller glowing blue cubes with golden edges, (4) a bright crescent made of shimmering moonstone with cobalt blue undertones and blue stars.
BOTTOM ROW mathematical demons DARK: (1) volcanic blazing red jagged geometric shards diverging and exploding like a fan, (2) infinity knot of purple-black twisting obsidian blades, (3) dark fractured black cube breaking apart with red light glowing out from within, (4) translucent curved pink and lilac shard of faceted opal sugar candy, glowing pink glints.
IMPORTANT: exactly sixteen equal sized sprites, transparent padding on ALL sides. No words or letters, no borders.

**Set 5**

TOP ROW poison and shadow: (1) sickle slash of sharp segmented mantis blade oozing bright magenta venom, (2) blooming violet and magenta deadly lotus flower wafting toxic pink fumes, (3) a dark violet bat wing with hot pink rim light sweeping through smoky shadow, (4) twisting chain of four links made of cursed dark amethyst steel with silvery edges.
SECOND ROW storm, stone and dream: (1) two streaming blue-and-gold lightning feathers, (2) cluster of jagged pale violet rock crystals glowing inside with aquamarine light, (3) sparkling rose lavender flowing dream silk ribbon winding into a loose spiral with white stars, (4) a long pointed faceted lavender and pink shooting crystal star with an iridescent tail.
THIRD ROW: (1) bouncy lime green translucent slime ball with little jumping green droplets, (2) two sharp shards of silver steel meteorite leaping with sparks, (3) a puff of bright yellow lime magic mushroom spores with flying miniature toadstools, (4) a surging splash of glossy rich brown mud and flying lumps of earth.
BOTTOM ROW: (1) purple ghostly will-o-the-wisp lantern fire, wispy and ethereal, (2) a hot blue and silver mechanical energy blast with a striated bright plasma core, (3) a shot of spiraling red and white striped candy with a gold sparkle tail, (4) a fierce vivid SWALLOWTAIL butterfly with sparkling bright blue iridescent wings.
IMPORTANT: exactly sixteen equal sized sprites, transparent padding on ALL sides. No words or letters, no borders.

</details>
