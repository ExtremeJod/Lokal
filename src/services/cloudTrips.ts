import { getSupabaseClient } from '../lib/supabase';
import { getAttractionById } from '../data/attractions';
import { migrationManifest } from './migrationManifest';
import type {
  AttractionMetadataJson,
  CloudTripStatus,
  Database,
  ItineraryDayRow,
  ItineraryLocationRow,
  Json,
  LocationVisitStatus,
  TripReviewJson,
  TripRow,
} from '../types/database';
import type {
  Attraction,
  ItineraryDay,
  SavedItinerary,
  ScheduledStop,
  TripLocationProgress,
} from '../types/travel';

type TripInsert = Database['public']['Tables']['trips']['Insert'];
type TripUpdate = Database['public']['Tables']['trips']['Update'];
type DayInsert = Database['public']['Tables']['itinerary_days']['Insert'];
type LocationInsert = Database['public']['Tables']['itinerary_locations']['Insert'];

function buildAttractionMetadata(attraction: Attraction): AttractionMetadataJson {
  const meta: AttractionMetadataJson = {};
  if (attraction.suggestedTime) meta.suggestedTime = attraction.suggestedTime;
  if (attraction.entryFee) meta.entryFee = attraction.entryFee;
  if (attraction.feeVerified !== undefined) meta.feeVerified = attraction.feeVerified;
  if (attraction.openingTime) meta.openingTime = attraction.openingTime;
  if (attraction.closingTime) meta.closingTime = attraction.closingTime;
  if (attraction.weeklyClosedOn) meta.weeklyClosedOn = attraction.weeklyClosedOn;
  if (attraction.contactNumber) meta.contactNumber = attraction.contactNumber;
  if (attraction.enquiryHours) meta.enquiryHours = attraction.enquiryHours;
  if (attraction.address) meta.address = attraction.address;
  if (attraction.bestSeasons) meta.bestSeasons = attraction.bestSeasons;
  if (attraction.seasonalNote) meta.seasonalNote = attraction.seasonalNote;
  if (attraction.popularityRank !== undefined) meta.popularityRank = attraction.popularityRank;
  if (attraction.tip) meta.tip = attraction.tip;
  return meta;
}

function buildLocationSnapshot(attractionId: string): {
  locationName: string;
  description: string | null;
  category: Attraction['category'] | null;
  area: string | null;
  zone: string | null;
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  durationMinutes: number | null;
  attractionMetadata: AttractionMetadataJson;
} {
  const attraction = getAttractionById(attractionId);
  if (!attraction) {
    return {
      locationName: attractionId,
      description: null,
      category: null,
      area: null,
      zone: null,
      imageUrl: null,
      latitude: null,
      longitude: null,
      durationMinutes: null,
      attractionMetadata: { missingFromCatalog: true },
    };
  }
  return {
    locationName: attraction.name,
    description: attraction.description,
    category: attraction.category,
    area: attraction.area,
    zone: attraction.zone,
    imageUrl: attraction.image ?? null,
    latitude: attraction.coordinates.lat,
    longitude: attraction.coordinates.lng,
    durationMinutes: attraction.estimatedDurationMinutes,
    attractionMetadata: buildAttractionMetadata(attraction),
  };
}

/**
 * Pure mapper: converts a PostgreSQL trip + days + locations into the existing
 * SavedItinerary UI model while preserving cloud lifecycle & per-stop progress.
 */
