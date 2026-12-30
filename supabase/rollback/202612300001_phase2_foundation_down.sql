-- ============================================================================
-- LOKAL — Phase 2 Rollback Reference Script (DO NOT place in migrations/)
-- Reverses 202612300001_phase2_foundation.sql in reverse dependency order.
-- WARNING: Destructive if user data exists; run only with explicit approval.
-- ============================================================================

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP FUNCTION IF EXISTS public.import_legacy_trip(JSONB);
DROP FUNCTION IF EXISTS public.transition_trip_status(UUID, TEXT, TEXT, JSONB);
DROP FUNCTION IF EXISTS public.handle_new_user();

DROP TABLE IF EXISTS public.trip_status_history;
DROP TABLE IF EXISTS public.itinerary_locations;
DROP TABLE IF EXISTS public.itinerary_days;
DROP TABLE IF EXISTS public.trips;
DROP TABLE IF EXISTS public.travel_preferences;
DROP TABLE IF EXISTS public.profiles;

DROP FUNCTION IF EXISTS public.set_updated_at();
