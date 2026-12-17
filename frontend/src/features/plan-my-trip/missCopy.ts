import { INTEREST_OPTIONS } from './preferences';
import type { MatchCriterion, PlanOption } from './types';

/**
 * Peaku's plain sentence for a machine miss key from the backend, such as
 * `interest:trekking` or `season:ghorepani-poon-hill-trek`. The one place that
 * maps keys to words; an unknown or malformed key gets a generic line, never
 * the raw key.
 */

const GENERIC_MISS_LINE = 'This is only a partial fit for your choices.';

/** Trip names from the option's own doc segments, keyed by trip id. */
function tripNames(option: PlanOption): Map<string, string> {
  const names = new Map<string, string>();
  for (const segment of option.doc.segments) {
    if (segment.kind === 'block' && segment.slug && segment.snapshot?.name) {
      names.set(segment.slug, segment.snapshot.name);
    }
  }
  return names;
}

function interestPhrase(key: string): string | undefined {
  const match = INTEREST_OPTIONS.find((option) => option.key === key);
  return match?.label.toLowerCase();
}

function missLineFor(key: string, names: Map<string, string>): string {
  const split = key.indexOf(':');
  if (split <= 0) return GENERIC_MISS_LINE;
  const kind = key.slice(0, split);
  const rest = key.slice(split + 1);

  switch (kind) {
    case 'interest': {
      const phrase = interestPhrase(rest);
      return phrase
        ? `Nothing here covers ${phrase}.`
        : 'Not every interest you chose is covered.';
    }
    case 'season': {
      const name = names.get(rest);
      return name
        ? `${name} is outside its best season.`
        : 'One trip is outside its best season.';
    }
    case 'difficulty': {
      const name = names.get(rest);
      return name
        ? `${name} is not at the level you chose.`
        : 'One trip is not at the level you chose.';
    }
    case 'days':
      return 'Some days are free with nothing planned.';
    default:
      return GENERIC_MISS_LINE;
  }
}

/** One calm line per real miss key of an option, de-duplicated. */
export function missLines(option: PlanOption): string[] {
  const names = tripNames(option);
  return [...new Set(option.misses.map((key) => missLineFor(key, names)))];
}

/** The same sentences for one criterion's misses (the "How it matches" bar). */
export function criterionMissLine(
  option: PlanOption,
  criterion: MatchCriterion,
): string {
  const names = tripNames(option);
  const phrases: string[] = [];
  const others: string[] = [];
  for (const key of criterion.misses) {
    const phrase = key.startsWith('interest:')
      ? interestPhrase(key.slice('interest:'.length))
      : undefined;
    if (phrase) phrases.push(phrase);
    else others.push(missLineFor(key, names));
  }
  const lines = [...new Set(others)];
  if (phrases.length > 0) {
    const list =
      phrases.length === 1
        ? phrases[0]!
        : `${phrases.slice(0, -1).join(', ')} or ${phrases[phrases.length - 1]}`;
    lines.unshift(`Nothing here covers ${list}.`);
  }
  return lines.join(' ');
}

/**
 * Which "Why it fits" lines describe a full fit. The backend builds `why` from
 * the criteria in order, so line i belongs to criterion i and a score below 1
 * is a partial miss. When the two lists do not line up (a sample plan has no
 * criteria), every line is treated as a fit, as before.
 */
export function whyLineIsFit(option: PlanOption, index: number): boolean {
  if (option.criteria.length === 0) return true;
  if (option.criteria.length !== option.why.length) return false;
  return option.criteria[index]!.score >= 1;
}