export function cloudTripToSavedItinerary(
  trip: TripRow,
  days: ItineraryDayRow[],
  locations: ItineraryLocationRow[],
  cancelledFromStatus?: 'upcoming' | 'ongoing',
): SavedItinerary {
  const sortedDays = [...days].sort((a, b) => a.day_number - b.day_number);
  const locsByDay = new Map<string, ItineraryLocationRow[]>();
  const shortlistedSet = new Set<string>();
  const visitedSet = new Set<string>();
  const locationProgress: Record<string, TripLocationProgress> = {};

  for (const loc of locations) {
    if (loc.attraction_id && loc.is_shortlisted) {
      shortlistedSet.add(loc.attraction_id);
    }
    if (loc.attraction_id && loc.status === 'visited') {
      visitedSet.add(loc.attraction_id);
    }
    const progressEntry: TripLocationProgress = {
      locationId: loc.id,
      attractionId: loc.attraction_id,
      status: loc.status,
      visitedAt: loc.visited_at ? Date.parse(loc.visited_at) : undefined,
    };
    locationProgress[loc.id] = progressEntry;
    if (loc.legacy_stop_id) {
      locationProgress[loc.legacy_stop_id] = progressEntry;
    }

    if (loc.itinerary_day_id) {
      const arr = locsByDay.get(loc.itinerary_day_id) ?? [];
      arr.push(loc);
      locsByDay.set(loc.itinerary_day_id, arr);
    }
  }

  const mappedDays: ItineraryDay[] = sortedDays.map((day) => {
    const dayLocs = (locsByDay.get(day.id) ?? []).sort(
      (a, b) => a.sequence_order - b.sequence_order,
    );
    const stops: ScheduledStop[] = dayLocs.map((loc) => ({
      id: loc.id,
      attractionId: loc.attraction_id ?? loc.location_name,
      startTimeEstimate: loc.start_time_estimate ?? '09:00',
      durationMinutes: loc.duration_minutes ?? 60,
      travelTimeFromPrevMinutes: loc.travel_time_from_prev_minutes ?? undefined,
      notes: loc.notes ?? undefined,
    }));
    const breaks = day.meal_breaks ?? {};
    return {
      dayNumber: day.day_number,
      date: day.day_date,
      themeZone: day.theme_zone,
      stops,
      mealBreaks: {
        lunchEstimate: breaks.lunchEstimate ?? '1:00 PM (approx.)',
        dinnerEstimate: breaks.dinnerEstimate,
      },
    };
  });

  const reviewObj =
    trip.trip_review && Object.keys(trip.trip_review).length > 0 ? trip.trip_review : undefined;

  return {
    id: trip.id,
    name: trip.title,
    startingLocation: trip.start_location ?? undefined,
    stateId: trip.state_id,
    stateName: trip.state_name,
    regionType: trip.region_type,
    destinationId: trip.destination_id,
    destinationName: trip.destination_name,
    arrivalDate: trip.start_date,
    departureDate: trip.end_date,
    durationDays: trip.duration_days,
    travellers: trip.travellers,
    accommodation: trip.accommodation ?? undefined,
    transportMode: trip.transport_mode,
    pace: trip.travel_pace,
    shortlistedAttractionIds: Array.from(shortlistedSet),
    days: mappedDays,
    createdAt: Date.parse(trip.legacy_created_at ?? trip.created_at),
    updatedAt: Date.parse(trip.updated_at),
    visitedAttractionIds: Array.from(visitedSet),
    locationProgress,
    status: trip.status,
    startedAt: trip.actual_start_at ? Date.parse(trip.actual_start_at) : undefined,
    completedAt: trip.completed_at ? Date.parse(trip.completed_at) : undefined,
    cancelledAt: trip.cancelled_at ? Date.parse(trip.cancelled_at) : undefined,
    cancelledFromStatus,
    cancellationReason: trip.cancellation_reason ?? undefined,
    tripReview: reviewObj,
    source: 'cloud',
    legacyId: trip.legacy_id ?? undefined,
    isSampleEstimate: trip.is_sample_estimate,
  };
}

/**
 * Pure builder: constructs the validated JSON payload accepted by
 * public.import_legacy_trip(p_payload JSONB).
 * Strictly excludes skipped attractions and swipe history.
 */
