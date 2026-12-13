# Limit Knight: Original-Art Hybrid Trial

Open `?visual=knight-rig`, or Settings > Performance > Visual experiments.
This opt-in scene does not read or write saves or replace production battle actors.
React owns the controls; combat rules are unchanged.

## Original Drawings First

Both comparison modes now use the same original `limit-knight-v1.webp` eight-pose
atlas, pose registration, skill timing and lighting. The previous separately
generated cutout atlas is not loaded. Its historical source files remain intact.

- Hybrid: original pose drawings plus a 33 x 25 pose-space mesh. Two feather-root
  joints, delayed left/right cape weights and a small breathing region add
  secondary motion to idle, anticipation and recovery. Rigid root translation
  and a restrained lean provide weight shift.
- Pure eight-pose: identical drawings and timing without secondary deformation.
  This is a comparison within Pixi, not a DOM-versus-WebGL benchmark.
- Slash, follow-through and both hit drawings have zero vertex deformation.
  Existing side-view artwork supplies the angle change; a front view is never
  stretched into a side view. Different drawings switch at authored beats,
  without double-image dissolves or optical-flow-generated intermediates.
- Per-pose pelvis registration prevents unrelated atlas margins from moving the
  actor. Eight measured sword tips drive charge light; launch samples the exact
  release drawing once, rather than following the recovering character.
- The timeline pauses on an exact authored millisecond. A/B switching preserves
  that time, making silhouette, deformation and sword-socket review possible.
- Hit reaction can be previewed independently. Contact events are simulated in
  this scene; production integration still requires authoritative battle events.

This is a bounded custom pose-space skin, not a Spine/Live2D project. Original
flat artwork limits independent limb movement where body parts overlap. It does
not provide new angles, true 3D depth or a complete anatomical animation rig.
A future Spine production pass requires suitable layered artwork and verification
of the editor/runtime licensing. No commercial SDK was added in this iteration.

## Rendering And Budget

One WebGL context owns background, both actors, contact shadows, planar actor
reflections, local lighting, mist and the existing holy skill painter. Spell
geometry is behind actors so it does not hide their silhouettes.

- One manual RAF loop. Hidden documents freeze scene time; pause stops RAF.
- DPR capped at 2; one reused 768 x 768 RGBA actor render target feeds silhouette
  and compressed floor reflection. The original art atlas is shared by A/B.
- One 825-vertex skin, precomputed pose weights, reused vertex storage and scratch
  point. No new sprites, emitters, art texture or React update for every frame.
- Fixed 64 effect sprites, 12 mist sprites and 12 light motes.
- Three 2048 x 1024 skill atlases are pre-baked/uploaded before controls unlock.
- Trial JS/CSS remain lazy and excluded from initial PWA precaching.
- Context-loss/retry and resource disposal cannot modify game saves.
- Resize, mode changes or backgrounding cancel a benchmark, preventing mixed
  samples. Pause/resume does not advance the frozen animation clock.

## Acceptance And Measurements

The visible panel reports RAF intervals P50/P95/P99, CPU draw-submission time and
an RGBA texture-size estimate. These are NOT GPU completion time, total memory,
battery drain or temperature. Filter pools, framebuffers, decoded CPU images,
driver allocations and JS/native heaps are excluded from the texture estimate.
Exports explicitly document those limitations.

1. Compare both modes at identical viewport, DPR, lighting and reflection.
2. Warm up 5 seconds, then record 60 seconds or 3 minutes of all three skills.
3. Inspect idle, anticipation, release, follow-through, recovery and hurt via the
   timeline, including the narrow 320/390 CSS-pixel layouts.
4. On physical iPhone Safari, run 10 minutes at fixed brightness, note heat,
   battery drain and throttling, and inspect memory via Safari/Xcode Instruments.
5. Repeat entering/leaving, pause/resume, reduced motion, visibility and retry.

Do not expand to other characters based only on desktop results or phone-sized
browser windows. Physical-iPhone thermal and full-memory acceptance are pending.
