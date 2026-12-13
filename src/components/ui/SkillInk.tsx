import { SKILL_COLUMNS, SKILL_ROWS, SKILL_SHEET, skillCell, useSkillSheet } from '../effects/skillArtwork.ts';

export function SkillInk({ id, fallback }: { id?: string; fallback?: string }) {
  const image = useSkillSheet();
  const cell = skillCell(id);
  if (!image || cell === undefined) return fallback ?? null;
  return <span aria-hidden="true" className="skill-ink" data-paint={id} style={{
    display: 'inline-block', width: 'var(--ink-size,1.42em)', height: 'var(--ink-size,1.42em)', verticalAlign: 'middle',
    backgroundImage: `url("${SKILL_SHEET}")`, backgroundRepeat: 'no-repeat',
    backgroundSize: `${SKILL_COLUMNS * 100}% ${SKILL_ROWS * 100}%`,
    backgroundPosition: `${cell % SKILL_COLUMNS * 100 / (SKILL_COLUMNS - 1)}% ${Math.floor(cell / SKILL_COLUMNS) * 100 / (SKILL_ROWS - 1)}%`,
  }} />;
}
