-- ============================================================================
-- LOKAL — Phase 2 Database Verification Suite (Non-destructive: ends in ROLLBACK)
-- Run in Supabase SQL Editor or via Supabase MCP after applying
-- supabase/migrations/202612300001_phase2_foundation.sql.
-- ============================================================================
BEGIN;

DO $$
DECLARE
  v_user_a UUID := '11111111-1111-4111-8111-111111111111';
  v_user_b UUID := '22222222-2222-4222-8222-222222222222';
  v_mig_1  UUID := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_mig_2  UUID := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_trip_a UUID;
  v_res    JSONB;
  v_trip   public.trips%ROWTYPE;
  v_cnt    INTEGER;
  v_failed BOOLEAN;
BEGIN
  -- 1. Verify RLS enabled on all 6 tables
  SELECT count(*) INTO v_cnt
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname IN ('profiles','travel_preferences','trips','itinerary_days','itinerary_locations','trip_status_history')
     AND c.relrowsecurity = TRUE;
  IF v_cnt <> 6 THEN
    RAISE EXCEPTION 'Expected RLS enabled on 6 tables, found %.', v_cnt;
  END IF;

  -- 2. Verify all 4 composite foreign keys exist
  SELECT count(*) INTO v_cnt
    FROM pg_constraint
   WHERE contype = 'f'
     AND conname IN (
       'fk_itinerary_days_trip_owner',
       'fk_itinerary_locations_trip_owner',
       'fk_itinerary_locations_day_trip_owner',
       'fk_trip_status_history_trip_owner'
     );
  IF v_cnt <> 4 THEN
    RAISE EXCEPTION 'Expected 4 composite FKs, found %.', v_cnt;
  END IF;

  -- 3. Verify handle_new_user() trigger + username collision suffix <= 30 chars
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase2_a@example.test', 'x', '{"username":"very_long_test_username_30char","full_name":"User A"}'::jsonb, now(), now()),
    (v_user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'phase2_b@example.test', 'x', '{"username":"VERY_LONG_TEST_USERNAME_30CHAR","full_name":"User B"}'::jsonb, now(), now());

  SELECT count(*) INTO v_cnt FROM public.profiles WHERE id IN (v_user_a, v_user_b) AND char_length(username) BETWEEN 3 AND 30;
  IF v_cnt <> 2 THEN
    RAISE EXCEPTION 'handle_new_user() did not create both valid profiles.';
  END IF;

  -- 4. Switch to authenticated User A and test import_legacy_trip + visitedAttractionIds
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_a, 'role', 'authenticated')::text, true);

  v_res := public.import_legacy_trip(jsonb_build_object(
    'migrationUuid', v_mig_1,
    'legacyId', 'trip-legacy-verify-1',
    'title', 'Udaipur Verification Trip',
    'stateId', 'rajasthan',
    'stateName', 'Rajasthan',
    'regionType', 'State',
    'destinationId', 'udaipur',
    'destinationName', 'Udaipur',
    'arrivalDate', '2026-11-12',
    'departureDate', '2026-11-13',
    'durationDays', 2,
    'travellers', 2,
    'transportMode', 'Car',
    'pace', 'Balanced',
    'legacyStatus', 'finalized',
    'isSampleEstimate', true,
    'createdAtMs', 1762905600000,
    'updatedAtMs', 1762905600000,
    'days', jsonb_build_array(jsonb_build_object(
      'dayNumber', 1,
      'date', '2026-11-12',
      'themeZone', 'Old City',
      'mealBreaks', jsonb_build_object('lunchEstimate', '1:00 PM'),
      'stops', jsonb_build_array(jsonb_build_object(
        'legacyStopId', 'stop-1',
        'attractionId', 'udp-city-palace',
        'locationName', 'City Palace',
        'startTimeEstimate', '09:30',
        'durationMinutes', 120
      ))
    )),
    'unscheduledLocations', jsonb_build_array(jsonb_build_object(
      'attractionId', 'udp-lake-pichola',
      'locationName', 'Lake Pichola',
      'durationMinutes', 90
    )),
    'visitedAttractionIds', jsonb_build_array('udp-city-palace', 'udp-city-palace', 'udp-visited-only')
  ));

  IF COALESCE((v_res ->> 'verified')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'import_legacy_trip did not return verified=true: %', v_res;
  END IF;
  v_trip_a := (v_res ->> 'trip_id')::UUID;

  -- Verify visited-only row + nullable visited_at
  SELECT count(*) INTO v_cnt FROM public.itinerary_locations
   WHERE trip_id = v_trip_a AND attraction_id = 'udp-visited-only'
     AND itinerary_day_id IS NULL AND is_shortlisted = FALSE
     AND status = 'visited' AND visited_at IS NULL;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'Visited-only location not created as expected.';
  END IF;

  -- 5. Verify direct INSERT into trip_status_history is blocked for authenticated
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.trip_status_history (trip_id, user_id, previous_status, new_status)
    VALUES (v_trip_a, v_user_a, 'upcoming', 'ongoing');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Direct INSERT into trip_status_history should have been denied.';
  END IF;

  -- 6. Verify transition_trip_status: upcoming -> ongoing -> completed, and terminal rejection
  v_trip := public.transition_trip_status(v_trip_a, 'ongoing');
  IF v_trip.status <> 'ongoing' OR v_trip.actual_start_at IS NULL THEN
    RAISE EXCEPTION 'Transition to ongoing failed.';
  END IF;
  v_trip := public.transition_trip_status(v_trip_a, 'completed', NULL, '{"rating":5,"summary":"Great"}'::jsonb);
  IF v_trip.status <> 'completed' OR v_trip.completed_at IS NULL THEN
    RAISE EXCEPTION 'Transition to completed failed.';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.transition_trip_status(v_trip_a, 'cancelled', 'too late');
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'Terminal state transition completed->cancelled should have failed.';
  END IF;

  -- 7. Verify post-import lifecycle-safe retry succeeds without overwriting completed status
  v_res := public.import_legacy_trip(jsonb_build_object(
    'migrationUuid', v_mig_1,
    'legacyId', 'trip-legacy-verify-1',
    'title', 'Udaipur Verification Trip',
    'stateId', 'rajasthan',
    'stateName', 'Rajasthan',
    'regionType', 'State',
    'destinationId', 'udaipur',
    'destinationName', 'Udaipur',
    'arrivalDate', '2026-11-12',
    'departureDate', '2026-11-13',
    'durationDays', 2,
    'travellers', 2,
    'transportMode', 'Car',
    'pace', 'Balanced',
    'legacyStatus', 'finalized',
    'isSampleEstimate', true,
    'createdAtMs', 1762905600000,
    'updatedAtMs', 1762905600000,
    'days', jsonb_build_array(jsonb_build_object(
      'dayNumber', 1,
      'date', '2026-11-12',
      'themeZone', 'Old City',
      'mealBreaks', jsonb_build_object('lunchEstimate', '1:00 PM'),
      'stops', jsonb_build_array(jsonb_build_object(
        'legacyStopId', 'stop-1',
        'attractionId', 'udp-city-palace',
        'locationName', 'City Palace',
        'startTimeEstimate', '09:30',
        'durationMinutes', 120
      ))
    )),
    'unscheduledLocations', jsonb_build_array(jsonb_build_object(
      'attractionId', 'udp-lake-pichola',
      'locationName', 'Lake Pichola',
      'durationMinutes', 90
    )),
    'visitedAttractionIds', jsonb_build_array('udp-city-palace', 'udp-city-palace', 'udp-visited-only')
  ));
  IF (v_res ->> 'already_verified')::boolean IS NOT TRUE
     OR (v_res ->> 'current_status') <> 'completed'
     OR (v_res ->> 'post_import_lifecycle_changed')::boolean IS NOT TRUE THEN
    RAISE EXCEPTION 'Post-import retry check failed: %', v_res;
  END IF;

  -- 8. Verify legacy_id conflict with different migration_uuid is rejected
  v_failed := FALSE;
  BEGIN
    PERFORM public.import_legacy_trip(jsonb_build_object(
      'migrationUuid', v_mig_2,
      'legacyId', 'trip-legacy-verify-1',
      'title', 'Udaipur Verification Trip',
      'stateId', 'rajasthan',
      'stateName', 'Rajasthan',
      'regionType', 'State',
      'destinationId', 'udaipur',
      'destinationName', 'Udaipur',
      'arrivalDate', '2026-11-12',
      'departureDate', '2026-11-13',
      'durationDays', 2,
      'travellers', 2,
      'transportMode', 'Car',
      'pace', 'Balanced',
      'legacyStatus', 'finalized',
      'isSampleEstimate', true,
      'createdAtMs', 1762905600000,
      'updatedAtMs', 1762905600000
    ));
  EXCEPTION WHEN unique_violation THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'legacy_id with different migration_uuid should have failed.';
  END IF;

  -- 9. Verify User B cannot read User A's trip or call transition_trip_status on it
  PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_user_b, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_cnt FROM public.trips WHERE id = v_trip_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'RLS isolation failed: User B saw User A trip.';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.transition_trip_status(v_trip_a, 'cancelled');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'User B transition_trip_status on User A trip should have failed.';
  END IF;

  RAISE NOTICE 'ALL PHASE 2 VERIFICATION CHECKS PASSED.';
END;
$$;

ROLLBACK;
