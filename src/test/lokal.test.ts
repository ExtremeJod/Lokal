import { describe, expect, it } from 'vitest';
import {
  ALL_ATTRACTIONS,
  getAttractionsForDestination,
  normalizeAttractionStack,
} from '../data/attractions';
import { DESTINATIONS, getRegionsWithDestinations } from '../data/destinations';
import {
  generateDeterministicItinerary,
  getScheduledAttractionIds,
} from '../services/itineraryEngine';
import {
  computeDepartureFromDuration,
  computeDurationDays,
  generateDateSequence,
} from '../utils/dates';
import { isSafeUrl, sanitizeUserText } from '../utils/sanitize';
import { DEFAULT_CARD_LIMIT, type Attraction } from '../types/travel';
import { lokalStore } from '../db/lokalDb';
import { getSeasonalDestinations, getSeasonForDate } from '../services/seasonalDiscovery';

describe('Destination & attraction dataset integrity', () => {
  it('includes all required Indian destinations and separates Chandigarh (UT) from Punjab', () => {
    const names = DESTINATIONS.map((d) => d.name);
    for (const required of [
      'Udaipur',
      'Jaipur',
      'Jodhpur',
      'Manali',
      'Shimla',
      'Mussoorie',
      'Rishikesh',
      'Amritsar',
      'Chandigarh',
      'Goa',
      'Varanasi',
      'Agra',
      'Ludhiana',
    ]) {
      expect(names).toContain(required);
    }

    const regions = getRegionsWithDestinations();
    const chandigarhRegion = regions.find((r) => r.region.id === 'chandigarh-ut');
    const punjabRegion = regions.find((r) => r.region.id === 'punjab');

    expect(chandigarhRegion?.region.type).toBe('Union Territory');
    expect(chandigarhRegion?.destinations.map((d) => d.id)).toEqual(['chandigarh']);
    expect(punjabRegion?.destinations.map((d) => d.id)).toContain('amritsar');
    expect(punjabRegion?.destinations.map((d) => d.id)).toContain('ludhiana');
    expect(punjabRegion?.destinations.map((d) => d.id)).not.toContain('chandigarh');
  });

  it('never duplicates attractions or exceeds the strict 60-card default cap', () => {
    for (const dest of DESTINATIONS) {
      const cards = getAttractionsForDestination(dest.id);
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.length).toBeLessThanOrEqual(DEFAULT_CARD_LIMIT);

      const ids = new Set(cards.map((c) => c.id));
      const names = new Set(cards.map((c) => c.name.trim().toLowerCase()));
      expect(ids.size).toBe(cards.length);
      expect(names.size).toBe(cards.length);
    }

    // Synthetic overflow test (> 60 attractions + duplicate names/IDs)
    const sample = ALL_ATTRACTIONS[0];
    const bloated: Attraction[] = Array.from({ length: 85 }, (_, i) => ({
      ...sample,
      id: `syn-${i}`,
      name: i === 2 ? 'Place 1' : `Place ${i}`,
      popularityRank: i + 1,
    }));
    const capped = normalizeAttractionStack(bloated, DEFAULT_CARD_LIMIT);
    expect(capped.length).toBe(DEFAULT_CARD_LIMIT);
    const cappedNames = new Set(capped.map((c) => c.name.toLowerCase()));
    expect(cappedNames.size).toBe(capped.length);
  });
});

describe('Flexible trip dates', () => {
  it('computes consistent duration and departure dates across arbitrary weekdays', () => {
    expect(computeDurationDays('2026-11-11', '2026-11-13')).toBe(3); // Wed-Fri
    expect(computeDepartureFromDuration('2026-11-11', 4)).toBe('2026-11-14');
    expect(generateDateSequence('2026-12-30', 3)).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });
});

describe('Deterministic itinerary generator', () => {
  it('groups nearby Udaipur attractions without duplicating stops and respects pace caps', () => {
    const udaipur = getAttractionsForDestination('udaipur');

    const relaxed = generateDeterministicItinerary({
      savedAttractions: udaipur.slice(0, 14),
      arrivalDate: '2026-11-12',
      durationDays: 3,
      pace: 'Relaxed',
    });

    const scheduledRelaxed = getScheduledAttractionIds(relaxed.days);
    const totalRelaxedStops = relaxed.days.reduce((sum, d) => sum + d.stops.length, 0);
    expect(scheduledRelaxed.size).toBe(totalRelaxedStops); // Zero duplicates
    for (const day of relaxed.days) {
      expect(day.stops.length).toBeLessThanOrEqual(3);
      expect(day.mealBreaks.lunchEstimate).toBeTruthy();
    }
    expect(relaxed.unscheduledIds.length).toBeGreaterThan(0);

    const packed = generateDeterministicItinerary({
      savedAttractions: udaipur.slice(0, 14),
      arrivalDate: '2026-11-12',
      durationDays: 3,
      pace: 'Packed',
    });
    const packedCount = packed.days.reduce((sum, d) => sum + d.stops.length, 0);
    expect(packedCount).toBeGreaterThan(totalRelaxedStops);
    for (const day of packed.days) {
      expect(day.stops.length).toBeLessThanOrEqual(6);
    }
  });
});

