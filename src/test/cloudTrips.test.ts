import { describe, expect, it, beforeEach } from 'vitest';
import { getCompletionTier } from '../components/TripStatusBadge';
import {
  buildLegacyImportPayload,
  cloudTripToSavedItinerary,
  formatCloudError,
  isStaleOrConflictError,
} from '../services/cloudTrips';
import { migrationManifest } from '../services/migrationManifest';
import type { SavedItinerary } from '../types/travel';
import type { ItineraryDayRow, ItineraryLocationRow, TripRow } from '../types/database';

const SAMPLE_LEGACY_TRIP: SavedItinerary = {
  id: 'trip-legacy-101',
  name: 'Udaipur Heritage Getaway',
  startingLocation: 'Delhi NCR',
  stateId: 'rajasthan',
  stateName: 'Rajasthan',
  regionType: 'State',
  destinationId: 'udaipur',
  destinationName: 'Udaipur',
  arrivalDate: '2026-11-12',
  departureDate: '2026-11-14',
  durationDays: 3,
  travellers: 2,
  accommodation: 'Old City Haveli',
  transportMode: 'Cab / Private Car',
  pace: 'Balanced',
  shortlistedAttractionIds: ['udp-city-palace', 'udp-jagdish-temple', 'udp-lake-pichola'],
  days: [
    {
      dayNumber: 1,
      date: '2026-11-12',
      themeZone: 'Old City',
      mealBreaks: { lunchEstimate: '1:00 PM (approx.)', dinnerEstimate: '8:00 PM (approx.)' },
      stops: [
        {
          id: 'stop-1',
          attractionId: 'udp-city-palace',
          startTimeEstimate: '09:30',
          durationMinutes: 120,
          travelTimeFromPrevMinutes: 15,
          notes: 'Arrive early',
        },
      ],
    },
  ],
  createdAt: 1762905600000,
  updatedAt: 1762909200000,
  visitedAttractionIds: ['udp-city-palace', 'udp-city-palace', 'udp-visited-only'],
  status: 'finalized',
  isSampleEstimate: true,
};

describe('buildLegacyImportPayload', () => {
  it('preserves all trip/day/stop fields, keeps unscheduled disjoint from scheduled, and deduplicates visitedAttractionIds', () => {
    const migUuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const payload = buildLegacyImportPayload(SAMPLE_LEGACY_TRIP, migUuid);

    expect(payload.migrationUuid).toBe(migUuid);
    expect(payload.legacyId).toBe('trip-legacy-101');
    expect(payload.stateId).toBe('rajasthan');
    expect(payload.stateName).toBe('Rajasthan');
    expect(payload.regionType).toBe('State');
    expect(payload.legacyStatus).toBe('finalized');
    expect(payload.isSampleEstimate).toBe(true);
    expect(payload.durationDays).toBe(3);

    const unsched = payload.unscheduledLocations as Array<{ attractionId: string }>;
    expect(unsched.map((u) => u.attractionId)).toEqual(['udp-jagdish-temple', 'udp-lake-pichola']);
    expect(unsched.some((u) => u.attractionId === 'udp-city-palace')).toBe(false);

    const visited = payload.visitedAttractionIds as string[];
    expect(visited).toEqual(['udp-city-palace', 'udp-visited-only']);

    const snaps = payload.visitedLocationSnapshots as Record<string, { locationName: string }>;
    expect(snaps['udp-visited-only']).toBeDefined();
    expect(snaps['udp-city-palace']).toBeUndefined();
  });
});