export function buildLegacyImportPayload(
  itinerary: SavedItinerary,
  migrationUuid: string,
): Record<string, Json> {
  const shortlistedSet = new Set(itinerary.shortlistedAttractionIds);
  const scheduledAttrIds = new Set<string>();
  const legacyStatus =
    itinerary.status === 'ongoing'
      ? 'in_progress'
      : itinerary.status === 'cancelled'
        ? 'finalized'
        : itinerary.status;

  const daysPayload: Json[] = itinerary.days.map((day) => ({
    dayNumber: day.dayNumber,
    date: day.date,
    themeZone: day.themeZone ?? '',
    mealBreaks: {
      ...(day.mealBreaks?.lunchEstimate ? { lunchEstimate: day.mealBreaks.lunchEstimate } : {}),
      ...(day.mealBreaks?.dinnerEstimate ? { dinnerEstimate: day.mealBreaks.dinnerEstimate } : {}),
    },
    stops: day.stops.map((stop) => {
      scheduledAttrIds.add(stop.attractionId);
      const snap = buildLocationSnapshot(stop.attractionId);
      return {
        legacyStopId: stop.id,
        attractionId: stop.attractionId,
        locationName: snap.locationName,
        description: snap.description,
        category: snap.category,
        area: snap.area,
        zone: snap.zone,
        imageUrl: snap.imageUrl,
        latitude: snap.latitude,
        longitude: snap.longitude,
        startTimeEstimate: stop.startTimeEstimate ?? null,
        durationMinutes: Math.max(1, Math.min(1440, Math.round(stop.durationMinutes || 60))),
        travelTimeFromPrevMinutes:
          stop.travelTimeFromPrevMinutes !== undefined
            ? Math.max(0, Math.min(1440, Math.round(stop.travelTimeFromPrevMinutes)))
            : null,
        notes: stop.notes ?? null,
        isShortlisted: shortlistedSet.has(stop.attractionId),
        attractionMetadata: snap.attractionMetadata,
      };
    }),
  }));

  // Unscheduled shortlisted locations (strictly disjoint from scheduledAttrIds)
  const unscheduledSeen = new Set<string>();
  const unscheduledPayload: Json[] = [];
  for (const attrId of itinerary.shortlistedAttractionIds) {
    if (!attrId || scheduledAttrIds.has(attrId) || unscheduledSeen.has(attrId)) continue;
    unscheduledSeen.add(attrId);
    const snap = buildLocationSnapshot(attrId);
    unscheduledPayload.push({
      attractionId: attrId,
      locationName: snap.locationName,
      description: snap.description,
      category: snap.category,
      area: snap.area,
      zone: snap.zone,
      imageUrl: snap.imageUrl,
      latitude: snap.latitude,
      longitude: snap.longitude,
      durationMinutes: snap.durationMinutes,
      isShortlisted: true,
      attractionMetadata: snap.attractionMetadata,
    });
  }

  // Visited attraction IDs + snapshots for visited-only IDs
  const visitedIds = Array.from(new Set((itinerary.visitedAttractionIds ?? []).filter(Boolean)));
  const visitedLocationSnapshots: Record<string, Json> = {};
  for (const visId of visitedIds) {
    if (scheduledAttrIds.has(visId) || unscheduledSeen.has(visId)) continue;
    const snap = buildLocationSnapshot(visId);
    visitedLocationSnapshots[visId] = {
      locationName: snap.locationName,
      description: snap.description,
      category: snap.category,
      area: snap.area,
      zone: snap.zone,
      imageUrl: snap.imageUrl,
      latitude: snap.latitude,
      longitude: snap.longitude,
      durationMinutes: snap.durationMinutes,
      attractionMetadata: snap.attractionMetadata,
    };
  }

  const createdAtMs = Number.isFinite(itinerary.createdAt) ? itinerary.createdAt : Date.now();
  const updatedAtMs = Number.isFinite(itinerary.updatedAt) ? itinerary.updatedAt : createdAtMs;

  return {
    migrationUuid,
    legacyId: itinerary.id,
    title: itinerary.name.trim().slice(0, 120) || `${itinerary.destinationName} Trip`,
    startingLocation: itinerary.startingLocation?.trim().slice(0, 120) || null,
    stateId: itinerary.stateId,
    stateName: itinerary.stateName,
    regionType: itinerary.regionType,
    destinationId: itinerary.destinationId,
    destinationName: itinerary.destinationName,
    arrivalDate: itinerary.arrivalDate,
    departureDate: itinerary.departureDate,
    durationDays: itinerary.durationDays,
    travellers: itinerary.travellers,
    accommodation: itinerary.accommodation?.trim().slice(0, 150) || null,
    transportMode: itinerary.transportMode,
    pace: itinerary.pace,
    legacyStatus,
    isSampleEstimate: Boolean(itinerary.isSampleEstimate),
    createdAtMs,
    updatedAtMs,
    startedAtMs: itinerary.startedAt ?? null,
    completedAtMs: itinerary.completedAt ?? null,
    days: daysPayload,
    unscheduledLocations: unscheduledPayload,
    visitedAttractionIds: visitedIds,
    visitedLocationSnapshots,
  };
}

