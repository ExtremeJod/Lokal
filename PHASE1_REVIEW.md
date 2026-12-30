# LOKAL — Phase 1 Final Architecture, Schema & Security Spec

> **Status:** Review only — no `src/` edits, no DB tables/migrations applied, no frontend Supabase wiring, IndexedDB untouched, account deletion excluded from Phase 2.

---

## 1. Architecture & Attraction Data Source

- **Current storage (guest-only):** IndexedDB `lokal-travel-db` v1 (`sessions`, `itineraries`, `preferences` — note: `preferences` holds both key `'default'` (`UserPreferences`) and key `'active_trip'` (`ActiveTrip`)) + `localStorage` (`lokal_ui_*`).
- **No `attractions` DB table:** Destinations and attractions are static TypeScript modules (`src/data/destinations.ts`, `src/data/attractions/*.ts`). On save/migration, the frontend resolves `attractionId` via `getAttractionById()` and snapshots display/coordinate/metadata fields into `itinerary_locations`. Missing catalog IDs fall back to `location_name = attractionId` and `attraction_metadata = {"missingFromCatalog": true}`.
- **Excluded from migration:** `skippedAttractionIds` (never converted to pending stops), `swipeHistory` (never mapped to `trip_status_history`), `TutorialDismissalState`, `ActiveTrip` draft, and `UserPreferences.email`/`avatarDataUrl`.

---

