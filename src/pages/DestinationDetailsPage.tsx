import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock,
  Info,
  Layers,
  MapPin,
  Minus,
  Plus,
  Sun,
} from 'lucide-react';
import { getDestinationById } from '../data/destinations';
import { getAttractionsForDestination } from '../data/attractions';
import { DestinationImage } from '../components/DestinationImage';
import { CategoryBadge } from '../components/CategoryBadge';
import { AttractionPracticalDetails } from '../components/AttractionPracticalDetails';
import { useApp } from '../context/AppContext';
import { formatDateRange, formatDurationMinutes } from '../utils/dates';

export function DestinationDetailsPage() {
  const { destinationId } = useParams<{ destinationId: string }>();
  const navigate = useNavigate();
  const { setActiveDestination, getOrCreateSession, updateTripDraft } = useApp();

  const destination = destinationId ? getDestinationById(destinationId) : undefined;

  useEffect(() => {
    if (destination) {
      setActiveDestination(destination.id);
    }
  }, [destination, setActiveDestination]);

  if (!destination) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Destination not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Choose one of our curated Indian destinations to start planning.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-hover"
        >
          Back to Discover
        </Link>
      </div>
    );
  }

  const session = getOrCreateSession(destination.id);
  const attractions = getAttractionsForDestination(destination.id, { seasonal: true });
  const savedCount = session.savedAttractionIds.length;
  const { draft } = session;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        All destinations
      </Link>

      {/* Cover Hero Card */}
      <div className="overflow-hidden rounded-2xl border border-border/90 bg-white shadow-card">
        <div className="relative">
          <DestinationImage
            src={destination.coverImage}
            alt={`${destination.name}, ${destination.stateName}`}
            destinationId={destination.id}
            priority
            className="aspect-[16/9] max-h-[440px] w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9">
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-white/94 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-ink uppercase backdrop-blur">
              <MapPin className="h-3.5 w-3.5 text-terracotta" />
              {destination.regionType === 'Union Territory'
                ? `${destination.stateName} (Union Territory)`
                : destination.stateName}
            </span>
            <h1 className="mt-3 font-serif text-4xl font-medium tracking-[-0.015em] text-white sm:text-5xl lg:text-6xl">
              {destination.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/90 sm:text-base">
              {destination.tagline}
            </p>
          </div>
        </div>

        <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Destination Story & Top Attractions */}
          <div className="space-y-6">
            <p className="text-sm leading-relaxed text-ink-muted sm:text-[0.95rem]">
              {destination.description}
            </p>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl bg-surface p-3.5">
                <CalendarDays className="h-4 w-4 text-teal" />
                <p className="mt-2 text-[11px] text-ink-soft">Suggested stay</p>
                <p className="text-sm font-semibold text-ink">{destination.recommendedDays}</p>
              </div>
              <div className="rounded-2xl bg-surface p-3.5">
                <Sun className="h-4 w-4 text-sky" />
                <p className="mt-2 text-[11px] text-ink-soft">Best season</p>
                <p className="text-sm font-semibold text-ink">{destination.bestSeason}</p>
              </div>
              <div className="col-span-2 rounded-2xl bg-surface p-3.5 sm:col-span-1">
                <Layers className="h-4 w-4 text-sage" />
                <p className="mt-2 text-[11px] text-ink-soft">Curated stack</p>
                <p className="text-sm font-semibold text-ink tabular-nums">
                  {attractions.length} places
                </p>
              </div>
            </div>

            <div>
              <h2 className="editorial-heading text-sm text-ink">
                Best-known <span className="text-terracotta">Attractions</span>
              </h2>
              <div className="mt-3.5 space-y-3">
                {attractions.slice(0, 4).map((place) => (
                  <div
                    key={place.id}
                    className="space-y-3 rounded-xl border border-border/80 bg-surface/55 p-3.5 transition hover:border-sand-dark hover:bg-white"
                  >
                    <div className="flex items-start gap-3.5">
                      <DestinationImage
                        src={place.image}
                        alt={place.name}
                        destinationId={destination.id}
                        category={place.category}
                        className="h-18 w-24 shrink-0 rounded-lg border border-border/70 sm:h-20 sm:w-28"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-serif text-lg leading-snug font-medium text-ink">
                              {place.name}
                            </p>
                            <CategoryBadge category={place.category} />
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-ink-soft tabular-nums">
                            <Clock className="h-3.5 w-3.5" />
                            {formatDurationMinutes(place.estimatedDurationMinutes)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {place.description}
                        </p>
                      </div>
                    </div>
                    <AttractionPracticalDetails
                      attraction={place}
                      destinationName={destination.name}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl bg-sky-soft/70 p-3.5 text-xs leading-relaxed text-ink-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky" />
              <span>{destination.sampleNotice}</span>
            </div>
          </div>

          {/* Flexible Trip Dates Card */}
          <div className="flex flex-col rounded-3xl border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-ink">Pick your dates</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Choose any arrival and departure date. Your duration updates automatically.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="dest-arrival"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Arrival date
                </label>
                <input
                  id="dest-arrival"
                  type="date"
                  value={draft.arrivalDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      updateTripDraft(destination.id, { arrivalDate: e.target.value });
                    }
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink focus:border-teal focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="dest-departure"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Departure date
                </label>
                <input
                  id="dest-departure"
                  type="date"
                  min={draft.arrivalDate}
                  value={draft.departureDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      updateTripDraft(destination.id, { departureDate: e.target.value });
                    }
                  }}
                  className="mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-sm text-ink focus:border-teal focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-border bg-white px-4 py-3">
                <div>
                  <p className="text-xs text-ink-soft">Trip length</p>
                  <p className="text-sm font-semibold text-ink tabular-nums">
                    {draft.durationDays} {draft.durationDays === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Decrease trip days"
                    onClick={() =>
                      updateTripDraft(destination.id, {
                        durationDays: Math.max(1, draft.durationDays - 1),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink transition hover:bg-surface-warm"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Increase trip days"
                    onClick={() =>
                      updateTripDraft(destination.id, {
                        durationDays: Math.min(14, draft.durationDays + 1),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border text-ink transition hover:bg-surface-warm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-center text-xs text-ink-soft">
                {formatDateRange(draft.arrivalDate, draft.departureDate)}
              </p>
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => navigate(`/destination/${destination.id}/swipe`)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-teal px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-teal-hover"
              >
                Explore places
                <ArrowRight className="h-4 w-4" />
              </button>

              {savedCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigate(`/destination/${destination.id}/plan`)}
                  className="flex w-full items-center justify-center gap-2 rounded-full border border-border bg-white px-5 py-3 text-sm font-medium text-ink transition hover:bg-surface-warm"
                >
                  Configure trip ({savedCount} saved)
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
