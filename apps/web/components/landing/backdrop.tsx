/* The drawings behind the landing page. All three come from the logo: the ring of ten people, the path from one shift
   to the next, and a rota with one shift lit up. They are decoration, so screen readers skip them. */

const TEN = Array.from({ length: 10 }, (_, i) => {
  const a = ((-54 + 36 * i) * Math.PI) / 180;
  return { x: +(100 + 80 * Math.cos(a)).toFixed(2), y: +(100 + 80 * Math.sin(a)).toFixed(2) };
});

/** Ten people in a ring, one on duty. It turns a little as the page scrolls. */
export const Ring = ({ at }: { at: string }) => (
  <svg className={`art ring ${at}`} viewBox="0 0 200 200" aria-hidden="true">
    {TEN.map((p, i) => (
      <circle key={i} className={i ? undefined : "on-duty"} cx={p.x} cy={p.y} r="17" />
    ))}
  </svg>
);

const PATHS = {
  down: "M-100 90C260 -20 420 520 800 420S1200 150 1540 300",
  up: "M1540 60C1240 40 1160 470 780 430S260 170 -100 380",
};

/** The path from one shift to the next, the full width of the screen. */
export const ShiftPath = ({ way }: { way: keyof typeof PATHS }) => (
  <svg className="art shift-path" viewBox="0 0 1440 540" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path d={PATHS[way]} />
    <path className="stitch" d={PATHS[way]} />
  </svg>
);

const SHIFTS = [
  [40, 170],
  [150, 210],
  [0, 130],
  [210, 190],
] as const;

/** A rota: four people's shifts, one of them on now. */
export const Shifts = () => (
  <svg className="art shifts" viewBox="0 0 440 200" aria-hidden="true">
    {SHIFTS.map(([x, w], i) => (
      <g key={x} className={i === 1 ? "on-duty" : undefined}>
        <circle cx={x + 18} cy={i * 52 + 20} r="18" />
        <rect x={x + 44} y={i * 52 + 2} width={w - 24} height="36" rx="18" />
      </g>
    ))}
  </svg>
);
