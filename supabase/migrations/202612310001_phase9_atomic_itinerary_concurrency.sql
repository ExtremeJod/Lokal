-- ============================================================================
-- LOKAL — Critical Data Integrity & Itinerary Reliability Migration
-- File: supabase/migrations/202612310001_phase9_atomic_itinerary_concurrency.sql
-- Target: PostgreSQL 15+ (Supabase)
-- Scope:
--   1. Optimistic concurrency version column + BEFORE UPDATE bump trigger on public.trips
--   2. Atomic SECURITY INVOKER RPC: public.create_cloud_trip(p_payload JSONB)
--   3. Atomic SECURITY INVOKER RPC: public.update_cloud_trip(p_trip_id UUID, p_expected_version BIGINT, p_payload JSONB)
--      with FOR UPDATE row locking, stale-version rejection, and stable
--      location-ID visit-progress preservation (never copying progress across
--      repeated occurrences of the same attraction).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Optimistic Concurrency Version Column & Monotonic Trigger on public.trips
-- ----------------------------------------------------------------------------
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1
  CHECK (version >= 1);

CREATE OR REPLACE FUNCTION public.bump_trip_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.version := OLD.version + 1;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_trip_version() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_trips_bump_version ON public.trips;
CREATE TRIGGER trg_trips_bump_version
  BEFORE UPDATE ON public.trips
  FOR EACH ROW EXECUTE FUNCTION public.bump_trip_version();

