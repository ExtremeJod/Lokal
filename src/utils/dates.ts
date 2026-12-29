import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';

export function toIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function getDefaultTripDates(durationDays = 3): {
  arrivalDate: string;
  departureDate: string;
  durationDays: number;
} {
  const safeDuration = Math.max(1, Math.min(14, Math.round(durationDays)));
  const start = addDays(new Date(), 14);
  const end = addDays(start, safeDuration - 1);
  return {
    arrivalDate: toIsoDate(start),
    departureDate: toIsoDate(end),
    durationDays: safeDuration,
  };
}

export function computeDurationDays(arrivalDate: string, departureDate: string): number {
  const start = parseISO(arrivalDate);
  const end = parseISO(departureDate);
  if (!isValid(start) || !isValid(end)) return 1;
  const diff = differenceInCalendarDays(end, start) + 1;
  return Math.max(1, Math.min(30, diff));
}

export function computeDepartureFromDuration(arrivalDate: string, durationDays: number): string {
  const start = parseISO(arrivalDate);
  if (!isValid(start)) {
    return getDefaultTripDates(durationDays).departureDate;
  }
  const safeDuration = Math.max(1, Math.min(30, Math.round(durationDays)));
  return toIsoDate(addDays(start, safeDuration - 1));
}

export function generateDateSequence(arrivalDate: string, durationDays: number): string[] {
  const start = parseISO(arrivalDate);
  const base = isValid(start) ? start : addDays(new Date(), 14);
  const safeDuration = Math.max(1, Math.min(30, Math.round(durationDays)));
  return Array.from({ length: safeDuration }, (_, i) => toIsoDate(addDays(base, i)));
}

export function formatReadableDate(isoDate: string): string {
  const d = parseISO(isoDate);
  if (!isValid(d)) return isoDate;
  return format(d, 'EEE, d MMM yyyy');
}

export function formatShortDate(isoDate: string): string {
  const d = parseISO(isoDate);
  if (!isValid(d)) return isoDate;
  return format(d, 'd MMM');
}

export function formatDateRange(arrivalDate: string, departureDate: string): string {
  const start = parseISO(arrivalDate);
  const end = parseISO(departureDate);
  if (!isValid(start) || !isValid(end)) return `${arrivalDate} – ${departureDate}`;
  if (arrivalDate === departureDate) return format(start, 'd MMM yyyy');
  if (format(start, 'yyyy') === format(end, 'yyyy')) {
    if (format(start, 'MMM') === format(end, 'MMM')) {
      return `${format(start, 'd')} – ${format(end, 'd MMM yyyy')}`;
    }
    return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
  }
  return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return hrs === 1 ? '1 hr' : `${hrs} hrs`;
  return `${hrs}h ${rem}m`;
}