export async function fetchCloudTrips(userId: string): Promise<SavedItinerary[]> {
  const client = getSupabaseClient();
  const [tripsRes, daysRes, locsRes, histRes] = await Promise.all([
    client.from('trips').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    client.from('itinerary_days').select('*').eq('user_id', userId),
    client.from('itinerary_locations').select('*').eq('user_id', userId),
    client
      .from('trip_status_history')
      .select('trip_id, previous_status, new_status, changed_at')
      .eq('user_id', userId)
      .eq('new_status', 'cancelled')
      .order('changed_at', { ascending: false }),
  ]);

  if (tripsRes.error) throw tripsRes.error;
  if (daysRes.error) throw daysRes.error;
  if (locsRes.error) throw locsRes.error;
  if (histRes.error) throw histRes.error;

  const daysByTrip = new Map<string, ItineraryDayRow[]>();
  for (const day of daysRes.data ?? []) {
    const arr = daysByTrip.get(day.trip_id) ?? [];
    arr.push(day);
    daysByTrip.set(day.trip_id, arr);
  }

  const locsByTrip = new Map<string, ItineraryLocationRow[]>();
  for (const loc of locsRes.data ?? []) {
    const arr = locsByTrip.get(loc.trip_id) ?? [];
    arr.push(loc);
    locsByTrip.set(loc.trip_id, arr);
  }

  const cancelledFromByTrip = new Map<string, 'upcoming' | 'ongoing'>();
  for (const row of histRes.data ?? []) {
    if (
      !cancelledFromByTrip.has(row.trip_id) &&
      (row.previous_status === 'upcoming' || row.previous_status === 'ongoing')
    ) {
      cancelledFromByTrip.set(row.trip_id, row.previous_status);
    }
  }

  return (tripsRes.data ?? []).map((trip) =>
    cloudTripToSavedItinerary(
      trip,
      daysByTrip.get(trip.id) ?? [],
      locsByTrip.get(trip.id) ?? [],
      cancelledFromByTrip.get(trip.id),
    ),
  );
}

export async function fetchSingleCloudTrip(
  userId: string,
  tripId: string,
): Promise<SavedItinerary | null> {
  const client = getSupabaseClient();
  const [tripRes, daysRes, locsRes, histRes] = await Promise.all([
    client.from('trips').select('*').eq('id', tripId).eq('user_id', userId).maybeSingle(),
    client.from('itinerary_days').select('*').eq('trip_id', tripId).eq('user_id', userId),
    client.from('itinerary_locations').select('*').eq('trip_id', tripId).eq('user_id', userId),
    client
      .from('trip_status_history')
      .select('previous_status, new_status, changed_at')
      .eq('trip_id', tripId)
      .eq('user_id', userId)
      .eq('new_status', 'cancelled')
      .order('changed_at', { ascending: false })
      .limit(1),
  ]);

  if (tripRes.error) throw tripRes.error;
  if (daysRes.error) throw daysRes.error;
  if (locsRes.error) throw locsRes.error;
  if (histRes.error) throw histRes.error;
  if (!tripRes.data) return null;

  const prevStatus = histRes.data?.[0]?.previous_status;
  const cancelledFromStatus =
    prevStatus === 'upcoming' || prevStatus === 'ongoing' ? prevStatus : undefined;

  return cloudTripToSavedItinerary(
    tripRes.data,
    daysRes.data ?? [],
    locsRes.data ?? [],
    cancelledFromStatus,
  );
}