-- ----------------------------------------------------------------------------
-- 2. Atomic Cloud Trip Creation RPC (SECURITY INVOKER — preserves all RLS)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_cloud_trip(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid               UUID := auth.uid();
  v_trip              public.trips%ROWTYPE;
  v_title             TEXT;
  v_start_location    TEXT;
  v_state_id          TEXT;
  v_state_name        TEXT;
  v_region_type       TEXT;
  v_dest_id           TEXT;
  v_dest_name         TEXT;
  v_start_date        DATE;
  v_end_date          DATE;
  v_duration_days     INTEGER;
  v_travellers        INTEGER;
  v_accommodation     TEXT;
  v_transport_mode    TEXT;
  v_travel_pace       TEXT;
  v_is_sample         BOOLEAN;
  v_days_json         JSONB;
  v_unsched_json      JSONB;
  v_day_rec           RECORD;
  v_stop_rec          RECORD;
  v_unsched_rec       RECORD;
  v_day_number        INTEGER;
  v_day_date          DATE;
  v_theme_zone        TEXT;
  v_meal_breaks       JSONB;
  v_day_id            UUID;
  v_stop_idx          INTEGER;
  v_unsched_idx       INTEGER := 0;
  v_attr_id           TEXT;
  v_loc_name          TEXT;
  v_duration_mins     INTEGER;
  v_travel_mins       INTEGER;
  v_lat               DOUBLE PRECISION;
  v_lng               DOUBLE PRECISION;
  v_meta              JSONB;
  v_seen_unsched      TEXT[] := '{}'::text[];
  v_scheduled_attrs   TEXT[] := '{}'::text[];
  v_days_out          JSONB;
  v_locs_out          JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated: Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR pg_catalog.jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: Trip payload must be a JSON object.' USING ERRCODE = '22023';
  END IF;

  v_title          := pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'title', '')), 120);
  v_start_location := NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'startLocation', '')), 120), '');
  v_state_id       := pg_catalog.btrim(COALESCE(p_payload ->> 'stateId', ''));
  v_state_name     := pg_catalog.btrim(COALESCE(p_payload ->> 'stateName', ''));
  v_region_type    := pg_catalog.btrim(COALESCE(p_payload ->> 'regionType', ''));
  v_dest_id        := pg_catalog.btrim(COALESCE(p_payload ->> 'destinationId', ''));
  v_dest_name      := pg_catalog.btrim(COALESCE(p_payload ->> 'destinationName', ''));
  v_accommodation  := NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'accommodation', '')), 150), '');
  v_transport_mode := pg_catalog.btrim(COALESCE(p_payload ->> 'transportMode', ''));
  v_travel_pace    := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_payload ->> 'travelPace', '')), ''), 'Balanced');
  v_is_sample      := COALESCE((p_payload ->> 'isSampleEstimate')::boolean, FALSE);

  IF v_title = '' THEN
    RAISE EXCEPTION 'invalid_payload: Trip title is required.' USING ERRCODE = '22023';
  END IF;

  BEGIN
    v_start_date    := (p_payload ->> 'startDate')::date;
    v_end_date      := (p_payload ->> 'endDate')::date;
    v_duration_days := (p_payload ->> 'durationDays')::integer;
    v_travellers    := COALESCE((p_payload ->> 'travellers')::integer, 1);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'invalid_payload: Invalid trip dates, duration, or travellers.' USING ERRCODE = '22023';
  END;

  v_days_json    := COALESCE(p_payload -> 'days', '[]'::jsonb);
  v_unsched_json := COALESCE(p_payload -> 'unscheduledLocations', '[]'::jsonb);

  IF pg_catalog.jsonb_typeof(v_days_json) <> 'array' THEN
    RAISE EXCEPTION 'invalid_payload: days must be a JSON array.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_unsched_json) <> 'array' THEN
    RAISE EXCEPTION 'invalid_payload: unscheduledLocations must be a JSON array.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_array_length(v_days_json) > 30 THEN
    RAISE EXCEPTION 'invalid_payload: Trip cannot exceed 30 days.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_array_length(v_unsched_json) > 200 THEN
    RAISE EXCEPTION 'invalid_payload: Too many unscheduled locations.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.trips (
    user_id, title, start_location, state_id, state_name, region_type,
    destination_id, destination_name, start_date, end_date, duration_days,
    travellers, accommodation, transport_mode, travel_pace, status, is_sample_estimate
  ) VALUES (
    v_uid, v_title, v_start_location, v_state_id, v_state_name, v_region_type,
    v_dest_id, v_dest_name, v_start_date, v_end_date, v_duration_days,
    v_travellers, v_accommodation, v_transport_mode, v_travel_pace, 'upcoming', v_is_sample
  )
  RETURNING * INTO v_trip;

  FOR v_day_rec IN
    SELECT elem FROM pg_catalog.jsonb_array_elements(v_days_json) AS d(elem)
  LOOP
    IF pg_catalog.jsonb_typeof(v_day_rec.elem) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: Each itinerary day must be an object.' USING ERRCODE = '22023';
    END IF;

    v_day_number := (v_day_rec.elem ->> 'dayNumber')::integer;
    v_day_date   := (v_day_rec.elem ->> 'date')::date;
    v_theme_zone := pg_catalog.left(COALESCE(v_day_rec.elem ->> 'themeZone', ''), 160);
    v_meal_breaks := COALESCE(v_day_rec.elem -> 'mealBreaks', '{}'::jsonb);
    IF pg_catalog.jsonb_typeof(v_meal_breaks) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: mealBreaks must be a JSON object.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.itinerary_days (
      trip_id, user_id, day_number, day_date, theme_zone, meal_breaks
    ) VALUES (
      v_trip.id, v_uid, v_day_number, v_day_date, v_theme_zone, v_meal_breaks
    )
    RETURNING id INTO v_day_id;

    IF v_day_rec.elem ? 'stops' AND pg_catalog.jsonb_typeof(v_day_rec.elem -> 'stops') <> 'array' THEN
      RAISE EXCEPTION 'invalid_payload: Day stops must be a JSON array.' USING ERRCODE = '22023';
    END IF;

    v_stop_idx := 0;
    FOR v_stop_rec IN
      SELECT elem FROM pg_catalog.jsonb_array_elements(COALESCE(v_day_rec.elem -> 'stops', '[]'::jsonb)) AS s(elem)
    LOOP
      IF pg_catalog.jsonb_typeof(v_stop_rec.elem) <> 'object' THEN
        RAISE EXCEPTION 'invalid_payload: Each scheduled stop must be an object.' USING ERRCODE = '22023';
      END IF;

      v_attr_id       := NULLIF(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'attractionId', '')), '');
      v_loc_name      := pg_catalog.left(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'locationName', COALESCE(v_attr_id, ''))), 160);
      v_duration_mins := (v_stop_rec.elem ->> 'durationMinutes')::integer;
      v_travel_mins   := CASE WHEN v_stop_rec.elem ->> 'travelTimeFromPrevMinutes' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'travelTimeFromPrevMinutes')::integer
                              ELSE NULL END;
      v_lat           := CASE WHEN v_stop_rec.elem ->> 'latitude' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'latitude')::double precision
                              ELSE NULL END;
      v_lng           := CASE WHEN v_stop_rec.elem ->> 'longitude' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'longitude')::double precision
                              ELSE NULL END;
      v_meta          := COALESCE(v_stop_rec.elem -> 'attractionMetadata', '{}'::jsonb);

      IF v_attr_id IS NOT NULL THEN
        v_scheduled_attrs := pg_catalog.array_append(v_scheduled_attrs, v_attr_id);
      END IF;

      INSERT INTO public.itinerary_locations (
        trip_id, itinerary_day_id, user_id, attraction_id, location_name,
        description, category, area, zone, image_url, latitude, longitude,
        start_time_estimate, duration_minutes, travel_time_from_prev_minutes,
        notes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata
      ) VALUES (
        v_trip.id, v_day_id, v_uid, v_attr_id, v_loc_name,
        NULLIF(v_stop_rec.elem ->> 'description', ''),
        NULLIF(v_stop_rec.elem ->> 'category', ''),
        NULLIF(v_stop_rec.elem ->> 'area', ''),
        NULLIF(v_stop_rec.elem ->> 'zone', ''),
        NULLIF(v_stop_rec.elem ->> 'imageUrl', ''),
        v_lat, v_lng,
        NULLIF(v_stop_rec.elem ->> 'startTimeEstimate', ''),
        v_duration_mins, v_travel_mins,
        NULLIF(v_stop_rec.elem ->> 'notes', ''),
        v_stop_idx,
        COALESCE((v_stop_rec.elem ->> 'isShortlisted')::boolean, TRUE),
        'pending', NULL, v_meta
      );

      v_stop_idx := v_stop_idx + 1;
    END LOOP;
  END LOOP;

  FOR v_unsched_rec IN
    SELECT elem FROM pg_catalog.jsonb_array_elements(v_unsched_json) AS u(elem)
  LOOP
    IF pg_catalog.jsonb_typeof(v_unsched_rec.elem) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: Each unscheduled location must be an object.' USING ERRCODE = '22023';
    END IF;

    v_attr_id := NULLIF(pg_catalog.btrim(COALESCE(v_unsched_rec.elem ->> 'attractionId', '')), '');
    IF v_attr_id IS NULL OR v_attr_id = ANY(v_scheduled_attrs) OR v_attr_id = ANY(v_seen_unsched) THEN
      CONTINUE;
    END IF;
    v_seen_unsched := pg_catalog.array_append(v_seen_unsched, v_attr_id);

    v_loc_name      := pg_catalog.left(pg_catalog.btrim(COALESCE(v_unsched_rec.elem ->> 'locationName', v_attr_id)), 160);
    v_duration_mins := CASE WHEN v_unsched_rec.elem ->> 'durationMinutes' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'durationMinutes')::integer
                            ELSE NULL END;
    v_lat           := CASE WHEN v_unsched_rec.elem ->> 'latitude' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'latitude')::double precision
                            ELSE NULL END;
    v_lng           := CASE WHEN v_unsched_rec.elem ->> 'longitude' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'longitude')::double precision
                            ELSE NULL END;
    v_meta          := COALESCE(v_unsched_rec.elem -> 'attractionMetadata', '{}'::jsonb);

    INSERT INTO public.itinerary_locations (
      trip_id, itinerary_day_id, user_id, attraction_id, location_name,
      description, category, area, zone, image_url, latitude, longitude,
      duration_minutes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata
    ) VALUES (
      v_trip.id, NULL, v_uid, v_attr_id, v_loc_name,
      NULLIF(v_unsched_rec.elem ->> 'description', ''),
      NULLIF(v_unsched_rec.elem ->> 'category', ''),
      NULLIF(v_unsched_rec.elem ->> 'area', ''),
      NULLIF(v_unsched_rec.elem ->> 'zone', ''),
      NULLIF(v_unsched_rec.elem ->> 'imageUrl', ''),
      v_lat, v_lng,
      v_duration_mins, v_unsched_idx, TRUE, 'pending', NULL, v_meta
    );

    v_unsched_idx := v_unsched_idx + 1;
  END LOOP;

  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) ORDER BY d.day_number), '[]'::jsonb)
    INTO v_days_out
    FROM public.itinerary_days d
   WHERE d.trip_id = v_trip.id AND d.user_id = v_uid;

  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l) ORDER BY l.itinerary_day_id NULLS LAST, l.sequence_order), '[]'::jsonb)
    INTO v_locs_out
    FROM public.itinerary_locations l
   WHERE l.trip_id = v_trip.id AND l.user_id = v_uid;

  RETURN pg_catalog.jsonb_build_object(
    'trip', pg_catalog.to_jsonb(v_trip),
    'days', v_days_out,
    'locations', v_locs_out
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_cloud_trip(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_cloud_trip(JSONB) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Atomic Cloud Trip Update RPC with Optimistic Concurrency & Stable Stop Identity
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_cloud_trip(
  p_trip_id          UUID,
  p_expected_version BIGINT,
  p_payload          JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_uid               UUID := auth.uid();
  v_trip              public.trips%ROWTYPE;
  v_updated_trip      public.trips%ROWTYPE;
  v_existing_status   TEXT;
  v_title             TEXT;
  v_start_location    TEXT;
  v_state_id          TEXT;
  v_state_name        TEXT;
  v_region_type       TEXT;
  v_dest_id           TEXT;
  v_dest_name         TEXT;
  v_start_date        DATE;
  v_end_date          DATE;
  v_duration_days     INTEGER;
  v_travellers        INTEGER;
  v_accommodation     TEXT;
  v_transport_mode    TEXT;
  v_travel_pace       TEXT;
  v_is_sample         BOOLEAN;
  v_days_json         JSONB;
  v_unsched_json      JSONB;
  v_day_rec           RECORD;
  v_stop_rec          RECORD;
  v_unsched_rec       RECORD;
  v_day_number        INTEGER;
  v_day_date          DATE;
  v_theme_zone        TEXT;
  v_meal_breaks       JSONB;
  v_day_id            UUID;
  v_stop_idx          INTEGER;
  v_unsched_idx       INTEGER := 0;
  v_stop_id_text      TEXT;
  v_stop_uuid         UUID;
  v_legacy_stop_id    TEXT;
  v_matched_loc_id    UUID;
  v_inserted_loc_id   UUID;
  v_attr_id           TEXT;
  v_loc_name          TEXT;
  v_duration_mins     INTEGER;
  v_travel_mins       INTEGER;
  v_lat               DOUBLE PRECISION;
  v_lng               DOUBLE PRECISION;
  v_meta              JSONB;
  v_kept_loc_ids      UUID[] := '{}'::uuid[];
  v_scheduled_attrs   TEXT[] := '{}'::text[];
  v_seen_unsched      TEXT[] := '{}'::text[];
  v_days_out          JSONB;
  v_locs_out          JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated: Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF p_trip_id IS NULL THEN
    RAISE EXCEPTION 'invalid_payload: trip_id is required.' USING ERRCODE = '22023';
  END IF;

  IF p_expected_version IS NULL OR p_expected_version < 1 THEN
    RAISE EXCEPTION 'invalid_payload: expected_version must be a positive integer.' USING ERRCODE = '22023';
  END IF;

  IF p_payload IS NULL OR pg_catalog.jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload: Trip payload must be a JSON object.' USING ERRCODE = '22023';
  END IF;

  -- Acquire exclusive row lock on the trip so concurrent updates serialize cleanly
  SELECT * INTO v_trip
    FROM public.trips
   WHERE id = p_trip_id
     AND user_id = v_uid
     FOR UPDATE;

  IF NOT FOUND THEN
    SELECT status INTO v_existing_status
      FROM public.trips
     WHERE id = p_trip_id
       AND user_id = v_uid;

    IF FOUND AND v_existing_status NOT IN ('upcoming', 'ongoing') THEN
      RAISE EXCEPTION 'trip_not_editable: Trip in status "%" cannot be edited.', v_existing_status USING ERRCODE = '22023';
    END IF;

    RAISE EXCEPTION 'trip_not_found: Trip % not found or access denied.', p_trip_id USING ERRCODE = 'P0002';
  END IF;

  IF v_trip.status NOT IN ('upcoming', 'ongoing') THEN
    RAISE EXCEPTION 'trip_not_editable: Trip in status "%" cannot be edited.', v_trip.status USING ERRCODE = '22023';
  END IF;

  -- Optimistic concurrency check: reject stale writes atomically before mutating anything
  IF v_trip.version <> p_expected_version THEN
    RAISE EXCEPTION 'stale_trip_version: Expected version %, current version %.', p_expected_version, v_trip.version
      USING ERRCODE = '40001';
  END IF;

  v_title          := pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'title', '')), 120);
  v_start_location := NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'startLocation', '')), 120), '');
  v_state_id       := pg_catalog.btrim(COALESCE(p_payload ->> 'stateId', ''));
  v_state_name     := pg_catalog.btrim(COALESCE(p_payload ->> 'stateName', ''));
  v_region_type    := pg_catalog.btrim(COALESCE(p_payload ->> 'regionType', ''));
  v_dest_id        := pg_catalog.btrim(COALESCE(p_payload ->> 'destinationId', ''));
  v_dest_name      := pg_catalog.btrim(COALESCE(p_payload ->> 'destinationName', ''));
  v_accommodation  := NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_payload ->> 'accommodation', '')), 150), '');
  v_transport_mode := pg_catalog.btrim(COALESCE(p_payload ->> 'transportMode', ''));
  v_travel_pace    := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(p_payload ->> 'travelPace', '')), ''), 'Balanced');
  v_is_sample      := COALESCE((p_payload ->> 'isSampleEstimate')::boolean, FALSE);

  IF v_title = '' THEN
    RAISE EXCEPTION 'invalid_payload: Trip title is required.' USING ERRCODE = '22023';
  END IF;

  BEGIN
    v_start_date    := (p_payload ->> 'startDate')::date;
    v_end_date      := (p_payload ->> 'endDate')::date;
    v_duration_days := (p_payload ->> 'durationDays')::integer;
    v_travellers    := COALESCE((p_payload ->> 'travellers')::integer, 1);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'invalid_payload: Invalid trip dates, duration, or travellers.' USING ERRCODE = '22023';
  END;

  v_days_json    := COALESCE(p_payload -> 'days', '[]'::jsonb);
  v_unsched_json := COALESCE(p_payload -> 'unscheduledLocations', '[]'::jsonb);

  IF pg_catalog.jsonb_typeof(v_days_json) <> 'array' THEN
    RAISE EXCEPTION 'invalid_payload: days must be a JSON array.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_unsched_json) <> 'array' THEN
    RAISE EXCEPTION 'invalid_payload: unscheduledLocations must be a JSON array.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_array_length(v_days_json) > 30 THEN
    RAISE EXCEPTION 'invalid_payload: Trip cannot exceed 30 days.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_array_length(v_unsched_json) > 200 THEN
    RAISE EXCEPTION 'invalid_payload: Too many unscheduled locations.' USING ERRCODE = '22023';
  END IF;

  -- Step 1: Update trip metadata (trg_trips_bump_version increments version atomically)
  UPDATE public.trips
     SET title              = v_title,
         start_location     = v_start_location,
         state_id           = v_state_id,
         state_name         = v_state_name,
         region_type        = v_region_type,
         destination_id     = v_dest_id,
         destination_name   = v_dest_name,
         start_date         = v_start_date,
         end_date           = v_end_date,
         duration_days      = v_duration_days,
         travellers         = v_travellers,
         accommodation      = v_accommodation,
         transport_mode     = v_transport_mode,
         travel_pace        = v_travel_pace,
         is_sample_estimate = v_is_sample
   WHERE id = p_trip_id
     AND user_id = v_uid
  RETURNING * INTO v_updated_trip;

  -- Step 2 & 3: Upsert days in place and reconcile scheduled stops by stable location identity
  FOR v_day_rec IN
    SELECT elem FROM pg_catalog.jsonb_array_elements(v_days_json) AS d(elem)
  LOOP
    IF pg_catalog.jsonb_typeof(v_day_rec.elem) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: Each itinerary day must be an object.' USING ERRCODE = '22023';
    END IF;

    v_day_number := (v_day_rec.elem ->> 'dayNumber')::integer;
    v_day_date   := (v_day_rec.elem ->> 'date')::date;
    v_theme_zone := pg_catalog.left(COALESCE(v_day_rec.elem ->> 'themeZone', ''), 160);
    v_meal_breaks := COALESCE(v_day_rec.elem -> 'mealBreaks', '{}'::jsonb);
    IF pg_catalog.jsonb_typeof(v_meal_breaks) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: mealBreaks must be a JSON object.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.itinerary_days (
      trip_id, user_id, day_number, day_date, theme_zone, meal_breaks
    ) VALUES (
      p_trip_id, v_uid, v_day_number, v_day_date, v_theme_zone, v_meal_breaks
    )
    ON CONFLICT (trip_id, day_number) DO UPDATE
      SET day_date    = EXCLUDED.day_date,
          theme_zone  = EXCLUDED.theme_zone,
          meal_breaks = EXCLUDED.meal_breaks
    RETURNING id INTO v_day_id;

    IF v_day_rec.elem ? 'stops' AND pg_catalog.jsonb_typeof(v_day_rec.elem -> 'stops') <> 'array' THEN
      RAISE EXCEPTION 'invalid_payload: Day stops must be a JSON array.' USING ERRCODE = '22023';
    END IF;

    v_stop_idx := 0;
    FOR v_stop_rec IN
      SELECT elem FROM pg_catalog.jsonb_array_elements(COALESCE(v_day_rec.elem -> 'stops', '[]'::jsonb)) AS s(elem)
    LOOP
      IF pg_catalog.jsonb_typeof(v_stop_rec.elem) <> 'object' THEN
        RAISE EXCEPTION 'invalid_payload: Each scheduled stop must be an object.' USING ERRCODE = '22023';
      END IF;

      v_attr_id       := NULLIF(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'attractionId', '')), '');
      v_loc_name      := pg_catalog.left(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'locationName', COALESCE(v_attr_id, ''))), 160);
      v_duration_mins := (v_stop_rec.elem ->> 'durationMinutes')::integer;
      v_travel_mins   := CASE WHEN v_stop_rec.elem ->> 'travelTimeFromPrevMinutes' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'travelTimeFromPrevMinutes')::integer
                              ELSE NULL END;
      v_lat           := CASE WHEN v_stop_rec.elem ->> 'latitude' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'latitude')::double precision
                              ELSE NULL END;
      v_lng           := CASE WHEN v_stop_rec.elem ->> 'longitude' IS NOT NULL
                              THEN (v_stop_rec.elem ->> 'longitude')::double precision
                              ELSE NULL END;
      v_meta          := COALESCE(v_stop_rec.elem -> 'attractionMetadata', '{}'::jsonb);

      IF v_attr_id IS NOT NULL THEN
        v_scheduled_attrs := pg_catalog.array_append(v_scheduled_attrs, v_attr_id);
      END IF;

      -- Resolve stable identity ONLY by existing location UUID or legacy_stop_id.
      -- NEVER match by attraction_id so repeated attractions retain independent progress.
      v_matched_loc_id := NULL;
      v_stop_id_text   := NULLIF(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'id', '')), '');
      v_legacy_stop_id := NULLIF(pg_catalog.btrim(COALESCE(v_stop_rec.elem ->> 'legacyStopId', '')), '');

      IF v_stop_id_text IS NOT NULL
         AND v_stop_id_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN
        v_stop_uuid := v_stop_id_text::uuid;
        SELECT l.id INTO v_matched_loc_id
          FROM public.itinerary_locations l
         WHERE l.id = v_stop_uuid
           AND l.trip_id = p_trip_id
           AND l.user_id = v_uid
           AND l.attraction_id IS NOT DISTINCT FROM v_attr_id
           AND NOT (l.id = ANY(v_kept_loc_ids));
      END IF;

      IF v_matched_loc_id IS NULL AND v_legacy_stop_id IS NOT NULL THEN
        SELECT l.id INTO v_matched_loc_id
          FROM public.itinerary_locations l
         WHERE l.legacy_stop_id = v_legacy_stop_id
           AND l.trip_id = p_trip_id
           AND l.user_id = v_uid
           AND l.attraction_id IS NOT DISTINCT FROM v_attr_id
           AND NOT (l.id = ANY(v_kept_loc_ids));
      END IF;

      IF v_matched_loc_id IS NOT NULL THEN
        -- Update scheduling/details in place while preserving existing status & visited_at
        UPDATE public.itinerary_locations
           SET itinerary_day_id              = v_day_id,
               location_name                 = v_loc_name,
               description                   = NULLIF(v_stop_rec.elem ->> 'description', ''),
               category                      = NULLIF(v_stop_rec.elem ->> 'category', ''),
               area                          = NULLIF(v_stop_rec.elem ->> 'area', ''),
               zone                          = NULLIF(v_stop_rec.elem ->> 'zone', ''),
               image_url                     = NULLIF(v_stop_rec.elem ->> 'imageUrl', ''),
               latitude                      = v_lat,
               longitude                     = v_lng,
               start_time_estimate           = NULLIF(v_stop_rec.elem ->> 'startTimeEstimate', ''),
               duration_minutes              = v_duration_mins,
               travel_time_from_prev_minutes = v_travel_mins,
               notes                         = NULLIF(v_stop_rec.elem ->> 'notes', ''),
               sequence_order                = v_stop_idx,
               is_shortlisted                = COALESCE((v_stop_rec.elem ->> 'isShortlisted')::boolean, TRUE),
               attraction_metadata           = v_meta
         WHERE id = v_matched_loc_id
           AND trip_id = p_trip_id
           AND user_id = v_uid;

        v_kept_loc_ids := pg_catalog.array_append(v_kept_loc_ids, v_matched_loc_id);
      ELSE
        -- Newly added stop (or re-added after removal) always starts pending
        INSERT INTO public.itinerary_locations (
          trip_id, itinerary_day_id, user_id, attraction_id, location_name,
          description, category, area, zone, image_url, latitude, longitude,
          start_time_estimate, duration_minutes, travel_time_from_prev_minutes,
          notes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata
        ) VALUES (
          p_trip_id, v_day_id, v_uid, v_attr_id, v_loc_name,
          NULLIF(v_stop_rec.elem ->> 'description', ''),
          NULLIF(v_stop_rec.elem ->> 'category', ''),
          NULLIF(v_stop_rec.elem ->> 'area', ''),
          NULLIF(v_stop_rec.elem ->> 'zone', ''),
          NULLIF(v_stop_rec.elem ->> 'imageUrl', ''),
          v_lat, v_lng,
          NULLIF(v_stop_rec.elem ->> 'startTimeEstimate', ''),
          v_duration_mins, v_travel_mins,
          NULLIF(v_stop_rec.elem ->> 'notes', ''),
          v_stop_idx,
          COALESCE((v_stop_rec.elem ->> 'isShortlisted')::boolean, TRUE),
          'pending', NULL, v_meta
        )
        RETURNING id INTO v_inserted_loc_id;

        v_kept_loc_ids := pg_catalog.array_append(v_kept_loc_ids, v_inserted_loc_id);
      END IF;

      v_stop_idx := v_stop_idx + 1;
    END LOOP;
  END LOOP;

  -- Step 4: Reconcile unscheduled shortlisted locations (disjoint from scheduled attractions)
  -- First remove stale unscheduled rows whose attraction became scheduled or was removed
  DELETE FROM public.itinerary_locations
   WHERE trip_id = p_trip_id
     AND user_id = v_uid
     AND itinerary_day_id IS NULL
     AND NOT (id = ANY(v_kept_loc_ids))
     AND (
       attraction_id IS NULL
       OR attraction_id = ANY(v_scheduled_attrs)
     );

  FOR v_unsched_rec IN
    SELECT elem FROM pg_catalog.jsonb_array_elements(v_unsched_json) AS u(elem)
  LOOP
    IF pg_catalog.jsonb_typeof(v_unsched_rec.elem) <> 'object' THEN
      RAISE EXCEPTION 'invalid_payload: Each unscheduled location must be an object.' USING ERRCODE = '22023';
    END IF;

    v_attr_id := NULLIF(pg_catalog.btrim(COALESCE(v_unsched_rec.elem ->> 'attractionId', '')), '');
    IF v_attr_id IS NULL OR v_attr_id = ANY(v_scheduled_attrs) OR v_attr_id = ANY(v_seen_unsched) THEN
      CONTINUE;
    END IF;
    v_seen_unsched := pg_catalog.array_append(v_seen_unsched, v_attr_id);

    v_loc_name      := pg_catalog.left(pg_catalog.btrim(COALESCE(v_unsched_rec.elem ->> 'locationName', v_attr_id)), 160);
    v_duration_mins := CASE WHEN v_unsched_rec.elem ->> 'durationMinutes' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'durationMinutes')::integer
                            ELSE NULL END;
    v_lat           := CASE WHEN v_unsched_rec.elem ->> 'latitude' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'latitude')::double precision
                            ELSE NULL END;
    v_lng           := CASE WHEN v_unsched_rec.elem ->> 'longitude' IS NOT NULL
                            THEN (v_unsched_rec.elem ->> 'longitude')::double precision
                            ELSE NULL END;
    v_meta          := COALESCE(v_unsched_rec.elem -> 'attractionMetadata', '{}'::jsonb);

    -- Unscheduled rows are unique per (trip_id, attraction_id) WHERE itinerary_day_id IS NULL
    SELECT l.id INTO v_matched_loc_id
      FROM public.itinerary_locations l
     WHERE l.trip_id = p_trip_id
       AND l.user_id = v_uid
       AND l.itinerary_day_id IS NULL
       AND l.attraction_id = v_attr_id
       AND NOT (l.id = ANY(v_kept_loc_ids));

    IF v_matched_loc_id IS NOT NULL THEN
      UPDATE public.itinerary_locations
         SET location_name       = v_loc_name,
             description         = NULLIF(v_unsched_rec.elem ->> 'description', ''),
             category            = NULLIF(v_unsched_rec.elem ->> 'category', ''),
             area                = NULLIF(v_unsched_rec.elem ->> 'area', ''),
             zone                = NULLIF(v_unsched_rec.elem ->> 'zone', ''),
             image_url           = NULLIF(v_unsched_rec.elem ->> 'imageUrl', ''),
             latitude            = v_lat,
             longitude           = v_lng,
             duration_minutes    = v_duration_mins,
             sequence_order      = v_unsched_idx,
             is_shortlisted      = TRUE,
             attraction_metadata = v_meta
       WHERE id = v_matched_loc_id
         AND trip_id = p_trip_id
         AND user_id = v_uid;

      v_kept_loc_ids := pg_catalog.array_append(v_kept_loc_ids, v_matched_loc_id);
    ELSE
      INSERT INTO public.itinerary_locations (
        trip_id, itinerary_day_id, user_id, attraction_id, location_name,
        description, category, area, zone, image_url, latitude, longitude,
        duration_minutes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata
      ) VALUES (
        p_trip_id, NULL, v_uid, v_attr_id, v_loc_name,
        NULLIF(v_unsched_rec.elem ->> 'description', ''),
        NULLIF(v_unsched_rec.elem ->> 'category', ''),
        NULLIF(v_unsched_rec.elem ->> 'area', ''),
        NULLIF(v_unsched_rec.elem ->> 'zone', ''),
        NULLIF(v_unsched_rec.elem ->> 'imageUrl', ''),
        v_lat, v_lng,
        v_duration_mins, v_unsched_idx, TRUE, 'pending', NULL, v_meta
      )
      RETURNING id INTO v_inserted_loc_id;

      v_kept_loc_ids := pg_catalog.array_append(v_kept_loc_ids, v_inserted_loc_id);
    END IF;

    v_unsched_idx := v_unsched_idx + 1;
  END LOOP;

  -- Step 5: Delete removed stops & pruned days (zero orphaned records)
  DELETE FROM public.itinerary_locations
   WHERE trip_id = p_trip_id
     AND user_id = v_uid
     AND NOT (id = ANY(v_kept_loc_ids));

  DELETE FROM public.itinerary_days
   WHERE trip_id = p_trip_id
     AND user_id = v_uid
     AND day_number > v_duration_days;

  -- Return complete updated snapshot atomically
  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) ORDER BY d.day_number), '[]'::jsonb)
    INTO v_days_out
    FROM public.itinerary_days d
   WHERE d.trip_id = p_trip_id AND d.user_id = v_uid;

  SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l) ORDER BY l.itinerary_day_id NULLS LAST, l.sequence_order), '[]'::jsonb)
    INTO v_locs_out
    FROM public.itinerary_locations l
   WHERE l.trip_id = p_trip_id AND l.user_id = v_uid;

  RETURN pg_catalog.jsonb_build_object(
    'trip', pg_catalog.to_jsonb(v_updated_trip),
    'days', v_days_out,
    'locations', v_locs_out
  );
END;
$$;

REVOKE ALL ON FUNCTION public.update_cloud_trip(UUID, BIGINT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_cloud_trip(UUID, BIGINT, JSONB) TO authenticated;
