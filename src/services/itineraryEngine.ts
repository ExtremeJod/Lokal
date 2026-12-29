import type {
  Attraction,
  ItineraryDay,
  ScheduledStop,
  TimeOfDay,
  TravelPace,
} from '../types/travel';
import { generateDateSequence } from '../utils/dates';
import { safeId } from '../utils/sanitize';

const PACE_CONFIG: Record<
  TravelPace,
  {
    maxStopsPerDay: number;
    maxVisitMinutesPerDay: number;
    startMinutes: number; // minutes from midnight
    bufferMinutes: number;
  }
> = {
  Relaxed: {
    maxStopsPerDay: 3,
    maxVisitMinutesPerDay: 270,
    startMinutes: 9 * 60 + 30, // 09:30
    bufferMinutes: 30,
  },
  Balanced: {
    maxStopsPerDay: 4,
    maxVisitMinutesPerDay: 390,
    startMinutes: 9 * 60, // 09:00
    bufferMinutes: 25,
  },
  Packed: {
    maxStopsPerDay: 6,
    maxVisitMinutesPerDay: 520,
    startMinutes: 8 * 60 + 30, // 08:30
    bufferMinutes: 20,
  },
};

const TIME_ORDER: Record<TimeOfDay, number> = {
  Morning: 0,
  Anytime: 1,
  Afternoon: 2,
  Evening: 3,
};

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function estimateTravelMinutes(from: Attraction, to: Attraction): number {
  const km = haversineKm(from.coordinates, to.coordinates);
  if (km < 0.8) return 10;
  if (km < 2) return 15;
  // Rough city/hill road estimate (~22 km/h average) rounded to 5 min
  const raw = Math.round((km / 22) * 60 + 10);
  return Math.max(10, Math.min(75, Math.ceil(raw / 5) * 5));
}

function minutesToClock(totalMinutes: number): string {
  const clamped = Math.min(22 * 60 + 30, Math.max(6 * 60, totalMinutes));
  const hrs = Math.floor(clamped / 60);
  const mins = Math.round((clamped % 60) / 5) * 5;
  const normalizedHrs = mins === 60 ? hrs + 1 : hrs;
  const normalizedMins = mins === 60 ? 0 : mins;
  return `${String(normalizedHrs).padStart(2, '0')}:${String(normalizedMins).padStart(2, '0')}`;
}