export async function createCloudTrip(
  userId: string,
  itinerary: Omit<SavedItinerary, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<SavedItinerary> {
  const client = getSupabaseClient();
  const tripPayload: TripInsert = {
    user_id: userId,
    title: itinerary.name.trim().slice(0, 120) || `${itinerary.destinationName} Trip`,
    start_location: itinerary.startingLocation?.trim().slice(0, 120) || null,
    state_id: itinerary.stateId,
    state_name: itinerary.stateName,
    region_type: itinerary.regionType,
    destination_id: itinerary.destinationId,
    destination_name: itinerary.destinationName,
    start_date: itinerary.arrivalDate,
    end_date: itinerary.departureDate,
    duration_days: itinerary.durationDays,
    travellers: itinerary.travellers,
    accommodation: itinerary.accommodation?.trim().slice(0, 150) || null,
    transport_mode: itinerary.transportMode,
    travel_pace: itinerary.pace,
    status: 'upcoming',
    is_sample_estimate: itinerary.isSampleEstimate,
  };

  const { data: createdTrip, error: tripErr } = await client
    .from('trips')
    .insert(tripPayload)
    .select('*')
    .single();
  if (tripErr) throw tripErr;

  const dayRows: DayInsert[] = itinerary.days.map((day) => ({
    trip_id: createdTrip.id,
    user_id: userId,
    day_number: day.dayNumber,
    day_date: day.date,
    theme_zone: day.themeZone ?? '',
    meal_breaks: {
      ...(day.mealBreaks?.lunchEstimate ? { lunchEstimate: day.mealBreaks.lunchEstimate } : {}),
      ...(day.mealBreaks?.dinnerEstimate ? { dinnerEstimate: day.mealBreaks.dinnerEstimate } : {}),
    },
  }));

  let insertedDays: ItineraryDayRow[] = [];
  if (dayRows.length > 0) {
    const { data: dData, error: dErr } = await client
      .from('itinerary_days')
      .insert(dayRows)
      .select('*');
    if (dErr) throw dErr;
    insertedDays = dData ?? [];
  }

  const dayIdByNumber = new Map<number, string>(insertedDays.map((d) => [d.day_number, d.id]));
  const shortlistedSet = new Set(itinerary.shortlistedAttractionIds);
  const scheduledAttrIds = new Set<string>();
  const locRows: LocationInsert[] = [];

  for (const day of itinerary.days) {
    const dayId = dayIdByNumber.get(day.dayNumber);
    if (!dayId) continue;
    day.stops.forEach((stop, idx) => {
      scheduledAttrIds.add(stop.attractionId);
      const snap = buildLocationSnapshot(stop.attractionId);
      locRows.push({
        trip_id: createdTrip.id,
        itinerary_day_id: dayId,
        user_id: userId,
        attraction_id: stop.attractionId,
        location_name: snap.locationName,
        description: snap.description,
        category: snap.category,
        area: snap.area,
        zone: snap.zone,
        image_url: snap.imageUrl,
        latitude: snap.latitude,
        longitude: snap.longitude,
        start_time_estimate: stop.startTimeEstimate ?? null,
        duration_minutes: Math.max(1, Math.min(1440, Math.round(stop.durationMinutes || 60))),
        travel_time_from_prev_minutes: stop.travelTimeFromPrevMinutes ?? null,
        notes: stop.notes ?? null,
        sequence_order: idx,
        is_shortlisted: shortlistedSet.has(stop.attractionId),
        status: 'pending',
        visited_at: null,
        attraction_metadata: snap.attractionMetadata,
      });
    });
  }

  let unschedIdx = 0;
  const unschedSeen = new Set<string>();
  for (const attrId of itinerary.shortlistedAttractionIds) {
    if (!attrId || scheduledAttrIds.has(attrId) || unschedSeen.has(attrId)) continue;
    unschedSeen.add(attrId);
    const snap = buildLocationSnapshot(attrId);
    locRows.push({
      trip_id: createdTrip.id,
      itinerary_day_id: null,
      user_id: userId,
      attraction_id: attrId,
      location_name: snap.locationName,
      description: snap.description,
      category: snap.category,
      area: snap.area,
      zone: snap.zone,
      image_url: snap.imageUrl,
      latitude: snap.latitude,
      longitude: snap.longitude,
      duration_minutes: snap.durationMinutes,
      sequence_order: unschedIdx++,
      is_shortlisted: true,
      status: 'pending',
      visited_at: null,
      attraction_metadata: snap.attractionMetadata,
    });
  }

  let insertedLocs: ItineraryLocationRow[] = [];
  if (locRows.length > 0) {
    const { data: lData, error: lErr } = await client
      .from('itinerary_locations')
      .insert(locRows)
      .select('*');
    if (lErr) throw lErr;
    insertedLocs = lData ?? [];
  }

  return cloudTripToSavedItinerary(createdTrip, insertedDays, insertedLocs);
}

/**
 * Updates an active ('upcoming' or 'ongoing') cloud trip, reconciling days and locations
 * while preserving existing visit progress (status / visited_at) and respecting RLS day bounds.
 */
export async function updateCloudTrip(
  userId: string,
  itinerary: SavedItinerary,
): Promise<SavedItinerary> {
  const client = getSupabaseClient();

  // Fetch existing locations first so we preserve visit status/timestamps across day edits
  const { data: prevLocs, error: prevLocErr } = await client
    .from('itinerary_locations')
    .select('*')
    .eq('trip_id', itinerary.id)
    .eq('user_id', userId);
  if (prevLocErr) throw prevLocErr;

  const prevVisitByAttr = new Map<
    string,
    { status: LocationVisitStatus; visited_at: string | null }
  >();
  for (const loc of prevLocs ?? []) {
    if (loc.attraction_id && loc.status === 'visited') {
      prevVisitByAttr.set(loc.attraction_id, {
        status: loc.status,
        visited_at: loc.visited_at,
      });
    }
  }

  // Delete days that would exceed the new durationDays BEFORE updating trips (safe for shrink)
  const { error: pruneDaysErr } = await client
    .from('itinerary_days')
    .delete()
    .eq('trip_id', itinerary.id)
    .eq('user_id', userId)
    .gt('day_number', itinerary.durationDays);
  if (pruneDaysErr) throw pruneDaysErr;

  const tripPatch: TripUpdate = {
    title: itinerary.name.trim().slice(0, 120) || `${itinerary.destinationName} Trip`,
    start_location: itinerary.startingLocation?.trim().slice(0, 120) || null,
    state_id: itinerary.stateId,
    state_name: itinerary.stateName,
    region_type: itinerary.regionType,
    destination_id: itinerary.destinationId,
    destination_name: itinerary.destinationName,
    start_date: itinerary.arrivalDate,
    end_date: itinerary.departureDate,
    duration_days: itinerary.durationDays,
    travellers: itinerary.travellers,
    accommodation: itinerary.accommodation?.trim().slice(0, 150) || null,
    transport_mode: itinerary.transportMode,
    travel_pace: itinerary.pace,
    is_sample_estimate: itinerary.isSampleEstimate,
  };

  const { data: updatedTrip, error: tripErr } = await client
    .from('trips')
    .update(tripPatch)
    .eq('id', itinerary.id)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (tripErr) throw tripErr;

  // Replace days & locations cleanly within active trip bounds
  const { error: delLocsErr } = await client
    .from('itinerary_locations')
    .delete()
    .eq('trip_id', itinerary.id)
    .eq('user_id', userId);
  if (delLocsErr) throw delLocsErr;

  const { error: delDaysErr } = await client
    .from('itinerary_days')
    .delete()
    .eq('trip_id', itinerary.id)
    .eq('user_id', userId);
  if (delDaysErr) throw delDaysErr;

  const dayRows: DayInsert[] = itinerary.days.map((day) => ({
    trip_id: itinerary.id,
    user_id: userId,
    day_number: day.dayNumber,
    day_date: day.date,
    theme_zone: day.themeZone ?? '',
    meal_breaks: {
      ...(day.mealBreaks?.lunchEstimate ? { lunchEstimate: day.mealBreaks.lunchEstimate } : {}),
      ...(day.mealBreaks?.dinnerEstimate ? { dinnerEstimate: day.mealBreaks.dinnerEstimate } : {}),
    },
  }));

  let insertedDays: ItineraryDayRow[] = [];
  if (dayRows.length > 0) {
    const { data: dData, error: dErr } = await client
      .from('itinerary_days')
      .insert(dayRows)
      .select('*');
    if (dErr) throw dErr;
    insertedDays = dData ?? [];
  }

  const dayIdByNumber = new Map<number, string>(insertedDays.map((d) => [d.day_number, d.id]));
  const shortlistedSet = new Set(itinerary.shortlistedAttractionIds);
  const scheduledAttrIds = new Set<string>();
  const locRows: LocationInsert[] = [];

  for (const day of itinerary.days) {
    const dayId = dayIdByNumber.get(day.dayNumber);
    if (!dayId) continue;
    day.stops.forEach((stop, idx) => {
      scheduledAttrIds.add(stop.attractionId);
      const snap = buildLocationSnapshot(stop.attractionId);
      const prevVisit = prevVisitByAttr.get(stop.attractionId);
      locRows.push({
        trip_id: itinerary.id,
        itinerary_day_id: dayId,
        user_id: userId,
        attraction_id: stop.attractionId,
        location_name: snap.locationName,
        description: snap.description,
        category: snap.category,
        area: snap.area,
        zone: snap.zone,
        image_url: snap.imageUrl,
        latitude: snap.latitude,
        longitude: snap.longitude,
        start_time_estimate: stop.startTimeEstimate ?? null,
        duration_minutes: Math.max(1, Math.min(1440, Math.round(stop.durationMinutes || 60))),
        travel_time_from_prev_minutes: stop.travelTimeFromPrevMinutes ?? null,
        notes: stop.notes ?? null,
        sequence_order: idx,
        is_shortlisted: shortlistedSet.has(stop.attractionId),
        status: prevVisit?.status ?? 'pending',
        visited_at: prevVisit?.visited_at ?? null,
        attraction_metadata: snap.attractionMetadata,
      });
    });
  }

  let unschedIdx = 0;
  const unschedSeen = new Set<string>();
  for (const attrId of itinerary.shortlistedAttractionIds) {
    if (!attrId || scheduledAttrIds.has(attrId) || unschedSeen.has(attrId)) continue;
    unschedSeen.add(attrId);
    const snap = buildLocationSnapshot(attrId);
    const prevVisit = prevVisitByAttr.get(attrId);
    locRows.push({
      trip_id: itinerary.id,
      itinerary_day_id: null,
      user_id: userId,
      attraction_id: attrId,
      location_name: snap.locationName,
      description: snap.description,
      category: snap.category,
      area: snap.area,
      zone: snap.zone,
      image_url: snap.imageUrl,
      latitude: snap.latitude,
      longitude: snap.longitude,
      duration_minutes: snap.durationMinutes,
      sequence_order: unschedIdx++,
      is_shortlisted: true,
      status: prevVisit?.status ?? 'pending',
      visited_at: prevVisit?.visited_at ?? null,
      attraction_metadata: snap.attractionMetadata,
    });
  }

  let insertedLocs: ItineraryLocationRow[] = [];
  if (locRows.length > 0) {
    const { data: lData, error: lErr } = await client
      .from('itinerary_locations')
      .insert(locRows)
      .select('*');
    if (lErr) throw lErr;
    insertedLocs = lData ?? [];
  }

  return cloudTripToSavedItinerary(updatedTrip, insertedDays, insertedLocs);
}

export interface CloudActionResult {
  ok: boolean;
  error?: string;
}

function extractErrorDetails(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const code = 'code' in err && typeof err.code === 'string' ? err.code : '';
    const message = 'message' in err && typeof err.message === 'string' ? err.message : String(err);
    return { code, message };
  }
  return { code: '', message: String(err ?? '') };
}

