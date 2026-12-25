import { cn } from '@/lib/utils';

export type Fact = [label: string, value: string | null | undefined];

/** Small label and value boxes. A fact with no value is left out. */
export function FactTiles({
  facts,
  className,
}: {
  facts: Fact[];
  className?: string;
}) {
  const known = facts.filter((fact): fact is [string, string] => !!fact[1]);
  if (known.length === 0) return null;
  return (
    <dl className={cn('grid grid-cols-2 gap-2', className)}>
      {known.map(([label, value]) => (
        <div key={label} className="rounded-lg bg-[#f9fafc] px-2.5 py-2">
          <dt className="text-xs text-ink-muted">{label}</dt>
          <dd className="text-sm font-semibold break-words text-ink">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
