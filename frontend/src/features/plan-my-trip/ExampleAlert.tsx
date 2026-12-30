import { TriangleAlert } from 'lucide-react';

import { SHOW_EXAMPLE_ALERTS } from './constants';

/**
 * Made-up alerts from the approved design (A02, A07), to show where road and
 * flood alerts will go. They are NOT real data, so each one says it is an
 * example. Replace them once there is a real source.
 */
const EXAMPLE_ALERTS: Record<string, { title: string; text: string }> = {
  'ghorepani-poon-hill-trek': {
    title: 'Road maintenance',
    text: 'road work near Nayapul may slow the drive to the trailhead.',
  },
  'abc-trek': {
    title: 'Flood warning',
    text: 'river levels are high. Check the route before you leave.',
  },
};

/** The example alert for a trip. Renders nothing for trips without one. */
export function ExampleAlert({ slug }: { slug: string }) {
  const alert = EXAMPLE_ALERTS[slug];
  if (!SHOW_EXAMPLE_ALERTS || !alert) return null;
  return (
    <div className="flex flex-col gap-1 rounded-control border border-plan-line bg-plan-field px-3.5 py-3 font-poppins">
      <p className="flex items-center gap-2 text-sm font-medium text-plan-text">
        <TriangleAlert
          className="size-[18px] shrink-0 text-warning"
          aria-hidden
        />
        {alert.title} (example)
      </p>
      <p className="text-[13px] text-plan-muted">
        Example: {alert.text} This is not a live alert.
      </p>
    </div>
  );
}