## 2. Final ERD

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "id"
    AUTH_USERS ||--o| TRAVEL_PREFERENCES : "user_id"
    AUTH_USERS ||--o{ TRIPS : "user_id"
    TRIPS ||--o{ ITINERARY_DAYS : "FK (trip_id, user_id)"
    TRIPS ||--o{ ITINERARY_LOCATIONS : "FK (trip_id, user_id) always"
    ITINERARY_DAYS ||--o{ ITINERARY_LOCATIONS : "FK (day_id, trip_id, user_id) if day_id NOT NULL"
    TRIPS ||--o{ TRIP_STATUS_HISTORY : "FK (trip_id, user_id) append-only"
```

---

## 3. SQL Schema & Composite Foreign Keys (PostgreSQL 15+)

### Helper Trigger

```sql
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN NEW.updated_at := pg_catalog.now(); RETURN NEW; END;
$$;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
```

### Tables, Constraints, Composite FKs & Indexes

```sql
-- 1. profiles (email remains sourced solely from auth.users.email)
CREATE TABLE public.profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username     TEXT NOT NULL CHECK (username ~ '^[a-zA-Z0-9_]{3,30}$'),
  full_name    TEXT NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 100),
  avatar_url   TEXT CHECK (avatar_url IS NULL OR (char_length(avatar_url) <= 2048 AND (avatar_url ~ '^https?://' OR (avatar_url LIKE '/%' AND avatar_url NOT LIKE '//%')))),
  bio          TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  phone_number TEXT CHECK (phone_number IS NULL OR char_length(phone_number) <= 25),
  home_city    TEXT CHECK (home_city IS NULL OR char_length(home_city) <= 80),
  home_address TEXT CHECK (home_address IS NULL OR char_length(home_address) <= 200),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);
CREATE UNIQUE INDEX uq_profiles_username_lower ON public.profiles (pg_catalog.lower(username));
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. travel_preferences
CREATE TABLE public.travel_preferences (
  id                     UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id                UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_transport    TEXT CHECK (preferred_transport IS NULL OR preferred_transport IN ('Car','Bike','Public Transport','Walking','Other','Cab / Private Car','Auto-rickshaw & Walking','Self-drive / Scooter','Public Transit')),
  travel_style           TEXT CHECK (travel_style IS NULL OR char_length(travel_style) <= 60),
  preferred_budget       TEXT CHECK (preferred_budget IS NULL OR preferred_budget IN ('budget','moderate','comfort','luxury')),
  interests              TEXT[] NOT NULL DEFAULT '{}'::text[],
  preferred_destinations TEXT[] NOT NULL DEFAULT '{}'::text[],
  group_preference       TEXT CHECK (group_preference IS NULL OR group_preference IN ('solo','couple','family','friends','group')),
  default_pace           TEXT NOT NULL DEFAULT 'Balanced' CHECK (default_pace IN ('Relaxed','Balanced','Packed')),
  default_travellers     INTEGER NOT NULL DEFAULT 2 CHECK (default_travellers BETWEEN 1 AND 20),
  additional_preferences JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(additional_preferences) = 'object'),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);
CREATE TRIGGER trg_travel_preferences_updated_at BEFORE UPDATE ON public.travel_preferences FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. trips
CREATE TABLE public.trips (
  id                  UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  legacy_id           TEXT,
  migration_uuid      UUID,
  title               TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  start_location      TEXT CHECK (start_location IS NULL OR char_length(start_location) <= 120),
  state_id            TEXT NOT NULL CHECK (char_length(btrim(state_id)) BETWEEN 1 AND 60),
  state_name          TEXT NOT NULL CHECK (char_length(btrim(state_name)) BETWEEN 1 AND 80),
  region_type         TEXT NOT NULL CHECK (region_type IN ('State','Union Territory')),
  destination_id      TEXT NOT NULL CHECK (char_length(btrim(destination_id)) BETWEEN 1 AND 60),
  destination_name    TEXT NOT NULL CHECK (char_length(btrim(destination_name)) BETWEEN 1 AND 80),
  start_date          DATE NOT NULL,
  end_date            DATE NOT NULL,
  duration_days       INTEGER NOT NULL CHECK (duration_days BETWEEN 1 AND 30),
  travellers          INTEGER NOT NULL DEFAULT 1 CHECK (travellers BETWEEN 1 AND 20),
  accommodation       TEXT CHECK (accommodation IS NULL OR char_length(accommodation) <= 150),
  transport_mode      TEXT NOT NULL CHECK (transport_mode IN ('Car','Bike','Public Transport','Walking','Other','Cab / Private Car','Auto-rickshaw & Walking','Self-drive / Scooter','Public Transit')),
  travel_pace         TEXT NOT NULL DEFAULT 'Balanced' CHECK (travel_pace IN ('Relaxed','Balanced','Packed')),
  status              TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','ongoing','completed','cancelled')),
  legacy_status       TEXT CHECK (legacy_status IS NULL OR legacy_status IN ('planning','finalized','upcoming','in_progress','completed')),
  is_sample_estimate  BOOLEAN NOT NULL DEFAULT FALSE,
  actual_start_at     TIMESTAMPTZ,
  completed_at        TIMESTAMPTZ,
  cancelled_at        TIMESTAMPTZ,
  cancellation_reason TEXT CHECK (cancellation_reason IS NULL OR char_length(cancellation_reason) <= 500),
  trip_review         JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(trip_review) = 'object'),
  legacy_created_at   TIMESTAMPTZ,
  legacy_updated_at   TIMESTAMPTZ,
  imported_at         TIMESTAMPTZ,
  migration_verified_at TIMESTAMPTZ,
  migration_checksum  TEXT CHECK (migration_checksum IS NULL OR migration_checksum ~ '^[0-9a-f]{32}$'),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT uq_trips_id_user UNIQUE (id, user_id),
  CONSTRAINT uq_trips_user_migration_uuid UNIQUE (user_id, migration_uuid),
  CONSTRAINT chk_trips_legacy_id_len CHECK (legacy_id IS NULL OR char_length(btrim(legacy_id)) BETWEEN 1 AND 120),
  CONSTRAINT chk_trips_legacy_migration_pair CHECK ((legacy_id IS NULL) = (migration_uuid IS NULL)),
  CONSTRAINT chk_trips_migration_verified_requires_legacy CHECK (
    (migration_verified_at IS NULL AND migration_checksum IS NULL)
    OR (migration_verified_at IS NOT NULL AND migration_checksum IS NOT NULL AND migration_uuid IS NOT NULL)
  ),
  CONSTRAINT chk_trips_dates CHECK (end_date >= start_date),
  CONSTRAINT chk_trips_duration_matches_dates CHECK (duration_days = (end_date - start_date + 1)),
  CONSTRAINT chk_trips_status_timestamps CHECK (
    (status = 'upcoming'  AND actual_start_at IS NULL     AND completed_at IS NULL     AND cancelled_at IS NULL)
    OR (status = 'ongoing'   AND actual_start_at IS NOT NULL AND completed_at IS NULL     AND cancelled_at IS NULL)
    OR (status = 'completed' AND completed_at IS NOT NULL    AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL    AND completed_at IS NULL)
  )
);
CREATE UNIQUE INDEX uq_trips_user_legacy_id ON public.trips (user_id, legacy_id) WHERE legacy_id IS NOT NULL;
CREATE INDEX idx_trips_user_status_updated ON public.trips (user_id, status, updated_at DESC);
CREATE INDEX idx_trips_user_destination ON public.trips (user_id, destination_id);
CREATE TRIGGER trg_trips_updated_at BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. itinerary_days
CREATE TABLE public.itinerary_days (
  id          UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  trip_id     UUID NOT NULL,
  user_id     UUID NOT NULL,
  day_number  INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 30),
  day_date    DATE NOT NULL,
  theme_zone  TEXT NOT NULL DEFAULT '' CHECK (char_length(theme_zone) <= 160),
  title       TEXT CHECK (title IS NULL OR char_length(title) <= 120),
  meal_breaks JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(meal_breaks) = 'object'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT fk_itinerary_days_trip_owner
    FOREIGN KEY (trip_id, user_id) REFERENCES public.trips (id, user_id) ON DELETE CASCADE,
  CONSTRAINT uq_itinerary_days_id_trip_user UNIQUE (id, trip_id, user_id),
  CONSTRAINT uq_itinerary_days_trip_day_number UNIQUE (trip_id, day_number)
);
CREATE INDEX idx_itinerary_days_trip_order ON public.itinerary_days (trip_id, day_number);
CREATE INDEX idx_itinerary_days_user_trip ON public.itinerary_days (user_id, trip_id);
CREATE TRIGGER trg_itinerary_days_updated_at BEFORE UPDATE ON public.itinerary_days FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. itinerary_locations
CREATE TABLE public.itinerary_locations (
  id                            UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  trip_id                       UUID NOT NULL,
  itinerary_day_id              UUID, -- NULL = unscheduled/shortlisted attraction
  user_id                       UUID NOT NULL,
  legacy_stop_id                TEXT CHECK (legacy_stop_id IS NULL OR char_length(btrim(legacy_stop_id)) BETWEEN 1 AND 160),
  attraction_id                 TEXT CHECK (attraction_id IS NULL OR char_length(btrim(attraction_id)) BETWEEN 1 AND 120), -- static TS catalog ref (no DB attractions table)
  location_name                 TEXT NOT NULL CHECK (char_length(btrim(location_name)) BETWEEN 1 AND 160),
  description                   TEXT CHECK (description IS NULL OR char_length(description) <= 4000),
  category                      TEXT CHECK (category IS NULL OR category IN ('Historical','Nature','Adventure','Food','Culture','Shopping','Hidden Gems')),
  area                          TEXT CHECK (area IS NULL OR char_length(area) <= 120),
  zone                          TEXT CHECK (zone IS NULL OR char_length(zone) <= 120),
  image_url                     TEXT CHECK (image_url IS NULL OR (char_length(image_url) <= 2048 AND (image_url ~ '^https?://' OR (image_url LIKE '/%' AND image_url NOT LIKE '//%')))),
  latitude                      DOUBLE PRECISION CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude                     DOUBLE PRECISION CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  start_time_estimate           TEXT CHECK (start_time_estimate IS NULL OR start_time_estimate ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_minutes              INTEGER CHECK (duration_minutes IS NULL OR (duration_minutes > 0 AND duration_minutes <= 1440)),
  travel_time_from_prev_minutes INTEGER CHECK (travel_time_from_prev_minutes IS NULL OR (travel_time_from_prev_minutes >= 0 AND travel_time_from_prev_minutes <= 1440)),
  notes                         TEXT CHECK (notes IS NULL OR char_length(notes) <= 1000),
  sequence_order                INTEGER NOT NULL DEFAULT 0 CHECK (sequence_order >= 0),
  is_shortlisted                BOOLEAN NOT NULL DEFAULT TRUE,
  status                        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','visited')),
  visited_at                    TIMESTAMPTZ,
  attraction_metadata           JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(attraction_metadata) = 'object'),
  created_at                    TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at                    TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

  CONSTRAINT fk_itinerary_locations_trip_owner
    FOREIGN KEY (trip_id, user_id) REFERENCES public.trips (id, user_id) ON DELETE CASCADE,
  -- PG 15+ column-list SET NULL: deleting a day unschedules stops instead of failing on NOT NULL trip_id/user_id.
  -- MATCH SIMPLE skips this check when itinerary_day_id IS NULL; strictly enforces same trip+user when NOT NULL.
  CONSTRAINT fk_itinerary_locations_day_trip_owner
    FOREIGN KEY (itinerary_day_id, trip_id, user_id)
    REFERENCES public.itinerary_days (id, trip_id, user_id) ON DELETE SET NULL (itinerary_day_id),
  CONSTRAINT chk_itinerary_locations_scheduled_duration CHECK (itinerary_day_id IS NULL OR duration_minutes IS NOT NULL),
  CONSTRAINT chk_itinerary_locations_visited_consistency CHECK (status = 'visited' OR visited_at IS NULL),
  CONSTRAINT chk_itinerary_locations_coords_pair CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE UNIQUE INDEX uq_itinerary_locations_trip_legacy_stop
  ON public.itinerary_locations (trip_id, legacy_stop_id) WHERE legacy_stop_id IS NOT NULL;
CREATE UNIQUE INDEX uq_itinerary_locations_unscheduled_attraction
  ON public.itinerary_locations (trip_id, attraction_id) WHERE itinerary_day_id IS NULL AND attraction_id IS NOT NULL;
CREATE INDEX idx_itinerary_locations_trip_day_seq ON public.itinerary_locations (trip_id, itinerary_day_id, sequence_order);
CREATE INDEX idx_itinerary_locations_user_trip_status ON public.itinerary_locations (user_id, trip_id, status);
CREATE TRIGGER trg_itinerary_locations_updated_at BEFORE UPDATE ON public.itinerary_locations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. trip_status_history (append-only via SECURITY DEFINER RPCs)
CREATE TABLE public.trip_status_history (
  id              UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  trip_id         UUID NOT NULL,
  user_id         UUID NOT NULL,
  previous_status TEXT CHECK (previous_status IS NULL OR previous_status IN ('upcoming','ongoing','completed','cancelled')),
  new_status      TEXT NOT NULL CHECK (new_status IN ('upcoming','ongoing','completed','cancelled')),
  changed_at      TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  reason          TEXT CHECK (reason IS NULL OR char_length(reason) <= 500),

  CONSTRAINT fk_trip_status_history_trip_owner
    FOREIGN KEY (trip_id, user_id) REFERENCES public.trips (id, user_id) ON DELETE CASCADE,
  CONSTRAINT chk_trip_status_history_distinct CHECK (previous_status IS NULL OR previous_status <> new_status)
);
CREATE INDEX idx_trip_status_history_trip_changed ON public.trip_status_history (trip_id, changed_at DESC);
CREATE INDEX idx_trip_status_history_user_changed ON public.trip_status_history (user_id, changed_at DESC);
```

### Profile Bootstrap Trigger (`handle_new_user` + `auth.users` Trigger)

- **Metadata validation:** Checks `jsonb_typeof(...) = 'string'` before reading each metadata key (never stringifying objects/arrays/numbers), strips ASCII control chars (`[\x00-\x1F\x7F]`), trims whitespace, enforces length bounds (`full_name <= 100`, `phone_number <= 25`, `avatar_url <= 2048`), validates `avatar_url` against `https?://` or safe relative `/...` (rejecting `//...`), and derives a valid `username` matching `^[a-zA-Z0-9_]{3,30}$`.
- **Username uniqueness & 30-char guarantee:** Tries `v_base` first (3–30 chars). On `unique_violation` scoped strictly to `uq_profiles_username_lower` (via `GET STACKED DIAGNOSTICS ... CONSTRAINT_NAME`; any other error is re-raised), builds `left(v_base, 21) || '_' || <8-hex>` (guaranteed 12–30 chars, always matching `^[a-zA-Z0-9_]{3,30}$`) using UUID hex then MD5-salted suffixes up to 8 retries.
- **Verified insertion & failure semantics:** Explicitly verifies `EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id)` after insertion before returning `NEW`. Because `on_auth_user_created` executes `AFTER INSERT` inside the `auth.users` transaction, any uncaught error rolls back the entire signup atomically — preventing orphaned `auth.users` rows without profiles.

```sql
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_meta         JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
  v_raw_username TEXT;
  v_base         TEXT;
  v_candidate    TEXT;
  v_full_name    TEXT;
  v_phone        TEXT;
  v_avatar       TEXT;
  v_constraint   TEXT;
  v_inserted     BOOLEAN := FALSE;
  v_attempt      INTEGER := 0;
BEGIN
  IF pg_catalog.jsonb_typeof(v_meta) <> 'object' THEN
    v_meta := '{}'::jsonb;
  END IF;

  -- Strictly validate string metadata types & sanitize
  v_full_name := CASE
    WHEN pg_catalog.jsonb_typeof(v_meta -> 'full_name') = 'string' THEN
      pg_catalog.left(
        pg_catalog.btrim(pg_catalog.regexp_replace(v_meta ->> 'full_name', E'[\\x00-\\x1F\\x7F]+', ' ', 'g')),
        100
      )
    ELSE ''
  END;

  v_phone := CASE
    WHEN pg_catalog.jsonb_typeof(v_meta -> 'phone_number') = 'string' THEN
      NULLIF(
        pg_catalog.left(
          pg_catalog.btrim(pg_catalog.regexp_replace(v_meta ->> 'phone_number', E'[\\x00-\\x1F\\x7F]+', '', 'g')),
          25
        ),
        ''
      )
    ELSE NULL
  END;

  v_avatar := CASE
    WHEN pg_catalog.jsonb_typeof(v_meta -> 'avatar_url') = 'string' THEN
      NULLIF(pg_catalog.btrim(v_meta ->> 'avatar_url'), '')
    ELSE NULL
  END;
  IF v_avatar IS NOT NULL
     AND (pg_catalog.char_length(v_avatar) > 2048
          OR NOT (v_avatar ~ '^https?://' OR (v_avatar LIKE '/%' AND v_avatar NOT LIKE '//%'))) THEN
    v_avatar := NULL;
  END IF;

  -- Derive base username strictly matching ^[a-zA-Z0-9_]{3,30}$
  v_raw_username := CASE
    WHEN pg_catalog.jsonb_typeof(v_meta -> 'username') = 'string' THEN pg_catalog.btrim(v_meta ->> 'username')
    ELSE ''
  END;
  IF v_raw_username ~ '^[a-zA-Z0-9_]{3,30}$' THEN
    v_base := v_raw_username;
  ELSE
    v_base := pg_catalog.left(pg_catalog.regexp_replace(v_raw_username, '[^a-zA-Z0-9_]', '', 'g'), 21);
    IF pg_catalog.char_length(v_base) < 3 THEN
      v_base := 'traveler_' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 12); -- 21 chars
    END IF;
  END IF;

  -- Insert profile; resolve ONLY uq_profiles_username_lower collisions within <= 30 chars
  WHILE NOT v_inserted AND v_attempt < 9 LOOP
    IF v_attempt = 0 THEN
      v_candidate := v_base; -- 3..30 chars
    ELSIF v_attempt = 1 THEN
      -- left(v_base, 21) is 3..21 chars; + '_' (1) + 8 hex = 12..30 chars
      v_candidate := pg_catalog.left(v_base, 21) || '_' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 8);
    ELSE
      v_candidate := pg_catalog.left(v_base, 21) || '_' || pg_catalog.substr(pg_catalog.md5(NEW.id::text || ':' || v_attempt::text), 1, 8);
    END IF;

    BEGIN
      INSERT INTO public.profiles (id, username, full_name, phone_number, avatar_url)
      VALUES (NEW.id, v_candidate, v_full_name, v_phone, v_avatar)
      ON CONFLICT (id) DO NOTHING;
      v_inserted := TRUE;
    EXCEPTION
      WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        IF v_constraint = 'uq_profiles_username_lower' THEN
          v_attempt := v_attempt + 1;
        ELSE
          RAISE;
        END IF;
    END;
  END LOOP;

  IF NOT v_inserted OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RAISE EXCEPTION 'Profile bootstrap failed for user % after % username attempt(s).', NEW.id, v_attempt
      USING ERRCODE = '23505';
  END IF;

  -- Bootstrap travel_preferences row in the same transaction
  INSERT INTO public.travel_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
```

---

## 4. JSONB Object Defaults & Schemas

All `JSONB` columns default to **`'{}'::jsonb`** (JSON object, never `[]`) with `jsonb_typeof(...) = 'object'`. Array fields (`interests`, `preferred_destinations`) use native PostgreSQL `TEXT[] DEFAULT '{}'::text[]`.

| Column | Default | Intended JSON Object Shape |
| --- | --- | --- |
| `travel_preferences.additional_preferences` | `'{}'::jsonb` | `{ "dietaryNeeds"?, "accessibilityNotes"?, "accommodationStyle"?, "preferredStartTime"?, "languagePreferences"?: string[], "customNotes"? }` |
| `trips.trip_review` | `'{}'::jsonb` | `{ "rating"?: 1..5, "summary"?, "highlights"?: string[], "wouldRevisit"?: boolean, "tipsForOthers"?, "submittedAt"?: ISO8601 }` |
| `itinerary_days.meal_breaks` | `'{}'::jsonb` | Verified against `src/types/travel.ts:133-142` (`ItineraryDay.mealBreaks: { lunchEstimate: string; dinnerEstimate?: string }`): stores `{ "lunchEstimate": string, "dinnerEstimate"?: string }`; defaults to `'{}'::jsonb` only when omitted on non-legacy inserts or corrupted legacy records (never fabricates a lunch estimate). |
| `itinerary_locations.attraction_metadata` | `'{}'::jsonb` | `{ "suggestedTime"?, "entryFee"?, "feeVerified"?, "openingTime"?, "closingTime"?, "weeklyClosedOn"?, "contactNumber"?, "enquiryHours"?, "address"?, "bestSeasons"?, "seasonalNote"?, "popularityRank"?, "tip"?, "missingFromCatalog"?, "legacyVisitedWithoutTimestamp"? }` |

---

## 5. Complete Lossless Field Mapping

| TypeScript Source | PostgreSQL Target | Type / Mapping Rule |
| --- | --- | --- |
| `SavedItinerary.id` | `trips.legacy_id` (+ client-persisted `migration_uuid`) | `TEXT` / `UUID` (separate columns) |
| `name`, `startingLocation`, `accommodation` | `title`, `start_location`, `accommodation` | `TEXT` |
| `stateId`, `stateName`, `regionType` | `state_id`, `state_name`, `region_type` | `TEXT` (`'State' \| 'Union Territory'`) |
| `destinationId`, `destinationName` | `destination_id`, `destination_name` | `TEXT` |
| `arrivalDate`, `departureDate`, `durationDays`, `travellers` | `start_date`, `end_date`, `duration_days`, `travellers` | `DATE`, `DATE`, `INTEGER`, `INTEGER` |
| `transportMode`, `pace`, `isSampleEstimate` | `transport_mode`, `travel_pace`, `is_sample_estimate` | `TEXT`, `TEXT`, `BOOLEAN` |
| `status` | `status` + `legacy_status` | `planning`/`finalized`/`upcoming` → `upcoming` (no date inference); `in_progress` → `ongoing`; `completed` → `completed` |
| `startedAt`, `completedAt` | `actual_start_at`, `completed_at` | `TIMESTAMPTZ` (if legacy `in_progress`/`completed` lacks timestamp, fallback to `legacy_created_at`/`legacy_updated_at` and log in `trip_status_history.reason`) |
| `createdAt`, `updatedAt` | `legacy_created_at`, `legacy_updated_at` | `TIMESTAMPTZ` (separate from DB `created_at`/`updated_at`/`imported_at`) |
| `ItineraryDay.{dayNumber, date, themeZone, mealBreaks}` | `itinerary_days.{day_number, day_date, theme_zone, meal_breaks}` | `INTEGER`, `DATE`, `TEXT`, `JSONB` (`src/types/travel.ts:133-142` defines `mealBreaks: { lunchEstimate: string; dinnerEstimate?: string }`; preserved verbatim if present, `'{}'::jsonb` if absent in legacy data without fabricating values) |
| `ScheduledStop.{id, attractionId, startTimeEstimate, durationMinutes, travelTimeFromPrevMinutes, notes}` + array index | `itinerary_locations.{legacy_stop_id, attraction_id, start_time_estimate, duration_minutes, travel_time_from_prev_minutes, notes, sequence_order}` | `TEXT`, `TEXT`, `TEXT`, `INTEGER`, `INTEGER`, `TEXT`, `INTEGER` |
| Static `Attraction.{name, description, category, area, zone, image, coordinates, ...}` | `itinerary_locations.{location_name, description, category, area, zone, image_url, latitude, longitude, attraction_metadata}` | Snapshotted from `src/data/attractions/*.ts` |
| `shortlistedAttractionIds` | `itinerary_locations.is_shortlisted = TRUE` | Scheduled stops set flag; unscheduled shortlisted IDs get `itinerary_day_id = NULL` rows |
| `visitedAttractionIds` | `itinerary_locations.status = 'visited', visited_at = NULL` | Matching stops/shortlisted rows marked visited; visited-only IDs get `itinerary_day_id = NULL, is_shortlisted = FALSE` rows |
| `UserPreferences.{displayName, homeCity, homeAddress, defaultPace, defaultTravellers}` | `profiles` + `travel_preferences` | Opt-in only if server fields are empty |

---

## 6. Table & Column GRANTs (Separate from RLS)

GRANTs and RLS are enforced independently; both must pass. `anon` has **zero** table privileges.

```sql
REVOKE ALL ON TABLE
  public.profiles, public.travel_preferences, public.trips,
  public.itinerary_days, public.itinerary_locations, public.trip_status_history
FROM PUBLIC, anon, authenticated;

-- profiles: read own; update mutable fields only; INSERT via auth trigger; DELETE revoked
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (username, full_name, avatar_url, bio, phone_number, home_city, home_address)
  ON public.profiles TO authenticated;

-- travel_preferences
GRANT SELECT, DELETE ON public.travel_preferences TO authenticated;
GRANT INSERT (user_id, preferred_transport, travel_style, preferred_budget, interests, preferred_destinations, group_preference, default_pace, default_travellers, additional_preferences)
  ON public.travel_preferences TO authenticated;
GRANT UPDATE (preferred_transport, travel_style, preferred_budget, interests, preferred_destinations, group_preference, default_pace, default_travellers, additional_preferences)
  ON public.travel_preferences TO authenticated;

-- trips: lifecycle columns (status, actual_start_at, completed_at, cancelled_at, cancellation_reason, trip_review)
-- and migration/identity columns are NOT directly updatable; lifecycle changes happen ONLY via transition_trip_status().
GRANT SELECT, DELETE ON public.trips TO authenticated;
GRANT INSERT (user_id, title, start_location, state_id, state_name, region_type, destination_id, destination_name, start_date, end_date, duration_days, travellers, accommodation, transport_mode, travel_pace, status, is_sample_estimate)
  ON public.trips TO authenticated;
GRANT UPDATE (title, start_location, state_id, state_name, region_type, destination_id, destination_name, start_date, end_date, duration_days, travellers, accommodation, transport_mode, travel_pace, is_sample_estimate)
  ON public.trips TO authenticated;

-- itinerary_days (no UPDATE on trip_id/user_id)
GRANT SELECT, DELETE ON public.itinerary_days TO authenticated;
GRANT INSERT (trip_id, user_id, day_number, day_date, theme_zone, title, meal_breaks)
  ON public.itinerary_days TO authenticated;
GRANT UPDATE (day_number, day_date, theme_zone, title, meal_breaks)
  ON public.itinerary_days TO authenticated;

-- itinerary_locations (no UPDATE on trip_id/user_id/legacy_stop_id)
GRANT SELECT, DELETE ON public.itinerary_locations TO authenticated;
GRANT INSERT (trip_id, itinerary_day_id, user_id, attraction_id, location_name, description, category, area, zone, image_url, latitude, longitude, start_time_estimate, duration_minutes, travel_time_from_prev_minutes, notes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata)
  ON public.itinerary_locations TO authenticated;
GRANT UPDATE (itinerary_day_id, location_name, description, category, area, zone, image_url, latitude, longitude, start_time_estimate, duration_minutes, travel_time_from_prev_minutes, notes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata)
  ON public.itinerary_locations TO authenticated;

-- trip_status_history: strictly READ-ONLY for authenticated clients
GRANT SELECT ON public.trip_status_history TO authenticated;
```

---

## 7. Complete Row Level Security (RLS) Policies

Standard `ENABLE ROW LEVEL SECURITY` (without `FORCE`) lets `SECURITY DEFINER` RPCs owned by `postgres` write `trip_status_history` and import legacy trips while bounding all `authenticated`/`anon` queries.

```sql
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.travel_preferences  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_status_history ENABLE ROW LEVEL SECURITY;

-- profiles (no INSERT/DELETE policies for authenticated)
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- travel_preferences
CREATE POLICY travel_prefs_select_own ON public.travel_preferences FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY travel_prefs_insert_own ON public.travel_preferences FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY travel_prefs_update_own ON public.travel_preferences FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY travel_prefs_delete_own ON public.travel_preferences FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- trips (direct INSERT = fresh 'upcoming' only; UPDATE = active only; DELETE = 'upcoming' only)
CREATE POLICY trips_select_own ON public.trips FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY trips_insert_own ON public.trips FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid()) AND status = 'upcoming'
    AND actual_start_at IS NULL AND completed_at IS NULL AND cancelled_at IS NULL
    AND legacy_id IS NULL AND migration_uuid IS NULL AND legacy_status IS NULL
    AND imported_at IS NULL AND migration_verified_at IS NULL AND migration_checksum IS NULL
  );
CREATE POLICY trips_update_own_active ON public.trips FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status IN ('upcoming','ongoing'))
  WITH CHECK (user_id = (SELECT auth.uid()) AND status IN ('upcoming','ongoing'));
CREATE POLICY trips_delete_own_upcoming ON public.trips FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status = 'upcoming');

-- itinerary_days (nested trip ownership + editable state check)
CREATE POLICY days_select_own ON public.itinerary_days FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t WHERE t.id = itinerary_days.trip_id AND t.user_id = (SELECT auth.uid())
  ));
CREATE POLICY days_insert_own ON public.itinerary_days FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = itinerary_days.trip_id
      AND t.user_id = (SELECT auth.uid())
      AND t.status IN ('upcoming','ongoing')
      AND itinerary_days.day_number <= t.duration_days
      AND itinerary_days.day_date BETWEEN t.start_date AND t.end_date
  ));
CREATE POLICY days_update_own ON public.itinerary_days FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t WHERE t.id = itinerary_days.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
  ))
  WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = itinerary_days.trip_id
      AND t.user_id = (SELECT auth.uid())
      AND t.status IN ('upcoming','ongoing')
      AND itinerary_days.day_number <= t.duration_days
      AND itinerary_days.day_date BETWEEN t.start_date AND t.end_date
  ));
CREATE POLICY days_delete_own ON public.itinerary_days FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t WHERE t.id = itinerary_days.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
  ));

-- itinerary_locations (trip ALWAYS validated; day validated ONLY when itinerary_day_id IS NOT NULL)
CREATE POLICY locs_select_own ON public.itinerary_locations FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t WHERE t.id = itinerary_locations.trip_id AND t.user_id = (SELECT auth.uid())
  ));
CREATE POLICY locs_insert_own ON public.itinerary_locations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = itinerary_locations.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
    )
    AND (
      itinerary_day_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.itinerary_days d
        WHERE d.id = itinerary_locations.itinerary_day_id
          AND d.trip_id = itinerary_locations.trip_id
          AND d.user_id = (SELECT auth.uid())
      )
    )
  );
CREATE POLICY locs_update_own ON public.itinerary_locations FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = itinerary_locations.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
  ))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = itinerary_locations.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
    )
    AND (
      itinerary_day_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.itinerary_days d
        WHERE d.id = itinerary_locations.itinerary_day_id
          AND d.trip_id = itinerary_locations.trip_id
          AND d.user_id = (SELECT auth.uid())
      )
    )
  );
CREATE POLICY locs_delete_own ON public.itinerary_locations FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t
    WHERE t.id = itinerary_locations.trip_id AND t.user_id = (SELECT auth.uid()) AND t.status IN ('upcoming','ongoing')
  ));

-- trip_status_history (SELECT own only; NO INSERT/UPDATE/DELETE policies)
CREATE POLICY history_select_own ON public.trip_status_history FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM public.trips t WHERE t.id = trip_status_history.trip_id AND t.user_id = (SELECT auth.uid())
  ));
```

---

## 8. Atomic Lifecycle Transition RPC (`transition_trip_status`)

- **Allowed graph:** `upcoming → ongoing | cancelled`, `ongoing → completed | cancelled`; `completed` and `cancelled` are **terminal**.
- **Fixes:** No `changed_at` on `trips` (only on `trip_status_history`); `FOR UPDATE` row lock; owner check; rejects invalid/repeated transitions; no blanket exception swallowing; `SECURITY DEFINER SET search_path = pg_catalog, public`; `EXECUTE` granted only to `authenticated`.

```sql
CREATE OR REPLACE FUNCTION public.transition_trip_status(
  p_trip_id    UUID,
  p_new_status TEXT,
  p_reason     TEXT DEFAULT NULL,
  p_review     JSONB DEFAULT NULL
)
RETURNS public.trips
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid     UUID := auth.uid();
  v_trip    public.trips%ROWTYPE;
  v_updated public.trips%ROWTYPE;
  v_now     TIMESTAMPTZ;
  v_reason  TEXT := NULLIF(pg_catalog.btrim(p_reason), '');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  IF p_trip_id IS NULL THEN
    RAISE EXCEPTION 'trip_id is required.' USING ERRCODE = '22023';
  END IF;
  IF p_new_status IS NULL OR p_new_status NOT IN ('upcoming','ongoing','completed','cancelled') THEN
    RAISE EXCEPTION 'Invalid status: %', COALESCE(p_new_status, '<null>') USING ERRCODE = '22023';
  END IF;
  IF p_review IS NOT NULL AND (pg_catalog.jsonb_typeof(p_review) <> 'object' OR pg_catalog.octet_length(p_review::text) > 4096) THEN
    RAISE EXCEPTION 'Trip review must be a JSON object <= 4096 bytes.' USING ERRCODE = '22023';
  END IF;
  IF v_reason IS NOT NULL AND pg_catalog.char_length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Reason exceeds 500 characters.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_trip FROM public.trips WHERE id = p_trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trip % not found.', p_trip_id USING ERRCODE = 'P0002';
  END IF;
  IF v_trip.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Not authorized to modify trip %.', p_trip_id USING ERRCODE = '42501';
  END IF;
  IF v_trip.status = p_new_status THEN
    RAISE EXCEPTION 'Trip is already "%".', p_new_status USING ERRCODE = '22023';
  END IF;
  IF NOT (
    (v_trip.status = 'upcoming' AND p_new_status IN ('ongoing','cancelled'))
    OR (v_trip.status = 'ongoing' AND p_new_status IN ('completed','cancelled'))
  ) THEN
    RAISE EXCEPTION 'Invalid transition from "%" to "%".', v_trip.status, p_new_status USING ERRCODE = '22023';
  END IF;

  v_now := pg_catalog.now();

  UPDATE public.trips
     SET status              = p_new_status,
         actual_start_at     = CASE WHEN p_new_status = 'ongoing'   THEN COALESCE(actual_start_at, v_now) ELSE actual_start_at END,
         completed_at        = CASE WHEN p_new_status = 'completed' THEN v_now ELSE completed_at END,
         cancelled_at        = CASE WHEN p_new_status = 'cancelled' THEN v_now ELSE cancelled_at END,
         cancellation_reason = CASE WHEN p_new_status = 'cancelled' THEN v_reason ELSE cancellation_reason END,
         trip_review         = CASE WHEN p_new_status = 'completed' AND p_review IS NOT NULL THEN p_review ELSE trip_review END,
         updated_at          = v_now
   WHERE id = v_trip.id AND user_id = v_uid
  RETURNING * INTO v_updated;

  INSERT INTO public.trip_status_history (trip_id, user_id, previous_status, new_status, changed_at, reason)
  VALUES (v_trip.id, v_uid, v_trip.status, p_new_status, v_now, v_reason);

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.transition_trip_status(UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transition_trip_status(UUID, TEXT, TEXT, JSONB) TO authenticated;
```

---

## 9. Idempotent Transactional Guest Migration (`import_legacy_trip`)

- **Upfront payload validation (before any DB writes):** Validates auth, JSON types (including explicit `jsonb_typeof = 'string'` on every required & optional string and safe normalization of JSON `'null'::jsonb` containers), UUID format, string lengths (`legacyStopId <= 160`, `attractionId <= 120`, etc.), enums, valid calendar dates, `duration_days = end_date - start_date + 1`, day bounds (`days.length <= durationDays`, `dayNumber BETWEEN 1 AND durationDays`, `dayDate BETWEEN arrivalDate AND departureDate`), required `createdAtMs`/`updatedAtMs` (deterministic fallback timestamps), numeric ranges, paired coordinates, safe `image_url <= 2048`, array caps (`days <= 30`, `stops/day <= 50`, `total stops <= 500`, `unscheduled <= 200`, `visitedAttractionIds <= 200`), and rejects duplicate/overlapping identities.
- **Explicit `legacy_id` ↔ `migration_uuid` guard:** Locks any existing `(user_id, legacy_id)` row first; if it exists under a **different** `migration_uuid`, raises `23505` (`DETAIL = 'legacy_id_migration_uuid_mismatch'`).
- **Post-import lifecycle-safe retry:** Tracks original migration provenance via immutable `trips.migration_verified_at` and `trips.migration_checksum` (`md5(p_payload::text)`).
  - If `migration_verified_at IS NOT NULL`, Phase C verifies **only truly immutable provenance** (`legacy_id`, `legacy_status`, `legacy_created_at`, `legacy_updated_at`, `migration_checksum`), baseline `trip_status_history`, and (if `status <> initial_status`) a recorded forward lifecycle transition — never rejecting or overwriting legitimate post-import lifecycle transitions, trip edits, or location progress.
  - If `migration_verified_at IS NULL`, Phase D runs **100% lossless field-by-field conflict verification** across every persisted column on `trips`, `itinerary_days`, scheduled stops, unscheduled locations, and visited-only locations, plus exact-set orphan checks, stamping `migration_verified_at` and `migration_checksum` only at the end.
- **Explicit `visitedAttractionIds` migration & duplicate handling:** Deduplicates `visitedAttractionIds` in SQL; marks all matching scheduled stops and unscheduled shortlisted locations `status = 'visited'`, `visited_at = NULL`, merging `{"legacyVisitedWithoutTimestamp": true}`; creates visited-only rows (`itinerary_day_id = NULL`, `is_shortlisted = FALSE`, `status = 'visited'`, `visited_at = NULL`) for unmatched IDs using `visitedLocationSnapshots` or fallback `{"missingFromCatalog": true, "legacyVisitedWithoutTimestamp": true}`.

```sql
CREATE OR REPLACE FUNCTION public.import_legacy_trip(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_uid               UUID := auth.uid();
  v_now               TIMESTAMPTZ := pg_catalog.now();
  v_payload_checksum  TEXT;
  v_migration_uuid    UUID;
  v_legacy_id         TEXT;
  v_legacy_status     TEXT;
  v_mapped_status     TEXT;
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
  v_ts_key            TEXT;
  v_legacy_created_at TIMESTAMPTZ;
  v_legacy_updated_at TIMESTAMPTZ;
  v_started_at        TIMESTAMPTZ;
  v_completed_at      TIMESTAMPTZ;
  v_history_reason    TEXT;

  v_legacy_conflict   public.trips%ROWTYPE;
  v_trip_row          public.trips%ROWTYPE;
  v_trip_id           UUID;
  v_was_existing      BOOLEAN := FALSE;

  v_days_json         JSONB;
  v_unsched_json      JSONB;
  v_visited_json      JSONB;
  v_vis_snaps_json    JSONB;
  v_vis_elem          JSONB;
  v_vis_id            TEXT;
  v_visited_ids       TEXT[]    := ARRAY[]::TEXT[];
  v_matched_vis_ids   TEXT[]    := ARRAY[]::TEXT[];

  v_day               JSONB;
  v_day_row           public.itinerary_days%ROWTYPE;
  v_day_number        INTEGER;
  v_day_date          DATE;
  v_theme_zone        TEXT;
  v_meal_breaks       JSONB;
  v_stops_json        JSONB;
  v_total_stops       INTEGER   := 0;
  v_seen_days         INTEGER[] := ARRAY[]::INTEGER[];
  v_verified_day_ids  UUID[]    := ARRAY[]::UUID[];

  v_stop              JSONB;
  v_stop_idx          INTEGER;
  v_raw_stop_id       TEXT;
  v_stop_key          TEXT;
  v_loc_row           public.itinerary_locations%ROWTYPE;
  v_attr_id           TEXT;
  v_loc_name          TEXT;
  v_desc              TEXT;
  v_category          TEXT;
  v_area              TEXT;
  v_zone              TEXT;
  v_image_url         TEXT;
  v_lat               DOUBLE PRECISION;
  v_lng               DOUBLE PRECISION;
  v_start_time        TEXT;
  v_duration_min      INTEGER;
  v_travel_min        INTEGER;
  v_notes             TEXT;
  v_is_shortlisted    BOOLEAN;
  v_loc_status        TEXT;
  v_meta              JSONB;
  v_seen_stop_keys    TEXT[]    := ARRAY[]::TEXT[];
  v_sched_attr_ids    TEXT[]    := ARRAY[]::TEXT[];
  v_verified_stop_ids UUID[]    := ARRAY[]::UUID[];

  v_unsched           JSONB;
  v_unsched_idx       INTEGER;
  v_seen_unsched_ids  TEXT[]    := ARRAY[]::TEXT[];
  v_verified_un_ids   UUID[]    := ARRAY[]::UUID[];
  v_snap              JSONB;
BEGIN
  -- =========================================================================
  -- PHASE A: Complete upfront payload validation (zero DB writes yet)
  -- =========================================================================
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;
  IF p_payload IS NULL OR pg_catalog.jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'Payload must be a JSON object.' USING ERRCODE = '22023';
  END IF;

  -- Required string keys must have JSON type 'string' (never stringify numbers/objects)
  FOREACH v_ts_key IN ARRAY ARRAY['migrationUuid','legacyId','title','stateId','stateName','regionType','destinationId','destinationName','arrivalDate','departureDate','transportMode','pace'] LOOP
    IF pg_catalog.jsonb_typeof(p_payload -> v_ts_key) IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'Field "%" is required and must be a JSON string.', v_ts_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  -- Optional string keys on trip must be string or null when present
  FOREACH v_ts_key IN ARRAY ARRAY['startingLocation','accommodation','legacyStatus'] LOOP
    IF p_payload ? v_ts_key AND pg_catalog.jsonb_typeof(p_payload -> v_ts_key) NOT IN ('string','null') THEN
      RAISE EXCEPTION 'Field "%" must be a JSON string or null.', v_ts_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF (p_payload ->> 'migrationUuid') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RAISE EXCEPTION 'Invalid migrationUuid format.' USING ERRCODE = '22023';
  END IF;
  v_migration_uuid := (p_payload ->> 'migrationUuid')::UUID;

  v_legacy_id := NULLIF(pg_catalog.btrim(p_payload ->> 'legacyId'), '');
  IF v_legacy_id IS NULL OR pg_catalog.char_length(v_legacy_id) > 120 THEN
    RAISE EXCEPTION 'legacyId must be 1..120 characters.' USING ERRCODE = '22023';
  END IF;

  v_title := pg_catalog.btrim(p_payload ->> 'title');
  IF pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'title must be 1..120 characters.' USING ERRCODE = '22023';
  END IF;

  v_start_location := NULLIF(pg_catalog.btrim(p_payload ->> 'startingLocation'), '');
  IF v_start_location IS NOT NULL AND pg_catalog.char_length(v_start_location) > 120 THEN
    RAISE EXCEPTION 'startingLocation exceeds 120 characters.' USING ERRCODE = '22023';
  END IF;

  v_state_id    := pg_catalog.btrim(p_payload ->> 'stateId');
  v_state_name  := pg_catalog.btrim(p_payload ->> 'stateName');
  v_region_type := p_payload ->> 'regionType';
  v_dest_id     := pg_catalog.btrim(p_payload ->> 'destinationId');
  v_dest_name   := pg_catalog.btrim(p_payload ->> 'destinationName');
  IF pg_catalog.char_length(v_state_id) NOT BETWEEN 1 AND 60
     OR pg_catalog.char_length(v_state_name) NOT BETWEEN 1 AND 80
     OR v_region_type NOT IN ('State','Union Territory')
     OR pg_catalog.char_length(v_dest_id) NOT BETWEEN 1 AND 60
     OR pg_catalog.char_length(v_dest_name) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid or missing region/destination metadata.' USING ERRCODE = '22023';
  END IF;

  IF (p_payload ->> 'arrivalDate') !~ '^\d{4}-\d{2}-\d{2}$'
     OR (p_payload ->> 'departureDate') !~ '^\d{4}-\d{2}-\d{2}$' THEN
    RAISE EXCEPTION 'arrivalDate and departureDate must be YYYY-MM-DD.' USING ERRCODE = '22023';
  END IF;
  BEGIN
    v_start_date := (p_payload ->> 'arrivalDate')::DATE;
    v_end_date   := (p_payload ->> 'departureDate')::DATE;
  EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
    RAISE EXCEPTION 'arrivalDate or departureDate is not a valid calendar date.' USING ERRCODE = '22023';
  END;
  IF v_end_date < v_start_date THEN
    RAISE EXCEPTION 'departureDate (%) cannot precede arrivalDate (%).', v_end_date, v_start_date USING ERRCODE = '22023';
  END IF;

  IF pg_catalog.jsonb_typeof(p_payload -> 'durationDays') IS DISTINCT FROM 'number'
     OR (p_payload ->> 'durationDays') !~ '^[0-9]+$' THEN
    RAISE EXCEPTION 'durationDays must be an integer.' USING ERRCODE = '22023';
  END IF;
  v_duration_days := (p_payload ->> 'durationDays')::INTEGER;
  IF v_duration_days NOT BETWEEN 1 AND 30 OR v_duration_days <> (v_end_date - v_start_date + 1) THEN
    RAISE EXCEPTION 'durationDays (%) must be 1..30 and match date span (%).', v_duration_days, (v_end_date - v_start_date + 1) USING ERRCODE = '22023';
  END IF;

  IF p_payload ? 'travellers' AND pg_catalog.jsonb_typeof(p_payload -> 'travellers') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(p_payload -> 'travellers') <> 'number' OR (p_payload ->> 'travellers') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'travellers must be an integer.' USING ERRCODE = '22023';
    END IF;
    v_travellers := (p_payload ->> 'travellers')::INTEGER;
  ELSE
    v_travellers := 1;
  END IF;
  IF v_travellers NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'travellers must be between 1 and 20.' USING ERRCODE = '22023';
  END IF;

  v_accommodation := NULLIF(pg_catalog.btrim(p_payload ->> 'accommodation'), '');
  IF v_accommodation IS NOT NULL AND pg_catalog.char_length(v_accommodation) > 150 THEN
    RAISE EXCEPTION 'accommodation exceeds 150 characters.' USING ERRCODE = '22023';
  END IF;

  v_transport_mode := p_payload ->> 'transportMode';
  IF v_transport_mode NOT IN ('Car','Bike','Public Transport','Walking','Other','Cab / Private Car','Auto-rickshaw & Walking','Self-drive / Scooter','Public Transit') THEN
    RAISE EXCEPTION 'Unsupported transportMode: %', v_transport_mode USING ERRCODE = '22023';
  END IF;

  v_travel_pace := p_payload ->> 'pace';
  IF v_travel_pace NOT IN ('Relaxed','Balanced','Packed') THEN
    RAISE EXCEPTION 'Unsupported pace: %', v_travel_pace USING ERRCODE = '22023';
  END IF;

  v_legacy_status := COALESCE(NULLIF(pg_catalog.btrim(p_payload ->> 'legacyStatus'), ''), 'finalized');
  v_mapped_status := CASE v_legacy_status
    WHEN 'planning' THEN 'upcoming' WHEN 'finalized' THEN 'upcoming' WHEN 'upcoming' THEN 'upcoming'
    WHEN 'in_progress' THEN 'ongoing' WHEN 'completed' THEN 'completed' ELSE NULL
  END;
  IF v_mapped_status IS NULL THEN
    RAISE EXCEPTION 'Unsupported legacyStatus: %', v_legacy_status USING ERRCODE = '22023';
  END IF;

  IF p_payload ? 'isSampleEstimate' AND pg_catalog.jsonb_typeof(p_payload -> 'isSampleEstimate') NOT IN ('boolean','null') THEN
    RAISE EXCEPTION 'isSampleEstimate must be a boolean.' USING ERRCODE = '22023';
  END IF;
  v_is_sample := COALESCE((p_payload ->> 'isSampleEstimate')::BOOLEAN, FALSE);

  -- Require createdAtMs & updatedAtMs (deterministic SavedItinerary timestamps); validate optional startedAtMs/completedAtMs
  FOREACH v_ts_key IN ARRAY ARRAY['createdAtMs','updatedAtMs'] LOOP
    IF pg_catalog.jsonb_typeof(p_payload -> v_ts_key) IS DISTINCT FROM 'number'
       OR ((p_payload ->> v_ts_key)::DOUBLE PRECISION) NOT BETWEEN 946684800000 AND 4102444800000 THEN
      RAISE EXCEPTION '% is required and must be a valid epoch-ms number.', v_ts_key USING ERRCODE = '22023';
    END IF;
  END LOOP;
  FOREACH v_ts_key IN ARRAY ARRAY['startedAtMs','completedAtMs'] LOOP
    IF p_payload ? v_ts_key AND pg_catalog.jsonb_typeof(p_payload -> v_ts_key) <> 'null' THEN
      IF pg_catalog.jsonb_typeof(p_payload -> v_ts_key) <> 'number'
         OR ((p_payload ->> v_ts_key)::DOUBLE PRECISION) NOT BETWEEN 946684800000 AND 4102444800000 THEN
        RAISE EXCEPTION '% must be a valid epoch-ms number.', v_ts_key USING ERRCODE = '22023';
      END IF;
    END IF;
  END LOOP;

  v_legacy_created_at := pg_catalog.to_timestamp(((p_payload ->> 'createdAtMs')::DOUBLE PRECISION) / 1000.0);
  v_legacy_updated_at := pg_catalog.to_timestamp(((p_payload ->> 'updatedAtMs')::DOUBLE PRECISION) / 1000.0);
  v_started_at := CASE
    WHEN v_mapped_status IN ('ongoing','completed') AND pg_catalog.jsonb_typeof(p_payload -> 'startedAtMs') = 'number'
      THEN pg_catalog.to_timestamp(((p_payload ->> 'startedAtMs')::DOUBLE PRECISION) / 1000.0)
    WHEN v_mapped_status = 'ongoing' THEN v_legacy_created_at
  END;
  v_completed_at := CASE
    WHEN v_mapped_status = 'completed' AND pg_catalog.jsonb_typeof(p_payload -> 'completedAtMs') = 'number'
      THEN pg_catalog.to_timestamp(((p_payload ->> 'completedAtMs')::DOUBLE PRECISION) / 1000.0)
    WHEN v_mapped_status = 'completed' THEN v_legacy_updated_at
  END;

  -- Safely normalize optional JSONB containers (treating both SQL NULL and JSON 'null' uniformly)
  v_days_json := CASE
    WHEN NOT (p_payload ? 'days') OR pg_catalog.jsonb_typeof(p_payload -> 'days') = 'null' THEN '[]'::jsonb
    ELSE p_payload -> 'days'
  END;
  v_unsched_json := CASE
    WHEN NOT (p_payload ? 'unscheduledLocations') OR pg_catalog.jsonb_typeof(p_payload -> 'unscheduledLocations') = 'null' THEN '[]'::jsonb
    ELSE p_payload -> 'unscheduledLocations'
  END;
  v_visited_json := CASE
    WHEN NOT (p_payload ? 'visitedAttractionIds') OR pg_catalog.jsonb_typeof(p_payload -> 'visitedAttractionIds') = 'null' THEN '[]'::jsonb
    ELSE p_payload -> 'visitedAttractionIds'
  END;
  v_vis_snaps_json := CASE
    WHEN NOT (p_payload ? 'visitedLocationSnapshots') OR pg_catalog.jsonb_typeof(p_payload -> 'visitedLocationSnapshots') = 'null' THEN '{}'::jsonb
    ELSE p_payload -> 'visitedLocationSnapshots'
  END;

  IF pg_catalog.jsonb_typeof(v_days_json) <> 'array'
     OR pg_catalog.jsonb_array_length(v_days_json) > v_duration_days THEN
    RAISE EXCEPTION 'days must be a JSON array with at most durationDays (%) items.', v_duration_days USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_unsched_json) <> 'array' OR pg_catalog.jsonb_array_length(v_unsched_json) > 200 THEN
    RAISE EXCEPTION 'unscheduledLocations must be a JSON array of at most 200 items.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_visited_json) <> 'array' OR pg_catalog.jsonb_array_length(v_visited_json) > 200 THEN
    RAISE EXCEPTION 'visitedAttractionIds must be a JSON array of at most 200 items.' USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(v_vis_snaps_json) <> 'object' THEN
    RAISE EXCEPTION 'visitedLocationSnapshots must be a JSON object.' USING ERRCODE = '22023';
  END IF;

  -- Validate & deduplicate visitedAttractionIds
  FOR v_vis_elem IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_visited_json) AS t(elem) LOOP
    IF pg_catalog.jsonb_typeof(v_vis_elem) <> 'string' THEN
      RAISE EXCEPTION 'visitedAttractionIds elements must be strings.' USING ERRCODE = '22023';
    END IF;
    v_vis_id := NULLIF(pg_catalog.btrim(v_vis_elem #>> '{}'), '');
    IF v_vis_id IS NULL OR pg_catalog.char_length(v_vis_id) > 120 THEN
      RAISE EXCEPTION 'visitedAttractionIds contains empty or oversized ID.' USING ERRCODE = '22023';
    END IF;
    IF NOT (v_vis_id = ANY(v_visited_ids)) THEN
      v_visited_ids := pg_catalog.array_append(v_visited_ids, v_vis_id);
    END IF;
  END LOOP;

  -- Pre-validate every day & scheduled stop (types, day bounds, lengths, duplicate identities)
  FOR v_day IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_days_json) AS t(elem) LOOP
    IF pg_catalog.jsonb_typeof(v_day) <> 'object' THEN
      RAISE EXCEPTION 'Each day entry must be a JSON object.' USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.jsonb_typeof(v_day -> 'dayNumber') IS DISTINCT FROM 'number' OR (v_day ->> 'dayNumber') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'dayNumber must be an integer.' USING ERRCODE = '22023';
    END IF;
    v_day_number := (v_day ->> 'dayNumber')::INTEGER;
    IF v_day_number NOT BETWEEN 1 AND v_duration_days OR v_day_number = ANY(v_seen_days) THEN
      RAISE EXCEPTION 'dayNumber (%) must be unique and within 1..durationDays (%).', v_day_number, v_duration_days USING ERRCODE = '22023';
    END IF;
    v_seen_days := pg_catalog.array_append(v_seen_days, v_day_number);

    IF pg_catalog.jsonb_typeof(v_day -> 'date') IS DISTINCT FROM 'string' OR (v_day ->> 'date') !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Day % date must be a YYYY-MM-DD string.', v_day_number USING ERRCODE = '22023';
    END IF;
    BEGIN
      v_day_date := (v_day ->> 'date')::DATE;
    EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
      RAISE EXCEPTION 'Day % date is not a valid calendar date.', v_day_number USING ERRCODE = '22023';
    END;
    IF v_day_date < v_start_date OR v_day_date > v_end_date THEN
      RAISE EXCEPTION 'Day % date (%) falls outside trip range (%..%).', v_day_number, v_day_date, v_start_date, v_end_date USING ERRCODE = '22023';
    END IF;

    IF v_day ? 'themeZone' AND pg_catalog.jsonb_typeof(v_day -> 'themeZone') NOT IN ('string','null') THEN
      RAISE EXCEPTION 'Day % themeZone must be a string or null.', v_day_number USING ERRCODE = '22023';
    END IF;
    v_theme_zone := COALESCE(v_day ->> 'themeZone', '');
    IF pg_catalog.char_length(v_theme_zone) > 160 THEN
      RAISE EXCEPTION 'Day % themeZone exceeds 160 characters.', v_day_number USING ERRCODE = '22023';
    END IF;

    v_meal_breaks := CASE
      WHEN NOT (v_day ? 'mealBreaks') OR pg_catalog.jsonb_typeof(v_day -> 'mealBreaks') = 'null' THEN '{}'::jsonb
      ELSE v_day -> 'mealBreaks'
    END;
    IF pg_catalog.jsonb_typeof(v_meal_breaks) <> 'object' THEN
      RAISE EXCEPTION 'Day % mealBreaks must be a JSON object.', v_day_number USING ERRCODE = '22023';
    END IF;
    IF (v_meal_breaks ? 'lunchEstimate' AND (pg_catalog.jsonb_typeof(v_meal_breaks -> 'lunchEstimate') <> 'string' OR pg_catalog.char_length(v_meal_breaks ->> 'lunchEstimate') > 120))
       OR (v_meal_breaks ? 'dinnerEstimate' AND (pg_catalog.jsonb_typeof(v_meal_breaks -> 'dinnerEstimate') NOT IN ('string','null') OR (pg_catalog.jsonb_typeof(v_meal_breaks -> 'dinnerEstimate') = 'string' AND pg_catalog.char_length(v_meal_breaks ->> 'dinnerEstimate') > 120))) THEN
      RAISE EXCEPTION 'Day % mealBreaks estimates must be strings <= 120 chars.', v_day_number USING ERRCODE = '22023';
    END IF;

    v_stops_json := CASE
      WHEN NOT (v_day ? 'stops') OR pg_catalog.jsonb_typeof(v_day -> 'stops') = 'null' THEN '[]'::jsonb
      ELSE v_day -> 'stops'
    END;
    IF pg_catalog.jsonb_typeof(v_stops_json) <> 'array' OR pg_catalog.jsonb_array_length(v_stops_json) > 50 THEN
      RAISE EXCEPTION 'Day % stops must be an array of at most 50 items.', v_day_number USING ERRCODE = '22023';
    END IF;
    v_total_stops := v_total_stops + pg_catalog.jsonb_array_length(v_stops_json);
    IF v_total_stops > 500 THEN
      RAISE EXCEPTION 'Total scheduled stops across trip cannot exceed 500.' USING ERRCODE = '22023';
    END IF;

    v_stop_idx := 0;
    FOR v_stop IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_stops_json) AS t(elem) LOOP
      IF pg_catalog.jsonb_typeof(v_stop) <> 'object' THEN
        RAISE EXCEPTION 'Scheduled stop must be a JSON object.' USING ERRCODE = '22023';
      END IF;

      -- Explicit JSON string type checks on all string fields (including legacyStopId & attractionId)
      FOREACH v_ts_key IN ARRAY ARRAY['legacyStopId','attractionId','locationName','description','category','area','zone','imageUrl','startTimeEstimate','notes','status'] LOOP
        IF v_stop ? v_ts_key AND pg_catalog.jsonb_typeof(v_stop -> v_ts_key) NOT IN ('string','null') THEN
          RAISE EXCEPTION 'Scheduled stop field "%" on day % index % must be a string or null.', v_ts_key, v_day_number, v_stop_idx USING ERRCODE = '22023';
        END IF;
      END LOOP;

      v_raw_stop_id := NULLIF(pg_catalog.btrim(v_stop ->> 'legacyStopId'), '');
      IF v_raw_stop_id IS NOT NULL AND pg_catalog.char_length(v_raw_stop_id) > 160 THEN
        RAISE EXCEPTION 'Scheduled stop legacyStopId exceeds 160 characters on day % index %.', v_day_number, v_stop_idx USING ERRCODE = '22023';
      END IF;

      v_attr_id := NULLIF(pg_catalog.btrim(v_stop ->> 'attractionId'), '');
      IF v_attr_id IS NOT NULL AND pg_catalog.char_length(v_attr_id) > 120 THEN
        RAISE EXCEPTION 'Scheduled stop attractionId exceeds 120 characters on day % index %.', v_day_number, v_stop_idx USING ERRCODE = '22023';
      END IF;

      v_loc_name   := COALESCE(NULLIF(pg_catalog.btrim(v_stop ->> 'locationName'), ''), v_attr_id);
      v_desc       := v_stop ->> 'description';
      v_category   := NULLIF(pg_catalog.btrim(v_stop ->> 'category'), '');
      v_area       := NULLIF(pg_catalog.btrim(v_stop ->> 'area'), '');
      v_zone       := NULLIF(pg_catalog.btrim(v_stop ->> 'zone'), '');
      v_image_url  := NULLIF(pg_catalog.btrim(v_stop ->> 'imageUrl'), '');
      v_start_time := NULLIF(pg_catalog.btrim(v_stop ->> 'startTimeEstimate'), '');
      v_notes      := v_stop ->> 'notes';
      v_loc_status := COALESCE(NULLIF(pg_catalog.btrim(v_stop ->> 'status'), ''), 'pending');

      IF v_loc_name IS NULL OR pg_catalog.char_length(v_loc_name) > 160 THEN
        RAISE EXCEPTION 'Stop locationName must be 1..160 characters.' USING ERRCODE = '22023';
      END IF;
      IF (v_desc IS NOT NULL AND pg_catalog.char_length(v_desc) > 4000)
         OR (v_category IS NOT NULL AND v_category NOT IN ('Historical','Nature','Adventure','Food','Culture','Shopping','Hidden Gems'))
         OR (v_area IS NOT NULL AND pg_catalog.char_length(v_area) > 120)
         OR (v_zone IS NOT NULL AND pg_catalog.char_length(v_zone) > 120)
         OR (v_image_url IS NOT NULL AND (pg_catalog.char_length(v_image_url) > 2048 OR NOT (v_image_url ~ '^https?://' OR (v_image_url LIKE '/%' AND v_image_url NOT LIKE '//%'))))
         OR (v_start_time IS NOT NULL AND v_start_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
         OR (v_notes IS NOT NULL AND pg_catalog.char_length(v_notes) > 1000)
         OR v_loc_status NOT IN ('pending','visited')
         OR (v_stop ? 'isShortlisted' AND pg_catalog.jsonb_typeof(v_stop -> 'isShortlisted') NOT IN ('boolean','null'))
         OR (v_stop ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_stop -> 'attractionMetadata') NOT IN ('object','null')) THEN
        RAISE EXCEPTION 'Invalid scheduled stop field on day % index %.', v_day_number, v_stop_idx USING ERRCODE = '22023';
      END IF;
      IF pg_catalog.jsonb_typeof(v_stop -> 'durationMinutes') IS DISTINCT FROM 'number'
         OR (v_stop ->> 'durationMinutes') !~ '^[0-9]+$'
         OR ((v_stop ->> 'durationMinutes')::INTEGER) NOT BETWEEN 1 AND 1440 THEN
        RAISE EXCEPTION 'Scheduled stop durationMinutes must be integer 1..1440.' USING ERRCODE = '22023';
      END IF;
      IF v_stop ? 'travelTimeFromPrevMinutes' AND pg_catalog.jsonb_typeof(v_stop -> 'travelTimeFromPrevMinutes') <> 'null' THEN
        IF pg_catalog.jsonb_typeof(v_stop -> 'travelTimeFromPrevMinutes') <> 'number'
           OR (v_stop ->> 'travelTimeFromPrevMinutes') !~ '^[0-9]+$'
           OR ((v_stop ->> 'travelTimeFromPrevMinutes')::INTEGER) NOT BETWEEN 0 AND 1440 THEN
          RAISE EXCEPTION 'travelTimeFromPrevMinutes must be integer 0..1440.' USING ERRCODE = '22023';
        END IF;
      END IF;
      IF (pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'latitude', 'null'::jsonb)) = 'null')
         <> (pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'longitude', 'null'::jsonb)) = 'null') THEN
        RAISE EXCEPTION 'Stop latitude and longitude must be paired.' USING ERRCODE = '22023';
      END IF;
      IF pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'latitude', 'null'::jsonb)) <> 'null' THEN
        IF pg_catalog.jsonb_typeof(v_stop -> 'latitude') <> 'number' OR pg_catalog.jsonb_typeof(v_stop -> 'longitude') <> 'number'
           OR ((v_stop ->> 'latitude')::DOUBLE PRECISION) NOT BETWEEN -90 AND 90
           OR ((v_stop ->> 'longitude')::DOUBLE PRECISION) NOT BETWEEN -180 AND 180 THEN
          RAISE EXCEPTION 'Stop coordinates out of bounds.' USING ERRCODE = '22023';
        END IF;
      END IF;

      -- Compact deterministic fallback identity (always <= 50 chars, guaranteed <= 160)
      v_stop_key := COALESCE(
        v_raw_stop_id,
        pg_catalog.format('fallback:d%s:s%s:%s', v_day_number, v_stop_idx,
          pg_catalog.md5(v_legacy_id || ':' || v_day_number::text || ':' || v_stop_idx::text || ':' || COALESCE(v_attr_id, v_stop::text)))
      );
      IF v_stop_key = ANY(v_seen_stop_keys) THEN
        RAISE EXCEPTION 'Duplicate stop identity "%" in payload.', v_stop_key USING ERRCODE = '22023';
      END IF;
      v_seen_stop_keys := pg_catalog.array_append(v_seen_stop_keys, v_stop_key);
      IF v_attr_id IS NOT NULL AND NOT (v_attr_id = ANY(v_sched_attr_ids)) THEN
        v_sched_attr_ids := pg_catalog.array_append(v_sched_attr_ids, v_attr_id);
      END IF;
      v_stop_idx := v_stop_idx + 1;
    END LOOP;
  END LOOP;

  -- Pre-validate every unscheduled location (disjoint from scheduled attractionIds)
  v_unsched_idx := 0;
  FOR v_unsched IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_unsched_json) AS t(elem) LOOP
    IF pg_catalog.jsonb_typeof(v_unsched) <> 'object' THEN
      RAISE EXCEPTION 'Unscheduled location must be a JSON object.' USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.jsonb_typeof(v_unsched -> 'attractionId') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'Unscheduled location attractionId is required and must be a string.' USING ERRCODE = '22023';
    END IF;
    FOREACH v_ts_key IN ARRAY ARRAY['locationName','description','category','area','zone','imageUrl','status'] LOOP
      IF v_unsched ? v_ts_key AND pg_catalog.jsonb_typeof(v_unsched -> v_ts_key) NOT IN ('string','null') THEN
        RAISE EXCEPTION 'Unscheduled location field "%" must be a string or null.', v_ts_key USING ERRCODE = '22023';
      END IF;
    END LOOP;

    v_attr_id := NULLIF(pg_catalog.btrim(v_unsched ->> 'attractionId'), '');
    IF v_attr_id IS NULL OR pg_catalog.char_length(v_attr_id) > 120 THEN
      RAISE EXCEPTION 'Unscheduled location attractionId must be 1..120 chars.' USING ERRCODE = '22023';
    END IF;
    IF v_attr_id = ANY(v_seen_unsched_ids) OR v_attr_id = ANY(v_sched_attr_ids) THEN
      RAISE EXCEPTION 'Duplicate or already-scheduled unscheduled attractionId "%".', v_attr_id USING ERRCODE = '22023';
    END IF;
    v_seen_unsched_ids := pg_catalog.array_append(v_seen_unsched_ids, v_attr_id);

    v_loc_name   := COALESCE(NULLIF(pg_catalog.btrim(v_unsched ->> 'locationName'), ''), v_attr_id);
    v_desc       := v_unsched ->> 'description';
    v_category   := NULLIF(pg_catalog.btrim(v_unsched ->> 'category'), '');
    v_area       := NULLIF(pg_catalog.btrim(v_unsched ->> 'area'), '');
    v_zone       := NULLIF(pg_catalog.btrim(v_unsched ->> 'zone'), '');
    v_image_url  := NULLIF(pg_catalog.btrim(v_unsched ->> 'imageUrl'), '');
    v_loc_status := COALESCE(NULLIF(pg_catalog.btrim(v_unsched ->> 'status'), ''), 'pending');
    IF pg_catalog.char_length(v_loc_name) > 160
       OR (v_desc IS NOT NULL AND pg_catalog.char_length(v_desc) > 4000)
       OR (v_category IS NOT NULL AND v_category NOT IN ('Historical','Nature','Adventure','Food','Culture','Shopping','Hidden Gems'))
       OR (v_area IS NOT NULL AND pg_catalog.char_length(v_area) > 120)
       OR (v_zone IS NOT NULL AND pg_catalog.char_length(v_zone) > 120)
       OR (v_image_url IS NOT NULL AND (pg_catalog.char_length(v_image_url) > 2048 OR NOT (v_image_url ~ '^https?://' OR (v_image_url LIKE '/%' AND v_image_url NOT LIKE '//%'))))
       OR v_loc_status NOT IN ('pending','visited')
       OR (v_unsched ? 'isShortlisted' AND pg_catalog.jsonb_typeof(v_unsched -> 'isShortlisted') NOT IN ('boolean','null'))
       OR (v_unsched ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_unsched -> 'attractionMetadata') NOT IN ('object','null')) THEN
      RAISE EXCEPTION 'Invalid unscheduled location field for "%".', v_attr_id USING ERRCODE = '22023';
    END IF;
    IF v_unsched ? 'durationMinutes' AND pg_catalog.jsonb_typeof(v_unsched -> 'durationMinutes') <> 'null' THEN
      IF pg_catalog.jsonb_typeof(v_unsched -> 'durationMinutes') <> 'number'
         OR (v_unsched ->> 'durationMinutes') !~ '^[0-9]+$'
         OR ((v_unsched ->> 'durationMinutes')::INTEGER) NOT BETWEEN 1 AND 1440 THEN
        RAISE EXCEPTION 'Unscheduled durationMinutes must be integer 1..1440.' USING ERRCODE = '22023';
      END IF;
    END IF;
    IF (pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'latitude', 'null'::jsonb)) = 'null')
       <> (pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'longitude', 'null'::jsonb)) = 'null') THEN
      RAISE EXCEPTION 'Unscheduled latitude and longitude must be paired.' USING ERRCODE = '22023';
    END IF;
    IF pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'latitude', 'null'::jsonb)) <> 'null' THEN
      IF pg_catalog.jsonb_typeof(v_unsched -> 'latitude') <> 'number' OR pg_catalog.jsonb_typeof(v_unsched -> 'longitude') <> 'number'
         OR ((v_unsched ->> 'latitude')::DOUBLE PRECISION) NOT BETWEEN -90 AND 90
         OR ((v_unsched ->> 'longitude')::DOUBLE PRECISION) NOT BETWEEN -180 AND 180 THEN
        RAISE EXCEPTION 'Unscheduled coordinates out of bounds.' USING ERRCODE = '22023';
      END IF;
    END IF;
    v_unsched_idx := v_unsched_idx + 1;
  END LOOP;

  -- Pre-validate any visitedLocationSnapshots entries referenced by visited-only IDs
  FOREACH v_vis_id IN ARRAY v_visited_ids LOOP
    IF NOT (v_vis_id = ANY(v_sched_attr_ids)) AND NOT (v_vis_id = ANY(v_seen_unsched_ids))
       AND v_vis_snaps_json ? v_vis_id AND pg_catalog.jsonb_typeof(v_vis_snaps_json -> v_vis_id) <> 'null' THEN
      v_snap := v_vis_snaps_json -> v_vis_id;
      IF pg_catalog.jsonb_typeof(v_snap) <> 'object' THEN
        RAISE EXCEPTION 'visitedLocationSnapshots["%"] must be a JSON object.', v_vis_id USING ERRCODE = '22023';
      END IF;
      FOREACH v_ts_key IN ARRAY ARRAY['locationName','description','category','area','zone','imageUrl'] LOOP
        IF v_snap ? v_ts_key AND pg_catalog.jsonb_typeof(v_snap -> v_ts_key) NOT IN ('string','null') THEN
          RAISE EXCEPTION 'visitedLocationSnapshots["%"].% must be a string or null.', v_vis_id, v_ts_key USING ERRCODE = '22023';
        END IF;
      END LOOP;

      v_loc_name  := COALESCE(NULLIF(pg_catalog.btrim(v_snap ->> 'locationName'), ''), v_vis_id);
      v_desc      := v_snap ->> 'description';
      v_category  := NULLIF(pg_catalog.btrim(v_snap ->> 'category'), '');
      v_area      := NULLIF(pg_catalog.btrim(v_snap ->> 'area'), '');
      v_zone      := NULLIF(pg_catalog.btrim(v_snap ->> 'zone'), '');
      v_image_url := NULLIF(pg_catalog.btrim(v_snap ->> 'imageUrl'), '');
      IF pg_catalog.char_length(v_loc_name) > 160
         OR (v_desc IS NOT NULL AND pg_catalog.char_length(v_desc) > 4000)
         OR (v_category IS NOT NULL AND v_category NOT IN ('Historical','Nature','Adventure','Food','Culture','Shopping','Hidden Gems'))
         OR (v_area IS NOT NULL AND pg_catalog.char_length(v_area) > 120)
         OR (v_zone IS NOT NULL AND pg_catalog.char_length(v_zone) > 120)
         OR (v_image_url IS NOT NULL AND (pg_catalog.char_length(v_image_url) > 2048 OR NOT (v_image_url ~ '^https?://' OR (v_image_url LIKE '/%' AND v_image_url NOT LIKE '//%'))))
         OR (v_snap ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_snap -> 'attractionMetadata') NOT IN ('object','null')) THEN
        RAISE EXCEPTION 'Invalid visitedLocationSnapshots field for "%".', v_vis_id USING ERRCODE = '22023';
      END IF;
      IF v_snap ? 'durationMinutes' AND pg_catalog.jsonb_typeof(v_snap -> 'durationMinutes') <> 'null' THEN
        IF pg_catalog.jsonb_typeof(v_snap -> 'durationMinutes') <> 'number'
           OR (v_snap ->> 'durationMinutes') !~ '^[0-9]+$'
           OR ((v_snap ->> 'durationMinutes')::INTEGER) NOT BETWEEN 1 AND 1440 THEN
          RAISE EXCEPTION 'Visited snapshot durationMinutes must be integer 1..1440.' USING ERRCODE = '22023';
        END IF;
      END IF;
      IF (pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'latitude', 'null'::jsonb)) = 'null')
         <> (pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'longitude', 'null'::jsonb)) = 'null') THEN
        RAISE EXCEPTION 'Visited snapshot latitude and longitude must be paired.' USING ERRCODE = '22023';
      END IF;
      IF pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'latitude', 'null'::jsonb)) <> 'null' THEN
        IF pg_catalog.jsonb_typeof(v_snap -> 'latitude') <> 'number' OR pg_catalog.jsonb_typeof(v_snap -> 'longitude') <> 'number'
           OR ((v_snap ->> 'latitude')::DOUBLE PRECISION) NOT BETWEEN -90 AND 90
           OR ((v_snap ->> 'longitude')::DOUBLE PRECISION) NOT BETWEEN -180 AND 180 THEN
          RAISE EXCEPTION 'Visited snapshot coordinates out of bounds.' USING ERRCODE = '22023';
        END IF;
      END IF;
    END IF;
  END LOOP;

  -- Canonical deterministic JSONB checksum of the original payload
  v_payload_checksum := pg_catalog.md5(p_payload::text);

  -- =========================================================================
  -- PHASE B: Explicit legacy_id <-> migration_uuid conflict guard
  -- =========================================================================
  SELECT * INTO v_legacy_conflict
    FROM public.trips
   WHERE user_id = v_uid AND legacy_id = v_legacy_id
     FOR UPDATE;

  IF FOUND AND v_legacy_conflict.migration_uuid IS DISTINCT FROM v_migration_uuid THEN
    RAISE EXCEPTION
      'Legacy trip "%" is already imported (trip_id=%) under a different migration_uuid (%). Refusing to bind new migration_uuid (%).',
      v_legacy_id, v_legacy_conflict.id, v_legacy_conflict.migration_uuid, v_migration_uuid
      USING ERRCODE = '23505', DETAIL = 'legacy_id_migration_uuid_mismatch';
  END IF;

  -- =========================================================================
  -- PHASE C: Post-import lifecycle-safe retry for already-verified trips
  -- =========================================================================
  SELECT * INTO v_trip_row
    FROM public.trips
   WHERE user_id = v_uid AND migration_uuid = v_migration_uuid
     FOR UPDATE;

  IF FOUND AND v_trip_row.migration_verified_at IS NOT NULL THEN
    -- Verify ONLY truly immutable provenance columns (never rejecting legitimate post-import edits or lifecycle changes)
    IF v_trip_row.legacy_id IS DISTINCT FROM v_legacy_id
       OR v_trip_row.legacy_status IS DISTINCT FROM v_legacy_status
       OR v_trip_row.legacy_created_at IS DISTINCT FROM v_legacy_created_at
       OR v_trip_row.legacy_updated_at IS DISTINCT FROM v_legacy_updated_at
       OR v_trip_row.migration_checksum IS DISTINCT FROM v_payload_checksum THEN
      RAISE EXCEPTION 'Verified trip % for migrationUuid % does not match original migration payload.', v_trip_row.id, v_migration_uuid
        USING ERRCODE = '23505', DETAIL = 'migration_provenance_mismatch';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.trip_status_history
       WHERE trip_id = v_trip_row.id AND user_id = v_uid
         AND previous_status IS NULL AND new_status = v_mapped_status
    ) THEN
      RAISE EXCEPTION 'Verified trip % is missing baseline migration status history.', v_trip_row.id USING ERRCODE = 'P0001';
    END IF;

    IF v_trip_row.status IS DISTINCT FROM v_mapped_status AND NOT EXISTS (
      SELECT 1 FROM public.trip_status_history
       WHERE trip_id = v_trip_row.id AND user_id = v_uid
         AND previous_status IS NOT NULL AND new_status = v_trip_row.status
    ) THEN
      RAISE EXCEPTION 'Verified trip % has status "%" without a recorded post-import transition.', v_trip_row.id, v_trip_row.status
        USING ERRCODE = 'P0001';
    END IF;

    RETURN pg_catalog.jsonb_build_object(
      'trip_id',                       v_trip_row.id,
      'was_existing',                  TRUE,
      'already_verified',              TRUE,
      'initial_migrated_status',       v_mapped_status,
      'current_status',                v_trip_row.status,
      'post_import_lifecycle_changed', (v_trip_row.status IS DISTINCT FROM v_mapped_status),
      'verified',                      TRUE
    );
  END IF;

  -- =========================================================================
  -- PHASE D: Insert or lossless field-by-field recovery of unverified trip
  -- =========================================================================
  IF NOT FOUND THEN
    INSERT INTO public.trips (
      user_id, legacy_id, migration_uuid, title, start_location, state_id, state_name, region_type,
      destination_id, destination_name, start_date, end_date, duration_days, travellers, accommodation,
      transport_mode, travel_pace, status, legacy_status, is_sample_estimate,
      actual_start_at, completed_at, legacy_created_at, legacy_updated_at, imported_at
    ) VALUES (
      v_uid, v_legacy_id, v_migration_uuid, v_title, v_start_location, v_state_id, v_state_name, v_region_type,
      v_dest_id, v_dest_name, v_start_date, v_end_date, v_duration_days, v_travellers, v_accommodation,
      v_transport_mode, v_travel_pace, v_mapped_status, v_legacy_status, v_is_sample,
      v_started_at, v_completed_at, v_legacy_created_at, v_legacy_updated_at, v_now
    )
    RETURNING * INTO v_trip_row;
  ELSE
    IF v_trip_row.legacy_id IS DISTINCT FROM v_legacy_id
       OR v_trip_row.title IS DISTINCT FROM v_title
       OR v_trip_row.start_location IS DISTINCT FROM v_start_location
       OR v_trip_row.state_id IS DISTINCT FROM v_state_id
       OR v_trip_row.state_name IS DISTINCT FROM v_state_name
       OR v_trip_row.region_type IS DISTINCT FROM v_region_type
       OR v_trip_row.destination_id IS DISTINCT FROM v_dest_id
       OR v_trip_row.destination_name IS DISTINCT FROM v_dest_name
       OR v_trip_row.start_date IS DISTINCT FROM v_start_date
       OR v_trip_row.end_date IS DISTINCT FROM v_end_date
       OR v_trip_row.duration_days IS DISTINCT FROM v_duration_days
       OR v_trip_row.travellers IS DISTINCT FROM v_travellers
       OR v_trip_row.accommodation IS DISTINCT FROM v_accommodation
       OR v_trip_row.transport_mode IS DISTINCT FROM v_transport_mode
       OR v_trip_row.travel_pace IS DISTINCT FROM v_travel_pace
       OR v_trip_row.status IS DISTINCT FROM v_mapped_status
       OR v_trip_row.legacy_status IS DISTINCT FROM v_legacy_status
       OR v_trip_row.is_sample_estimate IS DISTINCT FROM v_is_sample
       OR v_trip_row.actual_start_at IS DISTINCT FROM v_started_at
       OR v_trip_row.completed_at IS DISTINCT FROM v_completed_at
       OR v_trip_row.legacy_created_at IS DISTINCT FROM v_legacy_created_at
       OR v_trip_row.legacy_updated_at IS DISTINCT FROM v_legacy_updated_at THEN
      RAISE EXCEPTION 'Unverified trip % for migrationUuid % does not match incoming payload.', v_trip_row.id, v_migration_uuid
        USING ERRCODE = '23505', DETAIL = 'migration_uuid_trip_mismatch';
    END IF;
    v_was_existing := TRUE;
  END IF;
  v_trip_id := v_trip_row.id;

  -- Days & scheduled stops (100% lossless conflict verification)
  FOR v_day IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_days_json) AS t(elem) LOOP
    v_day_number  := (v_day ->> 'dayNumber')::INTEGER;
    v_day_date    := (v_day ->> 'date')::DATE;
    v_theme_zone  := COALESCE(v_day ->> 'themeZone', '');
    v_meal_breaks := CASE
      WHEN NOT (v_day ? 'mealBreaks') OR pg_catalog.jsonb_typeof(v_day -> 'mealBreaks') = 'null' THEN '{}'::jsonb
      ELSE v_day -> 'mealBreaks'
    END;
    v_stops_json := CASE
      WHEN NOT (v_day ? 'stops') OR pg_catalog.jsonb_typeof(v_day -> 'stops') = 'null' THEN '[]'::jsonb
      ELSE v_day -> 'stops'
    END;

    INSERT INTO public.itinerary_days (trip_id, user_id, day_number, day_date, theme_zone, meal_breaks)
    VALUES (v_trip_id, v_uid, v_day_number, v_day_date, v_theme_zone, v_meal_breaks)
    ON CONFLICT (trip_id, day_number) DO NOTHING
    RETURNING * INTO v_day_row;

    IF NOT FOUND THEN
      SELECT * INTO v_day_row
        FROM public.itinerary_days WHERE trip_id = v_trip_id AND day_number = v_day_number FOR UPDATE;
      IF NOT FOUND
         OR v_day_row.user_id IS DISTINCT FROM v_uid
         OR v_day_row.day_date IS DISTINCT FROM v_day_date
         OR v_day_row.theme_zone IS DISTINCT FROM v_theme_zone
         OR v_day_row.meal_breaks IS DISTINCT FROM v_meal_breaks THEN
        RAISE EXCEPTION 'Conflicting day % on trip % does not match incoming payload.', v_day_number, v_trip_id
          USING ERRCODE = '23505';
      END IF;
    END IF;
    v_verified_day_ids := pg_catalog.array_append(v_verified_day_ids, v_day_row.id);

    v_stop_idx := 0;
    FOR v_stop IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_stops_json) AS t(elem) LOOP
      v_raw_stop_id    := NULLIF(pg_catalog.btrim(v_stop ->> 'legacyStopId'), '');
      v_attr_id        := NULLIF(pg_catalog.btrim(v_stop ->> 'attractionId'), '');
      v_loc_name       := COALESCE(NULLIF(pg_catalog.btrim(v_stop ->> 'locationName'), ''), v_attr_id);
      v_desc           := v_stop ->> 'description';
      v_category       := NULLIF(pg_catalog.btrim(v_stop ->> 'category'), '');
      v_area           := NULLIF(pg_catalog.btrim(v_stop ->> 'area'), '');
      v_zone           := NULLIF(pg_catalog.btrim(v_stop ->> 'zone'), '');
      v_image_url      := NULLIF(pg_catalog.btrim(v_stop ->> 'imageUrl'), '');
      v_lat            := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'latitude', 'null'::jsonb)) = 'number' THEN (v_stop ->> 'latitude')::DOUBLE PRECISION END;
      v_lng            := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'longitude', 'null'::jsonb)) = 'number' THEN (v_stop ->> 'longitude')::DOUBLE PRECISION END;
      v_start_time     := NULLIF(pg_catalog.btrim(v_stop ->> 'startTimeEstimate'), '');
      v_duration_min   := (v_stop ->> 'durationMinutes')::INTEGER;
      v_travel_min     := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_stop -> 'travelTimeFromPrevMinutes', 'null'::jsonb)) = 'number' THEN (v_stop ->> 'travelTimeFromPrevMinutes')::INTEGER END;
      v_notes          := v_stop ->> 'notes';
      v_is_shortlisted := COALESCE((v_stop ->> 'isShortlisted')::BOOLEAN, TRUE);
      v_meta := CASE
        WHEN v_stop ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_stop -> 'attractionMetadata') = 'object' THEN v_stop -> 'attractionMetadata'
        ELSE '{}'::jsonb
      END;

      IF (v_attr_id IS NOT NULL AND v_attr_id = ANY(v_visited_ids))
         OR COALESCE(NULLIF(pg_catalog.btrim(v_stop ->> 'status'), ''), 'pending') = 'visited' THEN
        v_loc_status := 'visited';
        v_meta := v_meta || '{"legacyVisitedWithoutTimestamp": true}'::jsonb;
        IF v_attr_id IS NOT NULL AND NOT (v_attr_id = ANY(v_matched_vis_ids)) THEN
          v_matched_vis_ids := pg_catalog.array_append(v_matched_vis_ids, v_attr_id);
        END IF;
      ELSE
        v_loc_status := 'pending';
      END IF;

      v_stop_key := COALESCE(
        v_raw_stop_id,
        pg_catalog.format('fallback:d%s:s%s:%s', v_day_number, v_stop_idx,
          pg_catalog.md5(v_legacy_id || ':' || v_day_number::text || ':' || v_stop_idx::text || ':' || COALESCE(v_attr_id, v_stop::text)))
      );

      INSERT INTO public.itinerary_locations (
        trip_id, itinerary_day_id, user_id, legacy_stop_id, attraction_id, location_name, description,
        category, area, zone, image_url, latitude, longitude, start_time_estimate, duration_minutes,
        travel_time_from_prev_minutes, notes, sequence_order, is_shortlisted, status, visited_at, attraction_metadata
      ) VALUES (
        v_trip_id, v_day_row.id, v_uid, v_stop_key, v_attr_id, v_loc_name, v_desc,
        v_category, v_area, v_zone, v_image_url, v_lat, v_lng, v_start_time, v_duration_min,
        v_travel_min, v_notes, v_stop_idx, v_is_shortlisted, v_loc_status, NULL, v_meta
      )
      ON CONFLICT (trip_id, legacy_stop_id) WHERE legacy_stop_id IS NOT NULL DO NOTHING
      RETURNING * INTO v_loc_row;

      IF NOT FOUND THEN
        SELECT * INTO v_loc_row
          FROM public.itinerary_locations WHERE trip_id = v_trip_id AND legacy_stop_id = v_stop_key FOR UPDATE;
        IF NOT FOUND
           OR v_loc_row.user_id IS DISTINCT FROM v_uid
           OR v_loc_row.itinerary_day_id IS DISTINCT FROM v_day_row.id
           OR v_loc_row.attraction_id IS DISTINCT FROM v_attr_id
           OR v_loc_row.location_name IS DISTINCT FROM v_loc_name
           OR v_loc_row.description IS DISTINCT FROM v_desc
           OR v_loc_row.category IS DISTINCT FROM v_category
           OR v_loc_row.area IS DISTINCT FROM v_area
           OR v_loc_row.zone IS DISTINCT FROM v_zone
           OR v_loc_row.image_url IS DISTINCT FROM v_image_url
           OR v_loc_row.latitude IS DISTINCT FROM v_lat
           OR v_loc_row.longitude IS DISTINCT FROM v_lng
           OR v_loc_row.start_time_estimate IS DISTINCT FROM v_start_time
           OR v_loc_row.duration_minutes IS DISTINCT FROM v_duration_min
           OR v_loc_row.travel_time_from_prev_minutes IS DISTINCT FROM v_travel_min
           OR v_loc_row.notes IS DISTINCT FROM v_notes
           OR v_loc_row.sequence_order IS DISTINCT FROM v_stop_idx
           OR v_loc_row.is_shortlisted IS DISTINCT FROM v_is_shortlisted
           OR v_loc_row.status IS DISTINCT FROM v_loc_status
           OR v_loc_row.visited_at IS NOT NULL
           OR v_loc_row.attraction_metadata IS DISTINCT FROM v_meta THEN
          RAISE EXCEPTION 'Conflicting scheduled stop "%" on trip % does not match incoming payload.', v_stop_key, v_trip_id
            USING ERRCODE = '23505';
        END IF;
      END IF;
      v_verified_stop_ids := pg_catalog.array_append(v_verified_stop_ids, v_loc_row.id);
      v_stop_idx := v_stop_idx + 1;
    END LOOP;
  END LOOP;

  -- Unscheduled shortlisted locations (100% lossless conflict verification)
  v_unsched_idx := 0;
  FOR v_unsched IN SELECT t.elem FROM pg_catalog.jsonb_array_elements(v_unsched_json) AS t(elem) LOOP
    v_attr_id        := NULLIF(pg_catalog.btrim(v_unsched ->> 'attractionId'), '');
    v_loc_name       := COALESCE(NULLIF(pg_catalog.btrim(v_unsched ->> 'locationName'), ''), v_attr_id);
    v_desc           := v_unsched ->> 'description';
    v_category       := NULLIF(pg_catalog.btrim(v_unsched ->> 'category'), '');
    v_area           := NULLIF(pg_catalog.btrim(v_unsched ->> 'area'), '');
    v_zone           := NULLIF(pg_catalog.btrim(v_unsched ->> 'zone'), '');
    v_image_url      := NULLIF(pg_catalog.btrim(v_unsched ->> 'imageUrl'), '');
    v_lat            := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'latitude', 'null'::jsonb)) = 'number' THEN (v_unsched ->> 'latitude')::DOUBLE PRECISION END;
    v_lng            := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'longitude', 'null'::jsonb)) = 'number' THEN (v_unsched ->> 'longitude')::DOUBLE PRECISION END;
    v_duration_min   := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_unsched -> 'durationMinutes', 'null'::jsonb)) = 'number' THEN (v_unsched ->> 'durationMinutes')::INTEGER END;
    v_is_shortlisted := COALESCE((v_unsched ->> 'isShortlisted')::BOOLEAN, TRUE);
    v_meta := CASE
      WHEN v_unsched ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_unsched -> 'attractionMetadata') = 'object' THEN v_unsched -> 'attractionMetadata'
      ELSE '{}'::jsonb
    END;

    IF v_attr_id = ANY(v_visited_ids) OR COALESCE(NULLIF(pg_catalog.btrim(v_unsched ->> 'status'), ''), 'pending') = 'visited' THEN
      v_loc_status := 'visited';
      v_meta := v_meta || '{"legacyVisitedWithoutTimestamp": true}'::jsonb;
      IF NOT (v_attr_id = ANY(v_matched_vis_ids)) THEN
        v_matched_vis_ids := pg_catalog.array_append(v_matched_vis_ids, v_attr_id);
      END IF;
    ELSE
      v_loc_status := 'pending';
    END IF;

    INSERT INTO public.itinerary_locations (
      trip_id, itinerary_day_id, user_id, attraction_id, location_name, description,
      category, area, zone, image_url, latitude, longitude, duration_minutes,
      sequence_order, is_shortlisted, status, visited_at, attraction_metadata
    ) VALUES (
      v_trip_id, NULL, v_uid, v_attr_id, v_loc_name, v_desc,
      v_category, v_area, v_zone, v_image_url, v_lat, v_lng, v_duration_min,
      v_unsched_idx, v_is_shortlisted, v_loc_status, NULL, v_meta
    )
    ON CONFLICT (trip_id, attraction_id) WHERE itinerary_day_id IS NULL AND attraction_id IS NOT NULL DO NOTHING
    RETURNING * INTO v_loc_row;

    IF NOT FOUND THEN
      SELECT * INTO v_loc_row
        FROM public.itinerary_locations
       WHERE trip_id = v_trip_id AND itinerary_day_id IS NULL AND attraction_id = v_attr_id FOR UPDATE;
      IF NOT FOUND
         OR v_loc_row.user_id IS DISTINCT FROM v_uid
         OR v_loc_row.itinerary_day_id IS NOT NULL
         OR v_loc_row.location_name IS DISTINCT FROM v_loc_name
         OR v_loc_row.description IS DISTINCT FROM v_desc
         OR v_loc_row.category IS DISTINCT FROM v_category
         OR v_loc_row.area IS DISTINCT FROM v_area
         OR v_loc_row.zone IS DISTINCT FROM v_zone
         OR v_loc_row.image_url IS DISTINCT FROM v_image_url
         OR v_loc_row.latitude IS DISTINCT FROM v_lat
         OR v_loc_row.longitude IS DISTINCT FROM v_lng
         OR v_loc_row.duration_minutes IS DISTINCT FROM v_duration_min
         OR v_loc_row.sequence_order IS DISTINCT FROM v_unsched_idx
         OR v_loc_row.is_shortlisted IS DISTINCT FROM v_is_shortlisted
         OR v_loc_row.status IS DISTINCT FROM v_loc_status
         OR v_loc_row.visited_at IS NOT NULL
         OR v_loc_row.attraction_metadata IS DISTINCT FROM v_meta THEN
        RAISE EXCEPTION 'Conflicting unscheduled location "%" on trip % does not match incoming payload.', v_attr_id, v_trip_id
          USING ERRCODE = '23505';
      END IF;
    END IF;
    v_verified_un_ids := pg_catalog.array_append(v_verified_un_ids, v_loc_row.id);
    v_unsched_idx := v_unsched_idx + 1;
  END LOOP;

  -- Visited-only locations (deduplicated visitedAttractionIds absent from days & unscheduledLocations)
  FOREACH v_vis_id IN ARRAY v_visited_ids LOOP
    IF NOT (v_vis_id = ANY(v_matched_vis_ids)) THEN
      v_snap := CASE
        WHEN v_vis_snaps_json ? v_vis_id AND pg_catalog.jsonb_typeof(v_vis_snaps_json -> v_vis_id) = 'object' THEN v_vis_snaps_json -> v_vis_id
        ELSE '{}'::jsonb
      END;
      v_loc_name  := COALESCE(NULLIF(pg_catalog.btrim(v_snap ->> 'locationName'), ''), v_vis_id);
      v_desc      := v_snap ->> 'description';
      v_category  := NULLIF(pg_catalog.btrim(v_snap ->> 'category'), '');
      v_area      := NULLIF(pg_catalog.btrim(v_snap ->> 'area'), '');
      v_zone      := NULLIF(pg_catalog.btrim(v_snap ->> 'zone'), '');
      v_image_url := NULLIF(pg_catalog.btrim(v_snap ->> 'imageUrl'), '');
      v_lat       := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'latitude', 'null'::jsonb)) = 'number' THEN (v_snap ->> 'latitude')::DOUBLE PRECISION END;
      v_lng       := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'longitude', 'null'::jsonb)) = 'number' THEN (v_snap ->> 'longitude')::DOUBLE PRECISION END;
      v_duration_min := CASE WHEN pg_catalog.jsonb_typeof(COALESCE(v_snap -> 'durationMinutes', 'null'::jsonb)) = 'number' THEN (v_snap ->> 'durationMinutes')::INTEGER END;
      v_meta := CASE
        WHEN v_snap ? 'attractionMetadata' AND pg_catalog.jsonb_typeof(v_snap -> 'attractionMetadata') = 'object' THEN v_snap -> 'attractionMetadata'
        ELSE '{}'::jsonb
      END
        || '{"legacyVisitedWithoutTimestamp": true}'::jsonb
        || CASE WHEN NOT (v_vis_snaps_json ? v_vis_id AND pg_catalog.jsonb_typeof(v_vis_snaps_json -> v_vis_id) = 'object')
                THEN '{"missingFromCatalog": true}'::jsonb ELSE '{}'::jsonb END;

      INSERT INTO public.itinerary_locations (
        trip_id, itinerary_day_id, user_id, attraction_id, location_name, description,
        category, area, zone, image_url, latitude, longitude, duration_minutes,
        sequence_order, is_shortlisted, status, visited_at, attraction_metadata
      ) VALUES (
        v_trip_id, NULL, v_uid, v_vis_id, v_loc_name, v_desc,
        v_category, v_area, v_zone, v_image_url, v_lat, v_lng, v_duration_min,
        v_unsched_idx, FALSE, 'visited', NULL, v_meta
      )
      ON CONFLICT (trip_id, attraction_id) WHERE itinerary_day_id IS NULL AND attraction_id IS NOT NULL DO NOTHING
      RETURNING * INTO v_loc_row;

      IF NOT FOUND THEN
        SELECT * INTO v_loc_row
          FROM public.itinerary_locations
         WHERE trip_id = v_trip_id AND itinerary_day_id IS NULL AND attraction_id = v_vis_id FOR UPDATE;
        IF NOT FOUND
           OR v_loc_row.user_id IS DISTINCT FROM v_uid
           OR v_loc_row.itinerary_day_id IS NOT NULL
           OR v_loc_row.location_name IS DISTINCT FROM v_loc_name
           OR v_loc_row.description IS DISTINCT FROM v_desc
           OR v_loc_row.category IS DISTINCT FROM v_category
           OR v_loc_row.area IS DISTINCT FROM v_area
           OR v_loc_row.zone IS DISTINCT FROM v_zone
           OR v_loc_row.image_url IS DISTINCT FROM v_image_url
           OR v_loc_row.latitude IS DISTINCT FROM v_lat
           OR v_loc_row.longitude IS DISTINCT FROM v_lng
           OR v_loc_row.duration_minutes IS DISTINCT FROM v_duration_min
           OR v_loc_row.sequence_order IS DISTINCT FROM v_unsched_idx
           OR v_loc_row.is_shortlisted IS DISTINCT FROM FALSE
           OR v_loc_row.status IS DISTINCT FROM 'visited'
           OR v_loc_row.visited_at IS NOT NULL
           OR v_loc_row.attraction_metadata IS DISTINCT FROM v_meta THEN
          RAISE EXCEPTION 'Conflicting visited-only location "%" on trip % does not match incoming payload.', v_vis_id, v_trip_id
            USING ERRCODE = '23505';
        END IF;
      END IF;
      v_verified_un_ids := pg_catalog.array_append(v_verified_un_ids, v_loc_row.id);
      v_unsched_idx := v_unsched_idx + 1;
    END IF;
  END LOOP;

  -- Exact-set orphan guard across all child tables
  IF EXISTS (SELECT 1 FROM public.itinerary_days WHERE trip_id = v_trip_id AND NOT (id = ANY(v_verified_day_ids))) THEN
    RAISE EXCEPTION 'Verification failed: unexpected extra itinerary_days rows exist for trip %.', v_trip_id USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.itinerary_locations WHERE trip_id = v_trip_id AND itinerary_day_id IS NOT NULL AND NOT (id = ANY(v_verified_stop_ids))) THEN
    RAISE EXCEPTION 'Verification failed: unexpected extra scheduled stops exist for trip %.', v_trip_id USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.itinerary_locations WHERE trip_id = v_trip_id AND itinerary_day_id IS NULL AND NOT (id = ANY(v_verified_un_ids))) THEN
    RAISE EXCEPTION 'Verification failed: unexpected extra unscheduled locations exist for trip %.', v_trip_id USING ERRCODE = 'P0001';
  END IF;

  -- Baseline history row once (including fallback timestamp note promised in Section 5; never swipe history)
  IF NOT EXISTS (SELECT 1 FROM public.trip_status_history WHERE trip_id = v_trip_id) THEN
    v_history_reason := pg_catalog.format(
      'Imported from guest storage (legacy_status=%s%s)',
      v_legacy_status,
      CASE
        WHEN v_mapped_status = 'ongoing' AND pg_catalog.jsonb_typeof(p_payload -> 'startedAtMs') IS DISTINCT FROM 'number'
          THEN '; actual_start_at defaulted from legacy createdAt'
        WHEN v_mapped_status = 'completed' AND pg_catalog.jsonb_typeof(p_payload -> 'completedAtMs') IS DISTINCT FROM 'number'
          THEN '; completed_at defaulted from legacy updatedAt'
        ELSE ''
      END
    );
    INSERT INTO public.trip_status_history (trip_id, user_id, previous_status, new_status, changed_at, reason)
    VALUES (v_trip_id, v_uid, NULL, v_mapped_status, v_legacy_created_at, v_history_reason);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.trip_status_history
     WHERE trip_id = v_trip_id AND user_id = v_uid AND previous_status IS NULL AND new_status = v_mapped_status
  ) THEN
    RAISE EXCEPTION 'Verification failed: missing baseline status history for trip %.', v_trip_id USING ERRCODE = 'P0001';
  END IF;

  -- Stamp immutable migration verification provenance ONLY after every record is verified
  UPDATE public.trips
     SET migration_verified_at = v_now,
         migration_checksum    = v_payload_checksum
   WHERE id = v_trip_id AND user_id = v_uid;

  RETURN pg_catalog.jsonb_build_object(
    'trip_id',                       v_trip_id,
    'was_existing',                  v_was_existing,
    'already_verified',              FALSE,
    'initial_migrated_status',       v_mapped_status,
    'current_status',                v_mapped_status,
    'post_import_lifecycle_changed', FALSE,
    'verified_day_ids',              v_verified_day_ids,
    'verified_stop_ids',             v_verified_stop_ids,
    'verified_unsched_ids',          v_verified_un_ids,
    'verified',                      TRUE
  );
END;
$$;

REVOKE ALL ON FUNCTION public.import_legacy_trip(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_legacy_trip(JSONB) TO authenticated;
```

---

## 10. Account Deletion (Deferred Outside Phase 2)

- **No deletion UI, RPC, or `DELETE` grant on `profiles` in Phase 2.**
- **Cascade impact:** Deleting an `auth.users` row via admin/service-role irreversibly deletes all rows across `profiles`, `travel_preferences`, `trips`, `itinerary_days`, `itinerary_locations`, and `trip_status_history`. Browser IndexedDB is unaffected.
- **Future policy (separate approval):** Data export → re-auth confirmation → `service_role` Edge Function (hard delete vs. 30-day soft-delete grace period).

---

## 11. Conflicts, Rollback & Remaining Risks

- **Code conflicts to resolve in Phases 2–6:** `TripStatus` lacks `'cancelled'` and uses `'in_progress'`/`'finalized'`; `lokalDb` shares `preferences` store with `'active_trip'`; `LoginPage`/`SignupPage` are currently UI-only; `ProfilePage` has no real auth gating; `vite-env.d.ts` needs `VITE_SUPABASE_*` types.
- **Rollback:** Phase 2 adds new Supabase tables only (zero impact on IndexedDB). Down migration drops triggers, RPCs, and tables in reverse FK order (`trip_status_history` → `itinerary_locations` → `itinerary_days` → `trips` → `travel_preferences` → `profiles`).
- **Remaining risks:**
  1. **Manifest loss on client device:** If the client loses its local `legacyId → migrationUuid` map and retries with a brand-new `migrationUuid`, Phase B intentionally rejects with `23505` (`legacy_id_migration_uuid_mismatch`); client UI should handle this by querying existing trips by `legacy_id` and guiding the user rather than retrying with a new UUID.
  2. **Catalog edits between import and retry:** Because `migration_checksum` hashes the canonical JSONB payload (including static attraction snapshots), a retry after a frontend bundle upgrade that alters static attraction descriptions will mismatch the original checksum; client should snapshot payloads or surface an already-imported resolution prompt if `legacy_id` is already verified.
  3. **PostgreSQL version:** Requires PG ≥ 15 for `ON DELETE SET NULL (itinerary_day_id)` (Supabase default is PG 15/17).
  4. **Concurrent multi-device edits:** Lifecycle transitions are serialized via `FOR UPDATE`, whereas direct stop/day edits should add `updated_at` optimistic concurrency checks in Phase 6/7.
  5. **Signup email-confirmation state:** When email confirmation is enabled, `signUp()` returns `session === null`; `AuthContext` must not treat that as authenticated.
  6. **Username race on signup:** `handle_new_user()` deterministically suffixes collisions on `uq_profiles_username_lower`; client should check availability pre-signup and display the assigned username if a concurrent race triggered a suffix.

**STOP — Awaiting explicit authorization to proceed to Phase 2.**
