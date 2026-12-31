-- ============================================================================
-- LOKAL — Rollback for 202612310001_phase9_atomic_itinerary_concurrency.sql
-- Non-destructive: drops only the new RPCs, version trigger, and version column.
-- Preserves all trips, days, locations, status history, profiles, and RLS.
-- ============================================================================

DROP FUNCTION IF EXISTS public.update_cloud_trip(UUID, BIGINT, JSONB);
DROP FUNCTION IF EXISTS public.create_cloud_trip(JSONB);
DROP TRIGGER IF EXISTS trg_trips_bump_version ON public.trips;
DROP FUNCTION IF EXISTS public.bump_trip_version();
ALTER TABLE public.trips DROP COLUMN IF EXISTS version;
