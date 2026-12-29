import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkCheck,
  CalendarDays,
  Clock,
  Layers,
  Map as MapIcon,
  MapPin,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DESTINATIONS } from '../data/destinations';
import { getAttractionsByIds } from '../data/attractions';
import { getScheduledAttractionIds } from '../services/itineraryEngine';
import { CategoryBadge } from '../components/CategoryBadge';
import { DestinationImage } from '../components/DestinationImage';
import { AttractionPracticalDetails } from '../components/AttractionPracticalDetails';
import { useApp } from '../context/AppContext';
import { formatDateRange, formatDurationMinutes } from '../utils/dates';

export function MyPlacesPage() {
  const {
    sessions,
    itineraries,
    activeDestinationId,
    setActiveDestination,
    removeSavedAttraction,
    showToast,
  } = useApp();
  const navigate = useNavigate();

  const destinationsWithSaves = DESTINATIONS.filter(
    (d) => (sessions[d.id]?.savedAttractionIds.length ?? 0) > 0,
  );

  const initialTab =
    destinationsWithSaves.find((d) => d.id === activeDestinationId)?.id ??
    destinationsWithSaves[0]?.id ??
    activeDestinationId;

  const [selectedId, setSelectedId] = useState<string>(initialTab);

  const activeDest =
    DESTINATIONS.find((d) => d.id === selectedId) ??
    DESTINATIONS.find((d) => d.id === activeDestinationId) ??
    DESTINATIONS[0];

  const session = sessions[activeDest.id];
  const savedAttractions = getAttractionsByIds(session?.savedAttractionIds ?? []);
  const scheduledIds = getScheduledAttractionIds(session?.activeItineraryDays ?? []);

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
            My Places
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Your shortlisted attractions, trip planner, and saved itineraries in one place. Shortlisted spots stay separate from scheduled itinerary stops.
          </p>
        </div>
      </div>

      {/* Primary Action Cards: Plan Trip + Saved Trips */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-3xl border border-teal/25 bg-teal-soft/55 p-5 shadow-card">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-teal">
              <Sparkles className="h-3.5 w-3.5" />
              Trip Planner
            </span>
            <h2 className="mt-3 text-lg font-semibold text-ink">Plan a trip</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Choose where you’re going, set flexible arrival and departure dates, pace, and travellers to generate a day-wise schedule.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveDestination(activeDest.id);
                navigate(`/destination/${activeDest.id}/plan`);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-teal-hover sm:text-sm"
            >
              Plan trip
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to={`/destination/${activeDest.id}/swipe`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2.5 text-xs font-medium text-ink transition hover:bg-surface-warm sm:text-sm"
            >
              <Layers className="h-4 w-4 text-teal" />
              Explore {activeDest.name}
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-3xl border border-border/80 bg-white p-5 shadow-card">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-soft px-3 py-1 text-xs font-semibold text-[#2B688E]">
              <MapIcon className="h-3.5 w-3.5" />
              Saved Trips
            </span>
            <h2 className="mt-3 text-lg font-semibold text-ink">
              {itineraries.length}{' '}
              {itineraries.length === 1 ? 'saved itinerary' : 'saved itineraries'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Organized by State / Union Territory → Destination → Individual Itinerary. Multiple trips per city stay independent.
            </p>
          </div>

          {itineraries.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {itineraries.slice(0, 2).map((trip) => (
                <Link
                  key={trip.id}
                  to={`/saved-trips/${trip.id}`}
                  className="flex items-center justify-between rounded-xl bg-surface px-3 py-2 text-xs transition hover:bg-surface-warm"
                >
                  <span className="truncate font-semibold text-ink">
                    {trip.name}{' '}
                    <span className="font-normal text-ink-soft">({trip.destinationName})</span>
                  </span>
                  <span className="ml-2 shrink-0 text-ink-soft">
                    {formatDateRange(trip.arrivalDate, trip.departureDate)}
                  </span>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-4">
            <Link
              to="/saved-trips"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition hover:bg-surface-warm sm:text-sm"
            >
              Open Saved Trips
              <ArrowRight className="h-4 w-4 text-teal" />
            </Link>
          </div>
        </div>
      </div>

      {/* Shortlisted Places Section */}
      <section aria-labelledby="shortlist-heading" className="mt-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="shortlist-heading" className="text-xl font-semibold text-ink">
              Shortlisted places
            </h2>
            <p className="text-xs text-ink-muted">
              Places you’ve saved to consider for a trip. Regenerating a schedule never erases these.
            </p>
          </div>
        </div>

        {destinationsWithSaves.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-dashed border-sand-dark bg-white px-6 py-12 text-center shadow-card">
            <BookmarkCheck className="mx-auto h-9 w-9 text-teal" />
            <h3 className="mt-3 text-base font-semibold text-ink">No shortlisted places yet</h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
              Discover a destination and save attractions you’d like to visit, or jump straight into Plan a trip above.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-hover"
              >
                Browse destinations
              </Link>
            </div>
          </div>
        ) : (
          <>
            {destinationsWithSaves.length > 1 && (
              <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto pb-1">
                {destinationsWithSaves.map((dest) => {
                  const count = sessions[dest.id]?.savedAttractionIds.length ?? 0;
                  const active = dest.id === activeDest.id;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(dest.id);
                        setActiveDestination(dest.id);
                      }}
                      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-ink bg-ink text-white'
                          : 'border-border bg-white text-ink-muted hover:text-ink'
                      }`}
                    >
                      {dest.name}
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-surface-warm text-ink'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {savedAttractions.map((place) => {
                const isScheduled = scheduledIds.has(place.id);
                return (
                  <div
                    key={place.id}
                    className="flex flex-col gap-3 overflow-hidden rounded-2xl border border-border/80 bg-white p-4 shadow-card"
                  >
                    <div className="flex gap-3.5">
                      <DestinationImage
                        src={place.image}
                        alt={place.name}
                        destinationId={activeDest.id}
                        category={place.category}
                        className="h-22 w-22 shrink-0 rounded-xl"
                      />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-ink">
                              {place.name}
                            </h3>
                            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-soft">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{place.area}</span>
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${place.name} from saved places`}
                            onClick={async () => {
                              await removeSavedAttraction(activeDest.id, place.id);
                              showToast(`Removed ${place.name}`);
                            }}
                            className="rounded-full p-1.5 text-ink-soft transition hover:bg-terracotta-soft hover:text-terracotta"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <CategoryBadge category={place.category} />
                          {isScheduled && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-soft px-2 py-0.5 text-[11px] font-medium text-teal">
                              <CalendarDays className="h-3 w-3" />
                              In draft
                            </span>
                          )}
                        </div>

                        <div className="mt-auto flex items-center justify-between pt-2 text-xs text-ink-soft">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            Est. {formatDurationMinutes(place.estimatedDurationMinutes)}
                          </span>
                          <span>{place.zone}</span>
                        </div>
                      </div>
                    </div>

                    <AttractionPracticalDetails
                      attraction={place}
                      destinationName={activeDest.name}
                    />
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
