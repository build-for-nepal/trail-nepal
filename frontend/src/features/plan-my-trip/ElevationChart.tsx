import type { ElevationByDay } from './editorModel';

const metres = (value: number) => `${value.toLocaleString('en-US')} m`;

/** One bar per trip day. Shown only when every trip day has a figure. */
export function ElevationChart({
  points,
  selectedDay,
}: {
  points: ElevationByDay[];
  selectedDay: number;
}) {
  const highest = Math.max(...points.map((point) => point.meters));
  return (
    <figure className="rounded-panel border border-line-subtle bg-surface p-5">
      <figcaption className="font-fraunces text-h3 text-ink">
        Altitude listed, by day
      </figcaption>
      <ul className="mt-3 flex h-36 items-end gap-0.5">
        {points.map((point) => (
          <li
            key={point.day}
            title={`Day ${point.day}: altitude listed ${metres(point.meters)}`}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
          >
            <span
              aria-hidden
              className={
                point.day === selectedDay
                  ? 'w-full max-w-8 rounded-t bg-[#1f3a63]'
                  : 'w-full max-w-8 rounded-t bg-[#376bb6]'
              }
              // Height is computed from the data.
              style={{ height: `${(point.meters / highest) * 100}%` }}
            />
            <span aria-hidden className="text-caption text-ink-muted">
              {point.day}
            </span>
            <span className="sr-only">
              Day {point.day}: altitude listed {metres(point.meters)}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
