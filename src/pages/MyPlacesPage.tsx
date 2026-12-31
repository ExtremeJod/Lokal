import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Compass,
  FolderOpen,
  Map as MapIcon,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { formatDateRange } from '../utils/dates';
import {
  getTripStopCounts,
  normalizeTripStatus,
  TripStatusBadge,
} from '../components/TripStatusBadge';
import type { RegionType, SavedItinerary } from '../types/travel';

interface GroupedRegion {
  stateId: string;
  stateName: string;
  regionType: RegionType;
  destinations: Array<{
    destinationId: string;
    destinationName: string;
    itineraries: SavedItinerary[];
  }>;
}

export function MyPlacesPage() {
  const { isAuthenticated } = useAuth();
  const { itineraries, deleteSavedItinerary, startNewTrip } = useApp();
  const navigate = useNavigate();
  const [collapsedStates, setCollapsedStates] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const hierarchy: GroupedRegion[] = useMemo(() => {
    const stateMap = new Map<string, GroupedRegion>();

    for (const trip of itineraries) {
      let region = stateMap.get(trip.stateId);
      if (!region) {
        region = {
          stateId: trip.stateId,
          stateName: trip.stateName,
          regionType: trip.regionType,
          destinations: [],
        };
        stateMap.set(trip.stateId, region);
      }

      let destGroup = region.destinations.find((d) => d.destinationId === trip.destinationId);
      if (!destGroup) {
        destGroup = {
          destinationId: trip.destinationId,
          destinationName: trip.destinationName,
          itineraries: [],
        };
        region.destinations.push(destGroup);
      }

      destGroup.itineraries.push(trip);
    }

    return Array.from(stateMap.values())
      .map((region) => ({
        ...region,
        destinations: region.destinations
          .map((d) => ({
            ...d,
            itineraries: [...d.itineraries].sort((a, b) => b.updatedAt - a.updatedAt),
          }))
          .sort((a, b) => a.destinationName.localeCompare(b.destinationName)),
      }))
      .sort((a, b) => a.stateName.localeCompare(b.stateName));
  }, [itineraries]);

  const toggleRegion = (stateId: string) => {
    setCollapsedStates((prev) => ({ ...prev, [stateId]: !prev[stateId] }));
  };

  const handlePlanTrip = async () => {
    await startNewTrip();
    navigate('/plan-trip');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10 lg:px-8">
      {/* Top Header with Prominent Plan a Trip CTA */}
      <div className="flex flex-col gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-script text-xl text-terracotta">Your Travel Dossier</p>
          <h1 className="mt-0.5 font-serif text-4xl font-medium tracking-[-0.015em] text-ink sm:text-[2.75rem]">
            My Places
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Plan a new trip or open your saved itineraries organized by State / Union Territory → Destination.
          </p>
        </div>

        <button
          type="button"
          onClick={handlePlanTrip}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-teal-hover"
        >
          <Plus className="h-4 w-4" />
          Plan a Trip
        </button>
      </div>

      {/* Saved Trips Section */}
      <section aria-labelledby="saved-trips-heading" className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 id="saved-trips-heading" className="text-xl font-semibold text-ink">
            Saved Trips
          </h2>
          <span className="text-xs font-medium text-ink-soft tabular-nums">
            {itineraries.length} {itineraries.length === 1 ? 'itinerary' : 'itineraries'}
          </span>
        </div>

        {itineraries.length === 0 ? (
          <div className="mt-4 rounded-[28px] border border-dashed border-sand-dark bg-white px-6 py-14 text-center shadow-card">
            <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-soft text-sky">
              <MapIcon className="h-7 w-7" />
            </span>
            <h3 className="mt-4 font-serif text-2xl font-medium text-ink">No saved trips yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
              Start a fresh trip by choosing where you’re travelling from, where you’re going, your dates, and attractions you’d like to explore.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handlePlanTrip}
                className="inline-flex items-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white hover:bg-teal-hover"
              >
                <Plus className="h-4 w-4" />
                Plan a Trip
              </button>
              <Link
                to="/"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink hover:bg-surface-warm"
              >
                <Compass className="h-4 w-4 text-teal" />
                Discover destinations
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            {hierarchy.map((region) => {
              const isCollapsed = Boolean(collapsedStates[region.stateId]);
              const totalTripsInRegion = region.destinations.reduce(
                (sum, d) => sum + d.itineraries.length,
                0,
              );
              return (
                <section
                  key={region.stateId}
                  className="overflow-hidden rounded-[26px] border border-border/80 bg-white shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => toggleRegion(region.stateId)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full items-center justify-between gap-3 bg-surface/70 px-5 py-4 text-left transition hover:bg-surface-warm/70 sm:px-6"
                  >
                    <div className="flex items-center gap-3">
                      {isCollapsed ? (
                        <ChevronRight className="h-4.5 w-4.5 text-ink-soft" />
                      ) : (
                        <ChevronDown className="h-4.5 w-4.5 text-teal" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold text-ink">{region.stateName}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              region.regionType === 'Union Territory'
                                ? 'bg-sky-soft text-[#2B688E]'
                                : 'bg-surface-warm text-ink-muted'
                            }`}
                          >
                            {region.regionType}
                          </span>
                        </div>
                        <p className="text-xs text-ink-soft tabular-nums">
                          {region.destinations.length}{' '}
                          {region.destinations.length === 1 ? 'destination' : 'destinations'},{' '}
                          {totalTripsInRegion}{' '}
                          {totalTripsInRegion === 1 ? 'itinerary' : 'itineraries'}
                        </p>
                      </div>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border/70 px-5 py-2 sm:px-6">
                      {region.destinations.map((destGroup) => (
                        <div key={destGroup.destinationId} className="py-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
                              <FolderOpen className="h-4 w-4 text-teal" />
                              {destGroup.destinationName}
                              <span className="text-xs font-normal text-ink-soft tabular-nums">
                                ({destGroup.itineraries.length})
                              </span>
                            </h4>
                            <button
                              type="button"
                              onClick={async () => {
                                await startNewTrip(destGroup.destinationId);
                                navigate('/plan-trip');
                              }}
                              className="text-xs font-medium text-teal hover:underline"
                            >
                              Plan another {destGroup.destinationName} trip
                            </button>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            {destGroup.itineraries.map((trip) => {
                              const { visitedCount, totalCount: scheduledCount } =
                                getTripStopCounts(trip);
                              return (
                                <article
                                  key={trip.id}
                                  className="flex flex-col rounded-2xl border border-border/80 bg-surface/60 p-4 transition hover:border-teal/40 hover:bg-white"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <Link
                                        to={`/saved-trips/${trip.id}`}
                                        className="text-base font-semibold text-ink hover:text-teal"
                                      >
                                        {trip.name}
                                      </Link>
                                      <TripStatusBadge
                                        status={trip.status}
                                        visitedCount={visitedCount}
                                        totalCount={scheduledCount}
                                      />
                                    </div>
                                    {(!isAuthenticated ||
                                      normalizeTripStatus(trip.status) === 'upcoming') &&
                                      (confirmDeleteId === trip.id ? (
                                        <div className="flex items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={async () => {
                                              await deleteSavedItinerary(trip.id);
                                              setConfirmDeleteId(null);
                                            }}
                                            className="rounded-full bg-terracotta px-2.5 py-1 text-[11px] font-semibold text-white"
                                          >
                                            Delete
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(null)}
                                            className="rounded-full border border-border bg-white px-2.5 py-1 text-[11px] text-ink-muted"
                                          >
                                            Keep
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          aria-label={`Delete ${trip.name}`}
                                          onClick={() => setConfirmDeleteId(trip.id)}
                                          className="rounded-full p-1 text-ink-soft hover:bg-terracotta-soft hover:text-terracotta"
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </button>
                                      ))}
                                  </div>

                                  {trip.startingLocation && (
                                    <p className="mt-1 text-xs text-ink-soft">
                                      From {trip.startingLocation} → {trip.destinationName}
                                    </p>
                                  )}

                                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                                    <span className="inline-flex items-center gap-1">
                                      <CalendarDays className="h-3.5 w-3.5 text-teal" />
                                      {formatDateRange(trip.arrivalDate, trip.departureDate)}
                                    </span>
                                    <span className="inline-flex items-center gap-1 tabular-nums">
                                      <Users className="h-3.5 w-3.5 text-sky" />
                                      {trip.travellers}
                                    </span>
                                  </div>

                                  <div className="mt-auto flex items-center justify-between pt-3 text-xs">
                                    <span className="text-ink-soft tabular-nums">
                                      {trip.durationDays}d • {scheduledCount} scheduled /{' '}
                                      {trip.shortlistedAttractionIds.length} saved
                                    </span>
                                    <Link
                                      to={`/saved-trips/${trip.id}`}
                                      className="inline-flex items-center gap-1 font-semibold text-teal hover:underline"
                                    >
                                      Open
                                      <ArrowRight className="h-3.5 w-3.5" />
                                    </Link>
                                  </div>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