export function isStaleOrConflictError(err: unknown): boolean {
  const { code, message } = extractErrorDetails(err);
  return (
    code === 'PGRST116' ||
    /invalid_status_transition|invalid transition|already in status|trip_not_found|0 rows|JSON object requested, multiple \(or no\) rows/i.test(
      message,
    )
  );
}

export function formatCloudError(err: unknown, fallback = 'Unable to save changes to cloud.'): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'You appear to be offline. Reconnect to save changes — nothing was modified.';
  }
  const { code, message } = extractErrorDetails(err);
  if (/failed to fetch|networkerror|load failed|fetch/i.test(message)) {
    return 'Network connection lost. Please reconnect and try again — no changes were saved.';
  }
  if (code === 'PGRST301' || /jwt expired|not_authenticated|invalid jwt|unauthorized/i.test(message)) {
    return 'Your session has expired. Please sign in again.';
  }
  if (/invalid_status_transition|invalid transition|already in status/i.test(message)) {
    return 'This trip status was already changed on another device or cannot transition that way. Syncing latest status.';
  }
  if (/trip_not_found/i.test(message)) {
    return 'This trip was not found or belongs to another account.';
  }
  if (code === 'PGRST116' || /0 rows|no\) rows/i.test(message)) {
    return 'This trip can no longer be edited because its status changed. Syncing latest state.';
  }
  return message || fallback;
}

