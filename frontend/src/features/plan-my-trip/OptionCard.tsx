import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Check, Minus, TriangleAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { trailHref } from '@/lib/trail';
import { TRAILS } from '@/static/trek';
import { criterionMissLine, missLines, whyLineIsFit } from './missCopy';
import { LOW_MATCH_LINE } from './peakuCopy';
import type { MatchCriterion, PlanOption, SegmentKind } from './types';

const TRAILS_BY_ID = new Map(TRAILS.map((trail) => [trail.id, trail]));

const CRITERION_LABELS: Record<string, string> = {
  season: 'Season',
  difficulty: 'Difficulty',
  interests: 'Interests',
  days: 'Days',
};

const EXTRA_LABELS: Partial<Record<SegmentKind, [string, string]>> = {
  arrival: ['arrival day', 'arrival days'],
  rest: ['rest day', 'rest days'],
  buffer: ['buffer day', 'buffer days'],
  transfer: ['travel day', 'travel days'],
  free: ['free day', 'free days'],
};

/** The static trip ids of an option's blocks, in order. */
export function optionTrailIds(option: PlanOption): string[] {
  return option.doc.segments.flatMap((segment) =>
    segment.kind === 'block' && segment.slug ? [segment.slug] : [],
  );
}

/** "1 rest day, 2 travel days" for the non-block segments of a plan. */
function extrasSummary(option: PlanOption): string {
  const counts = new Map<SegmentKind, number>();
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block') continue;
    counts.set(segment.kind, (counts.get(segment.kind) ?? 0) + 1);
  }
  return [...counts]
    .flatMap(([kind, count]) => {
      const label = EXTRA_LABELS[kind];
      return label ? [`${count} ${label[count === 1 ? 0 : 1]}`] : [];
    })
    .join(', ');
}

