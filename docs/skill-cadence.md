# Authored Skill Cadence

## Scope

32 moves now use distinct follow-up beats, rather than snapping a full formation
to the target on first contact. The 110-skill catalog is unchanged.

| Family | Timing after the first confirmed hit | Examples |
| --- | --- | --- |
| Falling formations | 86 ms between landings | Integral sword rain, heavenfall, ice rain, feather rain, lunar rain, stone rain |
| Alternating cuts | 108 ms (112 ms for crosses) | Differential blade, topology cut, demon cuts, venom cross |
| Wolf combinations | 92 / 112 ms | Double cut / crossing cut |
| Rising swords | 52 ms between blades | Wolf steel domain |
| Panels / cages | 62 ms between panels | Algebra matrix, nullity matrix, manifold cage, prison seal |
| Ground summons | 68 ms between eruptions | Roots, rock spires, serpent heads, demon flame vents |
| Signature flame eruption | 92 ms between plumes, 58 ms rise | Fire eruption |

Existing authored fire meteors, electric effects, solar effects and tidal impact
retain their own timing. Basic single cuts remain single cuts. Mastery increases
formation size only where the move supports it.

## Presentation Contract

- `getSkillBeat` is a pure presentation clock. A hit or critical impact from the
  battle flow starts the sequence. It cannot create damage, healing or hit events.
- Later projectiles can still be in flight after first contact. Each landing has
  its own fade and short ground-light response; the final strike is not dimmed by
  the first strike's fade.
- Rain alternates around the physical target. Cuts alternate direction. Swords
  rise from their individual ground anchors. Flame vents rise quickly, rather
  than slowly stretching into columns.
- Holy radiance follows the cadence. Mist stays near the floor; effects remain
  behind the characters. Guardian preview uses the same foreground ordering.
- Misses, blocks and expired casts produce no landed follow-ups. Pause uses the
  existing battle clock. All follow-ups settle by 500 ms after contact, before
  the enemy/support effect cleanup at 540 ms.

## Cost And Verification

No new atlases, contexts, filters, DOM particles, gameplay timers or dependencies.
The existing eight-tile atlases, 48-sprite pool and 24 MiB texture cache are reused.

Tests cover stagger boundaries, late-strike brightness, real-contact gating,
single-cut preservation, flame rise, both directions and dense diagonal co-op
timelines. The local `release/signature-skills-qa.html` preview has beat controls
and replay, full catalog rendering and render submission measurement. Browser
mobile viewports are not a substitute for a physical iPhone performance test.