export async function deleteCloudTrip(userId: string, tripId: string): Promise<void> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('trips')
    .delete()
    .eq('id', tripId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Only upcoming trips can be deleted. Ongoing trips can be cancelled instead.');
  }
}

export async function transitionCloudTripStatus(
  userId: string,
  tripId: string,
  newStatus: CloudTripStatus,
  reason?: string,
  review?: TripReviewJson,
): Promise<SavedItinerary> {
  const client = getSupabaseClient();
  const { error } = await client.rpc('transition_trip_status', {
    p_trip_id: tripId,
    p_new_status: newStatus,
    p_reason: reason ?? null,
    p_review: review ?? null,
  });
  if (error) throw error;

  const refreshed = await fetchSingleCloudTrip(userId, tripId);
  if (!refreshed) {
    throw new Error('Trip updated, but failed to reload refreshed state.');
  }
  return refreshed;
}

export async function updateCloudLocationVisitStatus(
  userId: string,
  locationId: string,
  status: LocationVisitStatus,
): Promise<ItineraryLocationRow> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('itinerary_locations')
    .update({
      status,
      visited_at: status === 'visited' ? new Date().toISOString() : null,
    })
    .eq('id', locationId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export interface GuestImportItemResult {
  legacyId: string;
  tripName: string;
  status: 'imported' | 'already_imported' | 'failed';
  cloudTripId?: string;
  error?: string;
}

/**
 * Imports a single guest SavedItinerary into Supabase using public.import_legacy_trip(),
 * then performs a read-back SELECT verification before marking the manifest verified.
 * Never deletes IndexedDB data.
 */
export async function importGuestTripToCloud(
  userId: string,
  itinerary: SavedItinerary,
): Promise<GuestImportItemResult> {
  const client = getSupabaseClient();
  const manifestEntry = migrationManifest.getOrCreate(userId, itinerary.id);
  const payload = buildLegacyImportPayload(itinerary, manifestEntry.migrationUuid);

  const { data, error } = await client.rpc('import_legacy_trip', {
    p_payload: payload,
  });

  if (error) {
    // Handle case where client manifest was lost and legacy_id already exists in cloud
    if (error.code === '23505' && /legacy_id_migration_uuid_mismatch/i.test(error.details ?? error.message)) {
      const { data: existing } = await client
        .from('trips')
        .select('id')
        .eq('user_id', userId)
        .eq('legacy_id', itinerary.id)
        .maybeSingle();
      if (existing) {
        migrationManifest.markVerified(userId, itinerary.id, existing.id);
        return {
          legacyId: itinerary.id,
          tripName: itinerary.name,
          status: 'already_imported',
          cloudTripId: existing.id,
        };
      }
    }
    return {
      legacyId: itinerary.id,
      tripName: itinerary.name,
      status: 'failed',
      error: error.message,
    };
  }

  const resultObj =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, Json>)
      : null;
  const cloudTripId = typeof resultObj?.trip_id === 'string' ? resultObj.trip_id : null;
  const rpcVerified = resultObj?.verified === true;

  if (!cloudTripId || !rpcVerified) {
    return {
      legacyId: itinerary.id,
      tripName: itinerary.name,
      status: 'failed',
      error: 'Import RPC did not return a verified trip ID.',
    };
  }

  // Client read-back verification via RLS-protected SELECT
  const readBack = await fetchSingleCloudTrip(userId, cloudTripId);
  if (!readBack) {
    return {
      legacyId: itinerary.id,
      tripName: itinerary.name,
      status: 'failed',
      error: 'Read-back verification failed: imported trip could not be queried.',
    };
  }

  migrationManifest.markVerified(userId, itinerary.id, cloudTripId);

  return {
    legacyId: itinerary.id,
    tripName: itinerary.name,
    status: resultObj?.already_verified === true ? 'already_imported' : 'imported',
    cloudTripId,
  };
}
