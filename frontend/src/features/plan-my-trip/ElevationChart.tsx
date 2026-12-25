import type { ElevationByDay } from './editorModel';

const metres = (value: number) => value.toLocaleString('en-US');

/** Drawn at this size in the 300px panel, so 12px text stays 12px. */
const WIDTH = 268;
const HEIGHT = 124;
const LEFT = 24;
const RIGHT = 246;
const TOP = 26;
const BOTTOM = 92;

/** Above this many days only the highest and lowest points are labelled. */
const LABEL_ALL_UP_TO = 6;

/**
 * The line of each trip day's listed altitude. Shown only when every trip day
 * has a figure.
 */
export function ElevationChart({
  points,
  selectedDay,
}: {
  points: ElevationByDay[];
  /** Drawn as a larger dot. */
  selectedDay?: number;
}) {
  const values = points.map((point) => point.meters);
  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  const x = (index: number) =>
    LEFT + (index * (RIGHT - LEFT)) / Math.max(1, points.length - 1);
  const y = (value: number) =>
    BOTTOM -
    ((value - lowest) / Math.max(1, highest - lowest)) * (BOTTOM - TOP);
  const line = points
    .map((point, i) => `${i ? 'L' : 'M'}${x(i)} ${y(point.meters)}`)
    .join(' ');
  const few = points.length <= LABEL_ALL_UP_TO;
  const labelled = (index: number) =>
    few ||
    index === values.indexOf(highest) ||
    index === values.indexOf(lowest);
  // Every day number when they fit, else every second, third and so on.
  const step = Math.ceil(points.length / 10);

  return (
    <figure className="rounded-[12px] border border-line-subtle pt-2.5 pb-1">
      <figcaption className="px-3 text-[13px] font-semibold text-ink">
        Elevation (m)
      </figcaption>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Elevation by day: ${points
          .map((point) => `day ${point.day} ${metres(point.meters)} m`)
          .join(', ')}`}
        className="mx-auto block w-full max-w-[300px] font-poppins text-[12px]"
      >
        <path
          d={`${line} L${x(points.length - 1)} 98 L${x(0)} 98 Z`}
          className="fill-tint"
        />
        <path
          d={line}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          className="stroke-action"
        />
        {points.map((point, i) => (
          <g key={point.day} textAnchor="middle">
            <circle
              cx={x(i)}
              cy={y(point.meters)}
              r={point.day === selectedDay ? 5 : 3}
              className="fill-action"
            />
            {labelled(i) && (
              <text x={x(i)} y={y(point.meters) - 9} className="fill-ink">
                {metres(point.meters)}
              </text>
            )}
            {i % step === 0 && (
              <text x={x(i)} y="116" className="fill-ink-muted">
                {point.day}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p className="px-3 text-center text-xs text-ink-muted">Day</p>
    </figure>
  );
}
