# Battlefield Resonance

Ten encounter-owned fields: the four main bosses and six mathematical knights/demons.
Ordinary monsters retain existing weather. Blue Butterfly is not part of this set.

| Encounter | Ambient motif | Counter elements | Benefit |
| --- | --- | --- | --- |
| Dark Dragon King | Eclipse halo, violet mist | Light / Fire | Power |
| Abyss Hydra | Low marsh tide, teal haze | Water / Grass | Heal |
| One-winged Dragon | Crosswind, distant thunder threads | Electric / Steel | Power |
| Heavencloud Sword God | Slant blade lights, cloud ribbons | Ice / Steel | Power |
| Limit Knight | Integral curves, gold motes | Light / Grass | Heal |
| Topology Knight | Infinite orbits, cyan glints | Steel / Electric | Power |
| Algebra Knight | Refracting matrix lattice | Light / Dark | Power |
| Divergence Demon | Divergent heat trails, embers | Water / Ice | Power |
| Manifold Demon | Folded loops, green undertow | Light / Grass | Heal |
| Nullity Demon | Hollow cube grids, sinking points | Electric / Steel | Power |

## Rules

- Every third enemy action opens a resonance window until the next enemy action.
  Bosses use `bossTurn`; guardians use `enemySkillState.main.turn`.
  Waiting, pausing, switching allies, and rendering cannot advance these counters.
- A landed selected counter-element hit gets +6% direct damage, capped at +3,
  or heals the physical attacker by 2 HP, capped by missing HP.
- Other selected hits lose 6% direct damage, capped at -3 and never below 1.
  The basic move always avoids this penalty; if it is sealed, move index 1 is the shelter.
- Matching counter elements take precedence over shelter. A matching basic move can earn a benefit.
  Either element of a dual-type move qualifies, without doubling the benefit.
- No additional HP drain, question-time reduction, status stacks, random rolls or damage instances.
- No field in PvP. Reserve enemies do not add a second field. Assist attacks, misses,
  wrong answers, DoT and secondary shatter damage never trigger/amplify resonance.
- Field healing and grass healing settle once before charge retaliation, including batched React state.
- Boss phase increases visual intensity only, never the mechanical cap.

## Rendering

One Canvas2D layer behind all actor slots, replacing ordinary DOM weather for these encounters.
The motif and soft pigment stamp are built once per effect setup. No per-frame React state,
filter blur, WebGL context, texture download or new image asset.
18 motes below 500 CSS px, otherwise 26; at most 24 draws per second, DPR capped at 2.
Pause, hidden document and offscreen canvas stop scheduling frames. Low-FX and reduced-motion
retain a static field. Resize/visibility listeners, observers and rAF are removed on cleanup.

## Review

`?visual=guardians` exposes calm/resonance previews for the six guardians.
The ignored local `release/signature-skills-qa.html` page provides all ten encounters,
turn counters, pause/low-FX controls, a multi-size catalog audit and CPU submission sampling.
Browser sampling on a Mac is not a physical iPhone GPU benchmark.
