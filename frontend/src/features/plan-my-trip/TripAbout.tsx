import Image from 'next/image';

import type { Trek } from '@/types/trek';
import { AltitudeAdvice, EDITOR_ALTITUDE_LINE } from './AltitudeAdvice';
import { FactTiles } from './FactTiles';
import type { TripDetails } from './tripDetails';

const CARD = 'rounded-[12px] border border-line-subtle bg-surface px-5 py-4';
const HEADING = 'font-fraunces text-base font-semibold text-ink';

/** The Overview tab of one trip. A part with no data is left out. */
export function TripAbout({
  name,
  trail,
  details,
  highAltitude,
}: {
  name: string;
  trail?: Trek;
  details: TripDetails | null;
  highAltitude: boolean;
}) {
  const advice = highAltitude && <AltitudeAdvice text={EDITOR_ALTITUDE_LINE} />;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {trail?.imageUrl && (
        <div className="relative h-[200px] overflow-hidden rounded-[12px] sm:h-[280px]">
          <Image
            src={trail.imageUrl}
            alt={name}
            fill
            sizes="(min-width: 1280px) 700px, 100vw"
            className="object-cover"
          />
        </div>
      )}
      {details && (
        <>
          <div className={CARD}>
            <h2 className="sr-only">Summary</h2>
            {details.summary && (
              <p className="text-sm text-ink-muted">{details.summary}</p>
            )}
            <FactTiles
              className="mt-3.5 sm:grid-cols-4"
              facts={[
                [
                  'Length',
                  `${details.days} ${details.days === 1 ? 'day' : 'days'}`,
                ],
                ['Difficulty', details.difficulty],
                ['Max altitude', details.maxAltitude],
                ['Walking a day', details.walkingADay],
              ]}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {details.highlights.length > 0 && (
              <section className={CARD}>
                <h2 className={`${HEADING} mb-1.5`}>What you will see</h2>
                <ul className="text-sm text-ink">
                  {details.highlights.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            )}
            {details.route.length > 0 && (
              <section className={CARD}>
                <h2 className={`${HEADING} mb-1.5`}>Your route</h2>
                <ul className="text-sm break-words text-ink">
                  {details.route.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </>
      )}
      {advice}
    </div>
  );
}
