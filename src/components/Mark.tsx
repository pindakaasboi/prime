// The Prime mark: 24 ticks, one missing in the top-right quarter (1 of 6 = 17%).
const TICKS = 24;
const MISSING = 3;

export function Mark({ size = 24, title }: { size?: number; title?: string }) {
  const ticks = [];
  for (let i = 0; i < TICKS; i++) {
    if (i === MISSING) continue;
    ticks.push(
      <rect key={i} x={47.8} y={4} width={4.4} height={16} transform={`rotate(${(i * 360) / TICKS} 50 50)`} />,
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="currentColor"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {ticks}
    </svg>
  );
}
