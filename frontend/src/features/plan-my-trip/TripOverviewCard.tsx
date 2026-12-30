import { ArrowRight, Gauge, Mountain } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { altitudeValue, kindName } from './cardFacts';
import type { PlannedTrip } from './results';
import { dayRangeText } from './tripCards';

/** One trip on the all-trips screen. Anything the site does not hold is left out. */
export function TripOverviewCard({
  trip,
  onOpen,
}: {
  trip: PlannedTrip;
  onOpen: () => void;
}) {
  const { trail } = trip;
  const altitude = trail && altitudeValue(trail);
  const facts = [
    { icon: Gauge, text: trail?.difficulty },
    { icon: Mountain, text: altitude && `Max altitude ${altitude}` },
  ].filter((fact) => fact.text);
  return (
    <li className="flex break-inside-avoid flex-col gap-3.5 rounded-[12px] border border-line-subtle bg-surface p-3 sm:flex-row">
      {trail?.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- static export
        <img
          src={trail.imageUrl}
          alt={trip.name}
          className="h-40 w-full shrink-0 rounded-lg object-cover sm:h-[112px] sm:w-[150px]"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-[#5f7c0d]">
          {[trail && kindName(trail), dayRangeText(trip.firstDay, trip.lastDay)]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <h2 className="font-fraunces text-[17px] leading-6 font-semibold break-words text-ink">
          {trip.name}
        </h2>
        {trail?.description && (
          <p className="text-[13px] text-ink-muted">{trail.description}</p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {facts.map(({ icon: Icon, text }) => (
              <li
                key={text}
                className="flex items-center gap-1.5 text-xs text-ink-muted"
              >
                <Icon className="size-4 shrink-0 text-plan-faint" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
          <Button
            variant="quiet"
            size="md"
            className="h-9 px-1 font-semibold text-[#5f7c0d] underline-offset-2 hover:underline print:hidden"
            aria-label={`Open trip: ${trip.name}`}
            onClick={onOpen}
          >
            Open trip <ArrowRight aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}
