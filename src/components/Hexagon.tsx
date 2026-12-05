import { SKILLS, type Skill } from '../lib/skills';

const W = 340;
const H = 300;
const CX = W / 2;
const CY = H / 2 + 4;
const R = 96;

function point(i: number, r: number) {
  const a = ((-90 + i * 60) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
}

function ring(r: number) {
  return SKILLS.map((_, i) => point(i, r).join(',')).join(' ');
}

/** Skill hexagon: six axes, rings at 25/50/75/100, your shape in red. */
export function Hexagon({ scores }: { scores: Record<Skill, number> }) {
  const shape = SKILLS.map((s, i) => point(i, (R * Math.max(4, scores[s.id])) / 100).join(',')).join(' ');
  const summary = SKILLS.map((s) => `${s.label} ${scores[s.id]}`).join(', ');

  return (
    <svg class="hexagon" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Your skills: ${summary}`}>
      {[25, 50, 75, 100].map((p) => (
        <polygon key={p} class="hex-ring" points={ring((R * p) / 100)} />
      ))}
      {SKILLS.map((_, i) => {
        const [x, y] = point(i, R);
        return <line key={i} class="hex-axis" x1={CX} y1={CY} x2={x} y2={y} />;
      })}
      <polygon class="hex-shape" points={shape} />
      {SKILLS.map((s, i) => {
        const [x, y] = point(i, (R * Math.max(4, scores[s.id])) / 100);
        return <rect key={s.id} class="hex-dot" x={x - 3} y={y - 3} width={6} height={6} />;
      })}
      {SKILLS.map((s, i) => {
        const [x, y] = point(i, R + 26);
        const anchor = Math.abs(x - CX) < 4 ? 'middle' : x > CX ? 'start' : 'end';
        const dx = anchor === 'start' ? -6 : anchor === 'end' ? 6 : 0;
        return (
          <g key={s.id}>
            <text class="hex-label" x={x + dx} y={y - 2} text-anchor={anchor}>
              {s.label}
            </text>
            <text class="hex-score" x={x + dx} y={y + 16} text-anchor={anchor}>
              {scores[s.id]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
