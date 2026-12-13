# Mathematical Demon Guardians

Three miniboss counterparts extend the existing guardian system. They are not
final bosses, do not use boss phase changes, and are excluded from random region
pools via `encounterOnly`. Existing angel encounters remain unchanged.

| Enemy | Counterpart | Identity | Battlefield | Trait |
| --- | --- | --- | --- | --- |
| Divergence Demon | Limit Knight | Calculus, integral scythe, ember wings | Divergence Furnace | Blaze: +50% attack below half health |
| Foldspace Demon | Topology Knight | Mobius halo, knotted ringblade | Mobius Cloister | Curse: existing chance to weaken the player's next attack |
| Nullspace Demon | Algebra Knight | Matrix shield, bracket cleaver, floating plate wings | Nullspace Court | Fortify: 25% damage reduction |

## Encounters

Find `dragon_claws`, `vanishing_road`, and `sea_stack` on the world map to unlock
the respective trials. In Crazy Dragon and Dark King expeditions, these trials
appear on displayed floors 6, 7, and 9. They take priority over generic third-lane
branches when a new route is planned; the two ordinary choices are unchanged.
Already saved third-lane choices are never replaced. A run planned before the
unlock may therefore require the next expedition to show all three trials.
The map journal exposes the requirements and clear counts.

Each enemy has three skills, unlocked at levels 1, 4, and 7. Names, cast clips,
effects, and damage use the existing guardian turn owner. Basic or super-effective
hits disrupt the announced skill. Ring/grid effects do not introduce additional
hidden stun or seal rules; behavioral differences come from the three traits.
Divergence Furnace uses the user-supplied `divergence-furnance-v1_music.mp4`
audio, remuxed without re-encoding to `musics/divergence-furnace-v1.m4a`.
Mobius Cloister likewise uses the supplied `mobius-cloister-v1.mp4` audio,
remuxed to `musics/mobius-cloister-v1.m4a`. Nullspace Court uses the supplied
`musics/The_Sovereign_Pit.mp3`, copied unchanged. These themes share the battle
preloader and looping player; ordinary steel arenas retain the ironclad track.

## Art And Rendering

- Three eight-pose atlases: idle, inhale, windup, strike, follow-through,
  recovery, hit recoil, and braced recovery. Pose order follows the existing
  roster pipeline.
- Three opaque WebP battle backgrounds with open foreground staging.
- Original generation sources and prompts: `docs/art/demons-v1/` and
  `scripts/demon-art-sources.json`.
- Reproduce alignment with `scripts/prepare-roster-atlases.py`, the source
  manifest, and `registration-demons-v1.json`; quality remains 92.
- Fixed union bounds and reviewed foot anchors avoid pose-dependent zoom and
  baseline jumps. Mobile size policy matches the angel minibosses.
- The nine skills use the existing bounded Pixi sprite pool, painted materials,
  choreography, SVG fallback, and idle preload path. No new renderer or ticker.
- Cinder, teal foldspace, and blue nullspace radiance is baked into the same
  eight tiles. Local additive light, drifting ground haze, and contact fragments
  stay inside the existing pool; no full-screen postprocessing or runtime blur.
- `?visual=guardians` is a development-only, no-save art review using the same
  `BattleSkillEffect` as production combat.

## Verification

Coverage includes source hashes, eight distinct poses, shipped assets, ranks,
random-pool exclusion, progression, disruption, music, late-route reachability,
preload plans, and preservation of previously saved routes. Existing geometry
and choreography tests cover all three new actors and their nine skills.
Browser checks use 320px/390px single and co-op battle layouts; these are not
physical iPhone performance measurements.
