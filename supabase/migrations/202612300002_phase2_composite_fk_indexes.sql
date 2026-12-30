-- Covering indexes matching composite ownership foreign key column order
CREATE INDEX IF NOT EXISTS idx_itinerary_days_fk_trip_owner
  ON public.itinerary_days (trip_id, user_id);

CREATE INDEX IF NOT EXISTS idx_itinerary_locations_fk_trip_owner
  ON public.itinerary_locations (trip_id, user_id);

CREATE INDEX IF NOT EXISTS idx_itinerary_locations_fk_day_trip_owner
  ON public.itinerary_locations (itinerary_day_id, trip_id, user_id)
  WHERE itinerary_day_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_trip_status_history_fk_trip_owner
  ON public.trip_status_history (trip_id, user_id);