describe('Security helpers', () => {
  it('sanitizes control characters and blocks unsafe URL protocols', () => {
    expect(sanitizeUserText('  Udaipur\u0000  Family\nTrip  ', 40)).toBe('Udaipur Family Trip');
    expect(sanitizeUserText('A'.repeat(120), 20)).toHaveLength(20);
    expect(isSafeUrl('/images/jaipur.jpg')).toBe(true);
    expect(isSafeUrl('https://images.unsplash.com/photo-123')).toBe(true);
    expect(isSafeUrl('//evil.example/a.png')).toBe(false);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });
});

describe('Independent saved itineraries persistence', () => {
  it('keeps multiple itineraries for the same destination independent', async () => {
    await lokalStore.clearAllLocalData();
    const base = {
      stateId: 'rajasthan',
      stateName: 'Rajasthan',
      regionType: 'State' as const,
      destinationId: 'udaipur',
      destinationName: 'Udaipur',
      arrivalDate: '2026-11-12',
      departureDate: '2026-11-14',
      durationDays: 3,
      travellers: 3,
      transportMode: 'Cab / Private Car' as const,
      pace: 'Balanced' as const,
      shortlistedAttractionIds: ['udp-city-palace', 'udp-jagdish-temple'],
      days: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isSampleEstimate: true,
      status: 'finalized' as const,
    };

    await lokalStore.saveItinerary({ ...base, id: 'trip-1', name: 'Udaipur Family Trip' });
    await lokalStore.saveItinerary({ ...base, id: 'trip-2', name: 'Udaipur Weekend Explorer', travellers: 2 });

    const all = await lokalStore.getAllItineraries();
    expect(all).toHaveLength(2);
    expect(all.find((t) => t.id === 'trip-1')?.travellers).toBe(3);
    expect(all.find((t) => t.id === 'trip-2')?.travellers).toBe(2);

    await lokalStore.deleteItinerary('trip-1');
    const remaining = await lokalStore.getAllItineraries();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].name).toBe('Udaipur Weekend Explorer');
  });
});

describe('Seasonal discovery', () => {
  it('identifies Indian seasons by month and ranks suitable destinations higher', () => {
    expect(getSeasonForDate(new Date('2026-12-15')).season).toBe('Winter');
    expect(getSeasonForDate(new Date('2026-05-15')).season).toBe('Summer');
    expect(getSeasonForDate(new Date('2026-07-15')).season).toBe('Monsoon');

    const summerRanked = getSeasonalDestinations(DESTINATIONS, new Date('2026-05-15'));
    const topSummerIds = summerRanked.slice(0, 4).map((d) => d.id);
    expect(topSummerIds).toContain('manali');

    const monsoonRanked = getSeasonalDestinations(DESTINATIONS, new Date('2026-07-15'));
    const udaipurIdx = monsoonRanked.findIndex((d) => d.id === 'udaipur');
    const manaliIdx = monsoonRanked.findIndex((d) => d.id === 'manali');
    expect(udaipurIdx).toBeLessThan(manaliIdx);
  });
});

describe('Real place photography coverage', () => {
  it('provides a unique local cover image for every destination and a real photo URL for every attraction', () => {
    const uniqueCoverImages = new Set(DESTINATIONS.map((d) => d.coverImage));
    expect(uniqueCoverImages.size).toBe(DESTINATIONS.length);
    for (const dest of DESTINATIONS) {
      expect(dest.coverImage).toMatch(/^\/images\/[a-z]+\.jpg$/);
    }

    expect(ALL_ATTRACTIONS.length).toBeGreaterThanOrEqual(166);
    for (const attraction of ALL_ATTRACTIONS) {
      expect(attraction.image, `Missing photo for ${attraction.id}`).toMatch(/^https:\/\//);
    }
  });
});
