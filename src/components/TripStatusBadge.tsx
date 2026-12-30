import type { TripStatus } from '../types/travel';

export type NormalizedTripStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';

// eslint-disable-next-line react-refresh/only-export-components
export function normalizeTripStatus(status?: TripStatus): NormalizedTripStatus {
  if (status === 'ongoing' || status === 'in_progress') return 'ongoing';
  if (status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  return 'upcoming';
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

export function TripStatusBadge({ status }: { status?: TripStatus }) {
  const normalized = normalizeTripStatus(status);
  const cfg = BADGE_STYLES[normalized];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cfg.className}`}
    >
      {cfg.label}
    </span>
  );
}