function dayLabel(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

function CriteriaBreakdown({
  option,
  criteria,
}: {
  option: PlanOption;
  criteria: MatchCriterion[];
}) {
  return (
    <div>
      <h4 className="text-body font-medium text-ink">How it matches</h4>
      <ul className="mt-2 space-y-3">
        {criteria.map((criterion) => {
          const percent = Math.round(criterion.score * 100);
          return (
            <li key={criterion.name}>
              <div className="flex items-center justify-between gap-3 text-caption text-ink">
                <span>
                  {CRITERION_LABELS[criterion.name] ?? criterion.name}
                </span>
                <span className="text-ink-muted">{percent}%</span>
              </div>
              <div
                role="meter"
                aria-label={CRITERION_LABELS[criterion.name] ?? criterion.name}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="mt-1 h-2 overflow-hidden rounded-full bg-page"
              >
                <div
                  className="h-full rounded-full bg-action"
                  style={{ width: `${percent}%` }}
                />
              </div>
              {criterion.misses.length > 0 && (
                <p className="mt-1 text-caption text-ink-muted">
                  {criterionMissLine(option, criterion)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * One ranked plan. The percentage and the criteria breakdown appear only for
 * live results: a sample was never scored, so no number is shown.
 */
export function OptionCard({
  option,
  live,
  actions,
  onPlan,
}: {
  option: PlanOption;
  live: boolean;
  /** Save and share controls, owned by the page. */
  actions: ReactNode;
  /** Opens the day editor. Offered on Option 1 only. */
  onPlan?: () => void;
}) {
  const isBest = option.rank === 1;
  const blocks = option.doc.segments.filter(
    (segment) => segment.kind === 'block',
  );
  const extras = extrasSummary(option);
  const showScore = live && option.percent != null;
  // Live only: a sample is never scored, so it is never a "low match".
  const lowMatch = live && option.lowMatch === true;
  const showCriteria = live && option.criteria.length > 0;
  // Real misses only. "Needs more days" trips live in the section below.
  const missSentences = missLines(option);

  return (
    <article className="min-w-0 rounded-panel border border-line-subtle bg-surface p-5 shadow-soft md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {isBest && lowMatch ? (
            <span className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-caption font-medium text-ink-muted">
              Closest we have
            </span>
          ) : isBest ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-tint-line bg-tint px-3 py-1 text-caption font-medium text-tint-ink">
              <Check className="size-3.5" aria-hidden="true" />
              Best match
            </span>
          ) : (
            <span className="flex flex-wrap gap-2">
              <span className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-caption font-medium text-ink-muted">
                Option {option.rank}
              </span>
              {lowMatch && (
                <span className="inline-flex rounded-full border border-line bg-surface px-3 py-1 text-caption font-medium text-ink-muted">
                  Low match
                </span>
              )}
            </span>
          )}
          <h3 className="mt-2 font-fraunces text-h2 text-ink">
            {dayLabel(option.doc.totalDays)}
          </h3>
          {extras && <p className="text-caption text-ink-muted">{extras}</p>}
        </div>

        {showScore && (
          <p className="text-right">
            <span className="font-fraunces text-display text-ink">
              {option.percent}%
            </span>
            <span className="block text-caption text-ink-muted">match</span>
          </p>
        )}
      </header>

      {isBest && lowMatch && (
        <p className="mt-4 flex gap-2 rounded-control border border-warn-line bg-warn-surface p-3 text-body text-ink">
          <TriangleAlert className="mt-1 size-4 shrink-0" aria-hidden="true" />
          {LOW_MATCH_LINE}
        </p>
      )}

      <ul className="mt-4 space-y-3">
        {blocks.map((segment) => {
          const trek = segment.slug
            ? TRAILS_BY_ID.get(segment.slug)
            : undefined;
          const title = trek?.title ?? segment.snapshot?.name ?? 'Trip';
          const body = (
            <>
              {trek && (
                <Image
                  src={trek.imageUrl}
                  alt=""
                  width={96}
                  height={72}
                  className="h-[72px] w-24 shrink-0 rounded-control object-cover"
                />
              )}
              <div className="min-w-0 self-center">
                <h4 className="font-fraunces text-h3 text-ink">{title}</h4>
                <p className="text-caption text-ink-muted">
                  {dayLabel(segment.days)}
                  {trek && ` · ${trek.region} · ${trek.difficulty}`}
                </p>
              </div>
            </>
          );
          return (
            <li key={segment.id}>
              {trek ? (
                <Link
                  href={trailHref(trek)}
                  className="flex min-w-0 gap-3 rounded-control border border-line-subtle bg-surface p-2 transition hover:-translate-y-0.5 hover:shadow-soft"
                >
                  {body}
                </Link>
              ) : (
                <div className="flex min-w-0 gap-3 rounded-control border border-line-subtle p-2">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {option.why.length > 0 && (
        <div className="mt-4">
          <h4 className="text-body font-medium text-ink">Why it fits</h4>
          <ul className="mt-1 space-y-1">
            {option.why.map((line, index) => (
              <li key={line} className="flex gap-2 text-body text-ink">
                {whyLineIsFit(option, index) ? (
                  <Check
                    className="mt-1 size-4 shrink-0 text-tint-ink"
                    aria-hidden="true"
                  />
                ) : (
                  <Minus
                    className="mt-1 size-4 shrink-0 text-ink-muted"
                    aria-hidden="true"
                  />
                )}
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}

      {missSentences.length > 0 && (
        <div
          className={cn(
            'mt-4 rounded-control border border-warn-line bg-warn-surface p-3',
          )}
        >
          <ul className="space-y-1">
            {missSentences.map((line) => (
              <li key={line} className="flex gap-2 text-body text-ink">
                <TriangleAlert
                  className="mt-1 size-4 shrink-0"
                  aria-hidden="true"
                />
                {line}
              </li>
            ))}
          </ul>
        </div>
      )}

      {showCriteria && (
        <div className="mt-4 border-t border-line-subtle pt-4">
          <CriteriaBreakdown option={option} criteria={option.criteria} />
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
        {actions}
        {isBest && onPlan && (
          <Button type="button" variant="brand" size="md" onClick={onPlan}>
            Plan day by day
          </Button>
        )}
      </div>
    </article>
  );
}
