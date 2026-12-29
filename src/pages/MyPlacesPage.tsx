import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkCheck,
  CalendarDays,
  Clock,
  Layers,
  MapPin,
  Trash2,
} from 'lucide-react';
import { DESTINATIONS } from '../data/destinations';
import { getAttractionsByIds } from '../data/attractions';
import { getScheduledAttractionIds } from '../services/itineraryEngine';
import { CategoryBadge } from '../components/CategoryBadge';
import { DestinationImage } from '../components/DestinationImage';
import { useApp } from '../context/AppContext';
import { formatDurationMinutes } from '../utils/dates';

export function MyPlacesPage() {
  const { sessions, activeDestinationId, setActiveDestination, removeSavedAttraction, showToast } =
    useApp();
  const navigate = useNavigate();

  const destinationsWithSaves = DESTINATIONS.filter(
    (d) => (sessions[d.id]?.savedAttractionIds.length ?? 0) > 0,
  );

  const initialTab =
    destinationsWithSaves.find((d) => d.id === activeDestinationId)?.id ??
    destinationsWithSaves[0]?.id ??
    activeDestinationId;

  const [selectedId, setSelectedId] = useState<string>(initialTab);

  if (destinationsWithSaves.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:py-24">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-soft text-teal">
          <BookmarkCheck className="h-7 w-7" />
        </span>
        <h1 className="mt-4 font-serif text-3xl font-medium text-ink">No saved places yet</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-muted">
          Saved places are your personal shortlist before scheduling. Swipe right on attractions in any destination to build your shortlist.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to={`/destination/${activeDestinationId}/swipe`}
            className="inline-flex items-center gap-2 rounded-full bg-teal px-6 py-3 text-sm font-semibold text-white hover:bg-teal-hover"
          >
            <Layers className="h-4 w-4" />
            Start swiping
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink hover:bg-surface-warm"
          >
            Browse destinations
          </Link>
        </div>
      </div>
    );
  }

  const activeDest =
    destinationsWithSaves.find((d) => d.id === selectedId) ?? destinationsWithSaves[0];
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
            Your shortlisted attractions live here. Saving a place keeps it in your pool even when you rearrange or regenerate an itinerary.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveDestination(activeDest.id);
            navigate(`/destination/${activeDest.id}/plan`);
          }}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-hover"
        >
          Configure trip
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Destination Tabs */}
      {destinationsWithSaves.length > 1 && (
        <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1">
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

      {/* Distinction Strip */}
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <p className="text-xs text-ink-soft">Shortlisted for {activeDest.name}</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
            {savedAttractions.length}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <p className="text-xs text-ink-soft">Currently scheduled in draft</p>
          <p className="mt-1 text-2xl font-semibold text-teal tabular-nums">
            {savedAttractions.filter((a) => scheduledIds.has(a.id)).length}
          </p>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-border bg-white p-4 shadow-card">
          <div>
            <p className="text-xs text-ink-soft">Explore more places</p>
            <p className="mt-0.5 text-sm font-semibold text-ink">{activeDest.name} stack</p>
          </div>
          <Link
            to={`/destination/${activeDest.id}/swipe`}
            className="inline-flex items-center gap-1 rounded-full bg-teal-soft px-3.5 py-2 text-xs font-semibold text-teal hover:bg-teal hover:text-white"
          >
            Swipe
            <Layers className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Saved Places List */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {savedAttractions.map((place) => {
          const isScheduled = scheduledIds.has(place.id);
          return (
            <div
              key={place.id}
              className="flex gap-3.5 overflow-hidden rounded-2xl border border-border/80 bg-white p-3.5 shadow-card"
            >
              <DestinationImage
                src={place.image}
                alt={place.name}
                destinationId={activeDest.id}
                category={place.category}
                className="h-24 w-24 shrink-0 rounded-xl"
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-ink">{place.name}</h2>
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
          );
        })}
      </div>
    </div>
  );
}