describe('cloudTripToSavedItinerary', () => {
  it('maps PostgreSQL trip, days, locations, lifecycle timestamps, and visit progress accurately', () => {
    const tripRow: TripRow = {
      id: '33333333-3333-4333-8333-333333333333',
      user_id: '11111111-1111-4111-8111-111111111111',
      legacy_id: 'trip-legacy-101',
      migration_uuid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      title: 'Udaipur Heritage Getaway',
      start_location: 'Delhi NCR',
      state_id: 'rajasthan',
      state_name: 'Rajasthan',
      region_type: 'State',
      destination_id: 'udaipur',
      destination_name: 'Udaipur',
      start_date: '2026-11-12',
      end_date: '2026-11-14',
      duration_days: 3,
      travellers: 2,
      accommodation: 'Old City Haveli',
      transport_mode: 'Cab / Private Car',
      travel_pace: 'Balanced',
      status: 'ongoing',
      legacy_status: 'finalized',
      is_sample_estimate: true,
      actual_start_at: '2026-11-12T04:00:00.000Z',
      completed_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      trip_review: {},
      legacy_created_at: '2026-11-01T00:00:00.000Z',
      legacy_updated_at: '2026-11-02T00:00:00.000Z',
      imported_at: '2026-11-03T00:00:00.000Z',
      migration_verified_at: '2026-11-03T00:00:00.000Z',
      migration_checksum: '0123456789abcdef0123456789abcdef',
      created_at: '2026-11-03T00:00:00.000Z',
      updated_at: '2026-11-12T05:00:00.000Z',
    };

    const dayRow: ItineraryDayRow = {
      id: '44444444-4444-4444-8444-444444444444',
      trip_id: tripRow.id,
      user_id: tripRow.user_id,
      day_number: 1,
      day_date: '2026-11-12',
      theme_zone: 'Old City',
      title: null,
      meal_breaks: { lunchEstimate: '1:00 PM (approx.)' },
      created_at: tripRow.created_at,
      updated_at: tripRow.updated_at,
    };

    const locRow: ItineraryLocationRow = {
      id: '55555555-5555-4555-8555-555555555555',
      trip_id: tripRow.id,
      itinerary_day_id: dayRow.id,
      user_id: tripRow.user_id,
      legacy_stop_id: 'stop-1',
      attraction_id: 'udp-city-palace',
      location_name: 'City Palace',
      description: 'Palace complex',
      category: 'Historical',
      area: 'Old City',
      zone: 'Old City',
      image_url: '/images/udaipur.jpg',
      latitude: 24.5764,
      longitude: 73.6835,
      start_time_estimate: '09:30',
      duration_minutes: 120,
      travel_time_from_prev_minutes: 15,
      notes: 'Arrive early',
      sequence_order: 0,
      is_shortlisted: true,
      status: 'visited',
      visited_at: '2026-11-12T06:00:00.000Z',
      attraction_metadata: {},
      created_at: tripRow.created_at,
      updated_at: tripRow.updated_at,
    };

    const mapped = cloudTripToSavedItinerary(tripRow, [dayRow], [locRow], 'ongoing');
    expect(mapped.source).toBe('cloud');
    expect(mapped.status).toBe('ongoing');
    expect(mapped.cancelledFromStatus).toBe('ongoing');
    expect(mapped.legacyId).toBe('trip-legacy-101');
    expect(mapped.days).toHaveLength(1);
    expect(mapped.days[0].stops[0].id).toBe(locRow.id);
    expect(mapped.visitedAttractionIds).toEqual(['udp-city-palace']);
    expect(mapped.locationProgress?.[locRow.id]?.status).toBe('visited');
  });
});

describe('migrationManifest', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('reuses stable migrationUuid per (userId, legacyId) across retries and isolates users', () => {
    const a1 = migrationManifest.getOrCreate('user-a', 'trip-1');
    const a2 = migrationManifest.getOrCreate('user-a', 'trip-1');
    const b1 = migrationManifest.getOrCreate('user-b', 'trip-1');

    expect(a1.migrationUuid).toBe(a2.migrationUuid);
    expect(b1.migrationUuid).not.toBe(a1.migrationUuid);

    migrationManifest.markVerified('user-a', 'trip-1', 'cloud-trip-99');
    expect(migrationManifest.getEntry('user-a', 'trip-1')?.verifiedTripId).toBe('cloud-trip-99');
    expect(migrationManifest.getEntry('user-b', 'trip-1')?.verifiedTripId).toBeUndefined();
  });
});

describe('Phase 7 cloud error classification & edge cases', () => {
  it('classifies network, expired JWT, and concurrent transition conflicts accurately', () => {
    expect(formatCloudError(new TypeError('Failed to fetch'))).toMatch(/network connection lost/i);
    expect(formatCloudError({ code: 'PGRST301', message: 'JWT expired' })).toMatch(
      /session has expired/i,
    );
    expect(
      formatCloudError({ message: 'Invalid transition from "completed" to "cancelled".' }),
    ).toMatch(/another device|cannot transition/i);
    expect(
      isStaleOrConflictError({
        message: 'Invalid transition from "completed" to "cancelled".',
      }),
    ).toBe(true);
    expect(isStaleOrConflictError({ code: 'PGRST116', message: '0 rows' })).toBe(true);
    expect(isStaleOrConflictError(new TypeError('Failed to fetch'))).toBe(false);
  });

  it('classifies completion tiers: 0% -> not_completed, partial -> partially_completed, 100% -> completed', () => {
    expect(getCompletionTier(0, 3)).toBe('not_completed');
    expect(getCompletionTier(1, 3)).toBe('partially_completed');
    expect(getCompletionTier(2, 3)).toBe('partially_completed');
    expect(getCompletionTier(3, 3)).toBe('completed');
    expect(getCompletionTier(0, 0)).toBe('completed');
  });
});
