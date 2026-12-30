import type { SavedItinerary, TripStatus } from '../types/travel';

export type NormalizedTripStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
export type CompletionTier = 'completed' | 'partially_completed' | 'not_completed';

// eslint-disable-next-line react-refresh/only-export-components
export function normalizeTripStatus(status?: TripStatus): NormalizedTripStatus {
  if (status === 'ongoing' || status === 'in_progress') return 'ongoing';
  if (status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  return 'upcoming';
}

// eslint-disable-next-line react-refresh/only-export-components
export function getTripStopCounts(trip: SavedItinerary): {
  visitedCount: number;
  totalCount: number;
} {
  const allStops = trip.days.flatMap((d) => d.stops);
  const visitedCount = allStops.filter((stop) => {
    const progress = trip.locationProgress?.[stop.id];
    if (progress) return progress.status === 'visited';
    return Boolean(trip.visitedAttractionIds?.includes(stop.attractionId));
  }).length;
  return { visitedCount, totalCount: allStops.length };
}

// eslint-disable-next-line react-refresh/only-export-components
export function getCompletionTier(visitedCount?: number, totalCount?: number): CompletionTier {
  if (
    typeof visitedCount !== 'number' ||
    typeof totalCount !== 'number' ||
    totalCount <= 0
  ) {
    return 'completed';
  }
  if (visitedCount <= 0) return 'not_completed';
  if (visitedCount < totalCount) return 'partially_completed';
  return 'completed';
}

const BADGE_STYLES: Record<NormalizedTripStatus, { label: string; className: string }> = {
  upcoming: {
    label: 'Upcoming',
    className: 'bg-sky-soft text-[#2B688E] border-sky/20',
  },
  ongoing: {
    label: 'Ongoing',
    className: 'bg-teal-soft text-teal border-teal/25',
  },
  completed: {
    label: 'Completed',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-terracotta-soft text-terracotta border-terracotta/25',
  },
};

const COMPLETION_TIER_STYLES: Record<CompletionTier, { label: string; className: string }> = {
  completed: BADGE_STYLES.completed,
  partially_completed: {
    label: 'Partially Completed',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  not_completed: {
    label: 'Trip Not Completed',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function TripStatusBadge({
  status,
  visitedCount,
  totalCount,
}: {
  status?: TripStatus;
  visitedCount?: number;
  totalCount?: number;
}) {
  const normalized = normalizeTripStatus(status);
  const cfg =
    normalized === 'completed'
      ? COMPLETION_TIER_STYLES[getCompletionTier(visitedCount, totalCount)]
      : BADGE_STYLES[normalized];

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
