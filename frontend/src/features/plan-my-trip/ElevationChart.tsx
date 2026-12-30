import type { ElevationByDay } from './editorModel';

const metres = (value: number) => value.toLocaleString('en-US');

/** Above this many days only the highest and lowest points are labelled. */
const LABEL_ALL_UP_TO = 6;

/** Enough points for a smooth line at the card's widest. */
const TRACK_POINTS = 240;

/**
 * The height along a route's track against distance, with one day shaded. It
 * stretches to the space it is given; its labels are HTML so they stay 12px.
 */
export function TrackChart({
  track,
  shaded,
  day,
}: {
  track: { d: number; e: number }[];
  /** The selected day's stretch, as indexes into the track. */
  shaded?: { from: number; to: number } | null;
  day?: number;
}) {
  const last = track.at(-1)!.d || 1;
  const elevations = track.map((point) => point.e);
  const floor = Math.floor(Math.min(...elevations) / 1000) * 1000;
  const top = Math.max(
    floor + 1000,
    Math.ceil(Math.max(...elevations) / 1000) * 1000,
  );
  const x = (d: number) => (d / last) * 100;
  const y = (e: number) => 100 - ((e - floor) / (top - floor)) * 100;
  const line = (from: number, to: number) => {
    const step = Math.max(1, Math.ceil(track.length / TRACK_POINTS));
    const points = track
      .slice(from, to + 1)
      .filter((_, i, all) => i % step === 0 || i === all.length - 1);
    return points
      .map(
        (p, i) => `${i ? 'L' : 'M'}${x(p.d).toFixed(2)} ${y(p.e).toFixed(2)}`,
      )
      .join(' ');
  };
  const every = Math.ceil((top - floor) / 4000) * 1000;
  const heights: number[] = [];
  for (let e = floor; e <= top; e += every) heights.push(e);
  const from = shaded ? x(track[shaded.from]!.d) : 0;
  const width = shaded ? x(track[shaded.to]!.d) - from : 0;

  return (
    <figure
      role="img"
      aria-label={`Elevation along the route, ${metres(Math.round(Math.max(...elevations)))} m at its highest${shaded && day ? `. Day ${day} is highlighted` : ''}.`}
    >
      <div className="flex gap-2">
        <div className="relative h-[72px] min-w-0 flex-1">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden
            className="block size-full overflow-visible"
          >
            {heights.map((e) => (
              <line
                key={e}
                x1="0"
                x2="100"
                y1={y(e)}
                y2={y(e)}
                strokeDasharray="4 5"
                vectorEffect="non-scaling-stroke"
                className="stroke-line-subtle"
              />
            ))}
            <path
              d={`${line(0, track.length - 1)} L100 100 L0 100 Z`}
              className="fill-tint"
            />
            {shaded && (
              <rect
                x={from}
                width={width}
                y="0"
                height="100"
                className="fill-action/15"
              />
            )}
            <path
              d={line(0, track.length - 1)}
              fill="none"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-action"
            />
            {shaded && (
              <path
                d={line(shaded.from, shaded.to)}
                fill="none"
                strokeWidth="4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-[#4d6609]"
              />
            )}
          </svg>
          {shaded && day !== undefined && (
            <span
              aria-hidden
              // Kept clear of the line: on top when the day is walked low.
              className={`absolute -translate-x-1/2 text-xs font-semibold whitespace-nowrap text-[#4d6609] ${
                y(track[shaded.from]!.e) > 50 ? 'top-0' : 'bottom-0.5'
              }`}
              // Placed from the data, so only known while the page runs.
              style={{
                left: `${Math.min(92, Math.max(8, from + width / 2))}%`,
              }}
            >
              Day {day}
            </span>
          )}
        </div>
        <div aria-hidden className="relative h-[72px] w-[52px] shrink-0">
          {heights.map((e) => (
            <span
              key={e}
              className="absolute right-0 -translate-y-1/2 text-xs text-ink-muted"
              style={{ top: `${y(e)}%` }}
            >
              {metres(e)} m
            </span>
          ))}
        </div>
      </div>
      <div
        aria-hidden
        className="mt-1 mr-[60px] flex justify-between text-xs text-ink-muted"
      >
        {[0, 0.5, 1].map((part) => (
          <span key={part}>{(last * part).toFixed(part ? 1 : 0)} km</span>
        ))}
      </div>
    </figure>
  );
}

/**
 * The line of each trip day's listed altitude, on a trek's Overview (board B4).
 * Shown only when every trip day has a figure. It stretches like `TrackChart`,
 * so the labels are HTML here too.
 */
export function ElevationChart({ points }: { points: ElevationByDay[] }) {
  const values = points.map((point) => point.meters);
  const highest = Math.max(...values);
  const lowest = Math.min(...values);
  // In percent. The gaps at the sides and the top hold the labels.
  const x = (index: number) =>
    6 + (index * 88) / Math.max(1, points.length - 1);
  const y = (value: number) =>
    92 - ((value - lowest) / Math.max(1, highest - lowest)) * 68;
  const line = points
    .map((point, i) => `${i ? 'L' : 'M'}${x(i)} ${y(point.meters)}`)
    .join(' ');
  const labelled = (index: number) =>
    points.length <= LABEL_ALL_UP_TO ||
    index === values.indexOf(highest) ||
    index === values.indexOf(lowest);
  // Every day when they fit, else every second, third and so on.
  const step = Math.ceil(points.length / LABEL_ALL_UP_TO);

  return (
    <div
      role="img"
      aria-label={`Elevation by day: ${points
        .map((point) => `day ${point.day} ${metres(point.meters)} m`)
        .join(', ')}`}
      className="font-poppins text-xs"
    >
      <div className="relative h-[110px]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
          className="block size-full"
        >
          <path
            d={`${line} L${x(points.length - 1)} 100 L${x(0)} 100 Z`}
            className="fill-tint"
          />
          <path
            d={line}
            fill="none"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className="stroke-action"
          />
        </svg>
        {points.map((point, i) => (
          <span
            key={point.day}
            className="absolute size-[7px] -translate-1/2 rounded-full bg-action"
            // Placed from the data, so only known while the page runs.
            style={{ left: `${x(i)}%`, top: `${y(point.meters)}%` }}
          >
            {labelled(i) && (
              <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 text-ink">
                {metres(point.meters)}
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-[18px] text-ink-muted">
        {points.map(
          (point, i) =>
            i % step === 0 && (
              <span
                key={point.day}
                className="absolute -translate-x-1/2 whitespace-nowrap"
                style={{ left: `${x(i)}%` }}
              >
                Day {point.day}
              </span>
            ),
        )}
      </div>
    </div>
  );
}
