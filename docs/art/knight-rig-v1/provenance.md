# Limit Knight Parts v1

- Tool: built-in image generation, transparent background enabled.
- Reference: `docs/art/guardians-v1/limit_knight-separated.png`.
- Saved asset: `public/sprites/rigs/limit-knight-parts-v1.png`.
- Actual size: 1774 x 887, RGBA PNG, 1,260,909 bytes.
- Parts: core, left/right wing, cape, sword upper arm, sword forearm and blade,
  shield arm, halo. Original whole-pose art remains unchanged.
- Processing: file copied without pixel edits; frame rectangles, pivot points,
  joint overlap and cape deformation are applied at runtime.
- Known limitation: core includes side cloth/pauldron stubs. Overlapping joints
  are covered by the matching arm layers. This is a cutout trial, not a fully
  re-authored anatomical rig or a commissioned hand-painted asset.

## Generation Prompt

Use case: identity-preserve. Production asset for a 2D hand-painted fantasy game
CUTOUT SKELETAL RIG. The reference is the existing Limit Wing Knight; preserve
its silver-white armor, navy cloth, restrained golden trim, black faceless
helmet, feather wings with silver infinity ornament, red helix around its
silver sword, and white gold shield with tiny calculus glyphs. NOT pixel art,
not plastic 3D. Make ONE landscape 2048x1024 transparent PNG parts atlas,
exactly FOUR columns by TWO rows of equal square cells, no borders, no labels.
This is NOT an animation sprite sheet: each cell contains ONE DISCONNECTED
PART for recombination, NO assembled character anywhere. Paint missing
overlapping joint areas fully, with natural rounded covered joint ends.
Soft detailed brushwork with sharp clean silhouettes; no environmental
lighting or shadows baked outside parts. Each part centered in its cell with
at least 10% transparent margin.

Row 1 cell 1: the CORE body only, faceless helmet, chest armor, belt, narrow
front navy tabard, legs and boots in a hovering neutral pose, front
three-quarter view, NO arms, no sword, no shield, no wings, no halo, no back
cape. Row 1 cell 2: ONE viewer-left feather WING only with navy inner feathers
and infinity ornament, root at lower-right, feathers swept to upper-left.
Row 1 cell 3: ONE viewer-right WING only, root at lower-left, feathers swept
to upper-right, counterpart to cell 2. Row 1 cell 4: ONE back CAPE only, navy
fabric with gold edging, narrow top collar widening toward softly parted
flowing lower hem, no body.

Row 2 cell 1: ONE SWORD UPPER ARM only, silver-gold rounded pauldron and short
upper arm extending down-left, no hand or weapon, include rounded shoulder
and elbow overlap surfaces. Row 2 cell 2: ONE SWORD FOREARM + GAUNTLET + ENTIRE
SWORD as a single connected part, elbow at upper-right, gauntlet at center-right
gripping ornate gold hilt, long silver blade with red double helix directed
diagonally down-left, include complete blade tip and rounded elbow. Row 2
cell 3: ONE SHIELD ARM + WHITE GOLD SHIELD, arm behind shield with shoulder
connector at upper-left, shield pointed down, same shield as reference with
tiny limit-calculus symbols. Row 2 cell 4: ONE slender golden HALO ellipse
only, edge-on luminous gold ring with transparent center, NO disc or halo
background, no head. Consistent painted lighting from upper-left on ALL
pieces. Genuine transparent background, no checkerboard, NO full figures,
no floor, no scattered particles, no text captions, no layout borders, no
watermark. This must be a practical eight-part animation rig atlas, not
concept illustration.