export function formatClock12h(clock24: string): string {
  const [hStr, mStr] = clock24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return clock24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Orders attractions within a single day by preferred time of day
 * while greedily picking the nearest neighbor within the same time window.
 */
function orderDayAttractions(items: Attraction[]): Attraction[] {
  if (items.length <= 1) return items;
  const buckets: Attraction[][] = [[], [], [], []];
  for (const item of items) {
    buckets[TIME_ORDER[item.suggestedTime] ?? 1].push(item);
  }

  const ordered: Attraction[] = [];
  for (const bucket of buckets) {
    if (bucket.length === 0) continue;
    const remaining = [...bucket].sort((a, b) => a.popularityRank - b.popularityRank);
    while (remaining.length > 0) {
      if (ordered.length === 0) {
        ordered.push(remaining.shift()!);
      } else {
        const last = ordered[ordered.length - 1];
        let bestIdx = 0;
        let bestDist = Infinity;
        remaining.forEach((candidate, idx) => {
          const dist = haversineKm(last.coordinates, candidate.coordinates);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        ordered.push(remaining.splice(bestIdx, 1)[0]);
      }
    }
  }
  return ordered;
}

/**
 * Recalculates estimated start times, travel gaps, and meal breaks for a day.
 */
export function recalculateDaySchedule(
  day: ItineraryDay,
  attractionLookup: Map<string, Attraction>,
  pace: TravelPace,
): ItineraryDay {
  const config = PACE_CONFIG[pace];
  let cursor = config.startMinutes;
  let lunchInserted = false;
  let prevAttraction: Attraction | undefined;

  const updatedStops: ScheduledStop[] = [];
  for (const stop of day.stops) {
    const attraction = attractionLookup.get(stop.attractionId);
    if (!attraction) continue;

    const travelMin = prevAttraction ? estimateTravelMinutes(prevAttraction, attraction) : 0;
    if (prevAttraction) {
      cursor += travelMin + Math.min(10, config.bufferMinutes - 10);
    }

    // Leave a natural midday lunch break around 12:45–13:30
    if (!lunchInserted && cursor >= 12 * 60 + 30) {
      cursor = Math.max(cursor, 13 * 60) + 55;
      lunchInserted = true;
    }

    // Shift evening-preferred stops slightly later when schedule runs light
    if (attraction.suggestedTime === 'Evening' && cursor < 16 * 60) {
      cursor = 16 * 60 + 30;
    }

    const startTimeEstimate = minutesToClock(cursor);
    const duration = stop.durationMinutes || attraction.estimatedDurationMinutes;
    cursor += duration;
    prevAttraction = attraction;

    updatedStops.push({
      ...stop,
      durationMinutes: duration,
      startTimeEstimate,
      travelTimeFromPrevMinutes: travelMin > 0 ? travelMin : undefined,
    });
  }

  const zoneCounts = new Map<string, number>();
  for (const stop of updatedStops) {
    const attr = attractionLookup.get(stop.attractionId);
    if (attr) zoneCounts.set(attr.zone, (zoneCounts.get(attr.zone) ?? 0) + 1);
  }

  let primaryZone = 'Flexible exploration';
  let topCount = 0;
  zoneCounts.forEach((count, zone) => {
    if (count > topCount) {
      topCount = count;
      primaryZone = zone;
    }
  });

  return {
    ...day,
    themeZone: updatedStops.length > 0 ? primaryZone : 'Open day / leisure',
    stops: updatedStops,
    mealBreaks: {
      lunchEstimate: '1:00 PM (approx.)',
      dinnerEstimate: updatedStops.length >= 2 ? '7:30 PM (approx.)' : undefined,
    },
  };
}

export interface GenerateItineraryResult {
  days: ItineraryDay[];
  unscheduledIds: string[];
}

/**
 * Deterministic itinerary generator.
 * - Deduplicates shortlisted attractions
 * - Groups nearby attractions by geographic zone to limit backtracking
 * - Respects pace caps (max stops & visiting duration per day)
 * - Leaves realistic buffers and meal breaks
 * - Never schedules the same attraction twice
 */
export function generateDeterministicItinerary(params: {
  savedAttractions: Attraction[];
  arrivalDate: string;
  durationDays: number;
  pace: TravelPace;
}): GenerateItineraryResult {
  const { savedAttractions, arrivalDate, durationDays, pace } = params;
  const safeDays = Math.max(1, Math.min(30, Math.round(durationDays)));
  const dates = generateDateSequence(arrivalDate, safeDays);
  const config = PACE_CONFIG[pace];

  // Deduplicate input
  const seen = new Set<string>();
  const uniqueAttractions = savedAttractions.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });

  const lookup = new Map(uniqueAttractions.map((a) => [a.id, a]));

  // Group by geographic zone, ordering zones by strongest popularity priority first
  const zoneGroups = new Map<string, Attraction[]>();
  for (const attr of uniqueAttractions) {
    const existing = zoneGroups.get(attr.zone) ?? [];
    existing.push(attr);
    zoneGroups.set(attr.zone, existing);
  }

  const orderedZones = Array.from(zoneGroups.entries())
    .map(([zone, items]) => ({
      zone,
      items: items.sort((a, b) => a.popularityRank - b.popularityRank),
      bestRank: Math.min(...items.map((i) => i.popularityRank)),
    }))
    .sort((a, b) => b.items.length - a.items.length || a.bestRank - b.bestRank);

  // Flatten into zone-coherent queue so geographically close spots land together
  const dayBuckets: Attraction[][] = Array.from({ length: safeDays }, () => []);
  const dayMinutes: number[] = Array.from({ length: safeDays }, () => 0);
  const unscheduled: Attraction[] = [];

  // First pass: assign each zone cohesively onto the best-fitting day
  for (const group of orderedZones) {
    for (const attraction of group.items) {
      // Find a day that already has this zone and still has capacity
      let targetIdx = dayBuckets.findIndex(
        (bucket, idx) =>
          bucket.some((b) => b.zone === attraction.zone) &&
          bucket.length < config.maxStopsPerDay &&
          dayMinutes[idx] + attraction.estimatedDurationMinutes <= config.maxVisitMinutesPerDay,
      );

      // Otherwise prefer an empty day to keep zones clean and avoid backtracking
      if (targetIdx === -1) {
        targetIdx = dayBuckets.findIndex((bucket) => bucket.length === 0);
      }

      // Otherwise find the lightest day that respects stop count & duration
      if (targetIdx === -1) {
        let lightestLoad = Infinity;
        dayBuckets.forEach((bucket, idx) => {
          if (
            bucket.length < config.maxStopsPerDay &&
            dayMinutes[idx] + attraction.estimatedDurationMinutes <= config.maxVisitMinutesPerDay
          ) {
            if (dayMinutes[idx] < lightestLoad) {
              lightestLoad = dayMinutes[idx];
              targetIdx = idx;
            }
          }
        });
      }

      if (targetIdx === -1) {
        unscheduled.push(attraction);
      } else {
        dayBuckets[targetIdx].push(attraction);
        dayMinutes[targetIdx] += attraction.estimatedDurationMinutes;
      }
    }
  }

  // Build final ItineraryDay objects
  const days: ItineraryDay[] = dates.map((date, idx) => {
    const ordered = orderDayAttractions(dayBuckets[idx]);
    const rawStops: ScheduledStop[] = ordered.map((attr) => ({
      id: safeId('stop'),
      attractionId: attr.id,
      startTimeEstimate: '09:00',
      durationMinutes: attr.estimatedDurationMinutes,
    }));

    return recalculateDaySchedule(
      {
        dayNumber: idx + 1,
        date,
        themeZone: 'Flexible exploration',
        stops: rawStops,
        mealBreaks: { lunchEstimate: '1:00 PM (approx.)' },
      },
      lookup,
      pace,
    );
  });

  return {
    days,
    unscheduledIds: unscheduled.map((a) => a.id),
  };
}

export function getScheduledAttractionIds(days: ItineraryDay[]): Set<string> {
  const ids = new Set<string>();
  for (const day of days) {
    for (const stop of day.stops) {
      ids.add(stop.attractionId);
    }
  }
  return ids;
}
