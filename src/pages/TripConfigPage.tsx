import React, { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Car,
  Hotel,
  Minus,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react';
import { getDestinationById, DESTINATIONS } from '../data/destinations';
import type { TransportMode, TravelPace } from '../types/travel';
import { useApp } from '../context/AppContext';
import { formatDateRange } from '../utils/dates';
import { DestinationImage } from '../components/DestinationImage';

const PACE_OPTIONS: Array<{
  value: TravelPace;
  label: string;
  desc: string;
  hint: string;
}> = [
  {
    value: 'Relaxed',
    label: 'Relaxed',
    desc: 'Slow mornings, generous breaks, and easy afternoons.',
    hint: 'Up to 3 stops/day',
  },
  {
    value: 'Balanced',
    label: 'Balanced',
    desc: 'Classic sightseeing rhythm with breathing room for meals.',
    hint: 'Up to 4 stops/day',
  },
  {
    value: 'Packed',
    label: 'Packed',
    desc: 'See more highlights with tighter transitions across the day.',
    hint: 'Up to 6 stops/day',
  },
];

const TRANSPORT_OPTIONS: TransportMode[] = [
  'Cab / Private Car',
  'Auto-rickshaw & Walking',
  'Self-drive / Scooter',
  'Public Transit',
];

export function TripConfigPage() {
  const { destinationId } = useParams<{ destinationId: string }>();
  const navigate = useNavigate();
  const {
    setActiveDestination,
    getOrCreateSession,
    updateTripDraft,
    generateItineraryForDestination,
    showToast,
  } = useApp();

  const destination = destinationId ? getDestinationById(destinationId) : undefined;

  useEffect(() => {
    if (destination) setActiveDestination(destination.id);
  }, [destination, setActiveDestination]);

  if (!destination) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Destination not found</h1>
        <Link to="/" className="mt-4 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white">
          Go home
        </Link>
      </div>
    );
  }

  const session = getOrCreateSession(destination.id);
  const { draft } = session;
  const savedCount = session.savedAttractionIds.length;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savedCount === 0) {
      showToast('Save at least one place before generating');
      navigate(`/destination/${destination.id}/swipe`);
      return;
    }
    const result = await generateItineraryForDestination(destination.id);
    if (result.unscheduledIds.length > 0) {
      showToast(
        `Itinerary ready — ${result.unscheduledIds.length} saved spot(s) left in pool for your pace`,
      );
    } else {
      showToast('Itinerary generated');
    }
    navigate(`/destination/${destination.id}/itinerary`);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <Link
        to={`/destination/${destination.id}/swipe`}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to {destination.name} swipe deck
      </Link>

      <form onSubmit={handleGenerate} className="space-y-6">
        <div className="overflow-hidden rounded-[28px] border border-border/80 bg-white shadow-card">
          {/* Header Banner */}
          <div className="flex flex-col gap-4 border-b border-border/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
            <div className="flex items-center gap-4">
              <DestinationImage
                src={destination.coverImage}
                alt={destination.name}
                destinationId={destination.id}
                className="h-16 w-16 shrink-0 rounded-2xl sm:h-18 sm:w-18"
              />
              <div>
                <h1 className="font-serif text-2xl font-medium text-ink sm:text-3xl">
                  Configure your {destination.name} trip
                </h1>
                <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
                  {destination.regionType === 'Union Territory'
                    ? `${destination.stateName} (Union Territory)`
                    : destination.stateName}{' '}
                  • {formatDateRange(draft.arrivalDate, draft.departureDate)}
                </p>
              </div>
            </div>

            <Link
              to="/my-places"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-sage/30 bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage tabular-nums"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              {savedCount} saved {savedCount === 1 ? 'place' : 'places'}
            </Link>
          </div>

          <div className="space-y-7 p-5 sm:p-7">
            {/* Where am I going? */}
            <section>
              <label htmlFor="cfg-destination" className="block text-sm font-semibold text-ink">
                Where am I going?
              </label>
              <p className="mt-0.5 text-xs text-ink-muted">
                Switch destinations anytime to configure a trip for another city or state.
              </p>
              <select
                id="cfg-destination"
                value={destination.id}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setActiveDestination(nextId);
                  navigate(`/destination/${nextId}/plan`);
                }}
                className="mt-2.5 h-11 w-full rounded-xl border border-border bg-surface px-3.5 text-sm font-medium text-ink focus:border-teal focus:bg-white focus:outline-none sm:max-w-sm"
              >
                {DESTINATIONS.map((dest) => (
                  <option key={dest.id} value={dest.id}>
                    {dest.name} — {dest.regionType === 'Union Territory' ? `${dest.stateName} (UT)` : dest.stateName}
                  </option>
                ))}
              </select>
            </section>

            {/* Dates & Duration */}
            <section>
              <h2 className="text-sm font-semibold text-ink">Dates & duration</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Start on any day of the week. Changing dates or trip length stays in sync automatically.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="cfg-arrival" className="block text-xs font-medium text-ink-muted">
                    Arrival date
                  </label>
                  <input
                    id="cfg-arrival"
                    type="date"
                    value={draft.arrivalDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        updateTripDraft(destination.id, { arrivalDate: e.target.value });
                      }
                    }}
                    className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-departure" className="block text-xs font-medium text-ink-muted">
                    Departure date
                  </label>
                  <input
                    id="cfg-departure"
                    type="date"
                    min={draft.arrivalDate}
                    value={draft.departureDate}
                    onChange={(e) => {
                      if (e.target.value) {
                        updateTripDraft(destination.id, { departureDate: e.target.value });
                      }
                    }}
                    className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-ink-muted">Total duration</span>
                  <div className="mt-1.5 flex h-11 items-center justify-between rounded-xl border border-border bg-surface px-3">
                    <button
                      type="button"
                      aria-label="Decrease duration"
                      onClick={() =>
                        updateTripDraft(destination.id, {
                          durationDays: Math.max(1, draft.durationDays - 1),
                        })
                      }
                      className="rounded-full p-1 text-ink-muted hover:bg-white hover:text-ink"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-semibold text-ink tabular-nums">
                      {draft.durationDays} {draft.durationDays === 1 ? 'day' : 'days'}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase duration"
                      onClick={() =>
                        updateTripDraft(destination.id, {
                          durationDays: Math.min(14, draft.durationDays + 1),
                        })
                      }
                      className="rounded-full p-1 text-ink-muted hover:bg-white hover:text-ink"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Travellers & Accommodation */}
            <section className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Users className="h-4 w-4 text-teal" />
                  Travellers
                </label>
                <div className="mt-2.5 flex h-12 items-center justify-between rounded-xl border border-border bg-surface px-3.5">
                  <button
                    type="button"
                    aria-label="Decrease travellers"
                    onClick={() =>
                      updateTripDraft(destination.id, {
                        travellers: Math.max(1, draft.travellers - 1),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink hover:bg-surface-warm"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-sm font-semibold text-ink tabular-nums">
                    {draft.travellers} {draft.travellers === 1 ? 'traveller' : 'travellers'}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase travellers"
                    onClick={() =>
                      updateTripDraft(destination.id, {
                        travellers: Math.min(20, draft.travellers + 1),
                      })
                    }
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink hover:bg-surface-warm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cfg-hotel"
                  className="flex items-center gap-1.5 text-sm font-semibold text-ink"
                >
                  <Hotel className="h-4 w-4 text-sky" />
                  Stay area / hotel (optional)
                </label>
                <input
                  id="cfg-hotel"
                  type="text"
                  maxLength={90}
                  value={draft.accommodation ?? ''}
                  onChange={(e) =>
                    updateTripDraft(destination.id, { accommodation: e.target.value })
                  }
                  placeholder="e.g. Near Fateh Sagar or Old City haveli"
                  className="mt-2.5 h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
                />
              </div>
            </section>

            {/* Transport */}
            <section>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                <Car className="h-4 w-4 text-teal" />
                Preferred transportation
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {TRANSPORT_OPTIONS.map((mode) => {
                  const active = draft.transportMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateTripDraft(destination.id, { transportMode: mode })}
                      className={`rounded-2xl border px-4 py-3 text-left text-sm font-medium transition ${
                        active
                          ? 'border-teal bg-teal-soft text-teal'
                          : 'border-border bg-surface text-ink-muted hover:border-sand-dark hover:text-ink'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Travel Pace */}
            <section>
              <h2 className="text-sm font-semibold text-ink">Travel pace</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {PACE_OPTIONS.map((option) => {
                  const active = draft.pace === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => updateTripDraft(destination.id, { pace: option.value })}
                      className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-teal bg-teal-soft/80 shadow-sm'
                          : 'border-border bg-surface hover:border-sand-dark hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm font-semibold ${active ? 'text-teal' : 'text-ink'}`}>
                          {option.label}
                        </span>
                        <span className="text-[11px] font-medium text-ink-soft">{option.hint}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{option.desc}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Submit Bar */}
            {savedCount === 0 ? (
              <div className="rounded-2xl border border-sand-dark/60 bg-surface-warm p-4 text-center">
                <p className="text-sm font-medium text-ink">
                  You haven’t shortlisted any {destination.name} places yet.
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Swipe through the curated stack to choose the stops you’d like in your itinerary.
                </p>
                <Link
                  to={`/destination/${destination.id}/swipe`}
                  className="mt-3 inline-flex items-center gap-2 rounded-full bg-teal px-5 py-2.5 text-xs font-semibold text-white hover:bg-teal-hover"
                >
                  Explore {destination.name} places
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ) : (
              <div className="flex flex-col items-stretch justify-between gap-3 border-t border-border/70 pt-5 sm:flex-row sm:items-center">
                <p className="text-xs leading-relaxed text-ink-muted">
                  Our scheduler groups nearby {destination.name} attractions together, adds meal breaks, and leaves room for travel estimates.
                </p>
                <button
                  type="submit"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-teal px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-teal-hover"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate itinerary
                </button>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
