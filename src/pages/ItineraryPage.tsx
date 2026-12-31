import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Info,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Utensils,
} from 'lucide-react';
import { getDestinationById } from '../data/destinations';
import { getAttractionsByIds } from '../data/attractions';
import {
  formatClock12h,
  getScheduledAttractionIds,
  recalculateDaySchedule,
} from '../services/itineraryEngine';
import type { Attraction, ItineraryDay } from '../types/travel';
import { CategoryBadge } from '../components/CategoryBadge';
import { DestinationImage } from '../components/DestinationImage';
import { useApp } from '../context/AppContext';
import { formatDateRange, formatDurationMinutes, formatReadableDate } from '../utils/dates';
import { safeId } from '../utils/sanitize';

export interface ItineraryVisitTrackingProps {
  isStopVisited: (stopId: string, attractionId: string) => boolean;
  getStopVisitedAt?: (stopId: string) => number | undefined;
  togglingStopIds?: Record<string, boolean>;
  onToggleStopVisited: (stopId: string, attractionId: string, currentlyVisited: boolean) => void;
}

export interface ItineraryEditorPanelProps {
  destinationId: string;
  days: ItineraryDay[];
  shortlistedIds: string[];
  pace: 'Relaxed' | 'Balanced' | 'Packed';
  onDaysChange: (nextDays: ItineraryDay[]) => Promise<void> | void;
  visitTracking?: ItineraryVisitTrackingProps;
}

export function ItineraryEditorPanel({
  destinationId,
  days,
  shortlistedIds,
  pace,
  onDaysChange,
  visitTracking,
}: ItineraryEditorPanelProps) {
  const [addMenuDay, setAddMenuDay] = useState<number | null>(null);

  const attractionList = useMemo(
    () => getAttractionsByIds(shortlistedIds),
    [shortlistedIds],
  );
  const attractionLookup = useMemo(
    () => new Map<string, Attraction>(attractionList.map((a) => [a.id, a])),
    [attractionList],
  );
  const scheduledIds = useMemo(() => getScheduledAttractionIds(days), [days]);
  const unscheduled = useMemo(
    () => attractionList.filter((a) => !scheduledIds.has(a.id)),
    [attractionList, scheduledIds],
  );

  const updateDaysWithRecalc = async (rawDays: ItineraryDay[]) => {
    const recalculated = rawDays.map((day, idx) =>
      recalculateDaySchedule({ ...day, dayNumber: idx + 1 }, attractionLookup, pace),
    );
    await onDaysChange(recalculated);
  };

  const handleMoveWithinDay = async (dayIdx: number, stopIdx: number, delta: -1 | 1) => {
    const targetIdx = stopIdx + delta;
    const day = days[dayIdx];
    if (!day || targetIdx < 0 || targetIdx >= day.stops.length) return;
    const nextStops = [...day.stops];
    const [item] = nextStops.splice(stopIdx, 1);
    nextStops.splice(targetIdx, 0, item);
    const nextDays = days.map((d, i) => (i === dayIdx ? { ...d, stops: nextStops } : d));
    await updateDaysWithRecalc(nextDays);
  };

  const handleMoveToDay = async (fromDayIdx: number, stopId: string, toDayNumber: number) => {
    const toDayIdx = days.findIndex((d) => d.dayNumber === toDayNumber);
    if (toDayIdx === -1 || toDayIdx === fromDayIdx) return;
    const stop = days[fromDayIdx].stops.find((s) => s.id === stopId);
    if (!stop) return;
    const nextDays = days.map((d, i) => {
      if (i === fromDayIdx) return { ...d, stops: d.stops.filter((s) => s.id !== stopId) };
      if (i === toDayIdx) return { ...d, stops: [...d.stops, stop] };
      return d;
    });
    await updateDaysWithRecalc(nextDays);
  };

  const handleRemoveStop = async (dayIdx: number, stopId: string) => {
    const nextDays = days.map((d, i) =>
      i === dayIdx ? { ...d, stops: d.stops.filter((s) => s.id !== stopId) } : d,
    );
    await updateDaysWithRecalc(nextDays);
  };

  const handleAddStop = async (dayIdx: number, attraction: Attraction) => {
    const nextStop = {
      id: safeId('stop'),
      attractionId: attraction.id,
      startTimeEstimate: '10:00',
      durationMinutes: attraction.estimatedDurationMinutes,
    };
    const nextDays = days.map((d, i) =>
      i === dayIdx ? { ...d, stops: [...d.stops, nextStop] } : d,
    );
    setAddMenuDay(null);
    await updateDaysWithRecalc(nextDays);
  };

  return (
    <div className="space-y-6">
      {/* Unscheduled Shortlisted Pool */}
      {unscheduled.length > 0 && (
        <section className="rounded-3xl border border-sand-dark/60 bg-surface-warm/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Saved places not yet scheduled ({unscheduled.length})
              </h2>
              <p className="text-xs text-ink-muted">
                Still in your shortlist — add any of these to a day below without losing them.
              </p>
            </div>
            <Link
              to={`/destination/${destinationId}/swipe`}
              className="text-xs font-semibold text-teal hover:underline"
            >
              Find more places
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {unscheduled.map((place) => (
              <span
                key={place.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink"
              >
                {place.name}
                <span className="text-ink-soft">({formatDurationMinutes(place.estimatedDurationMinutes)})</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Day-by-Day Cards */}
      <div className="space-y-5">
        {days.map((day, dayIdx) => {
          const dayVisitMinutes = day.stops.reduce((sum, s) => sum + s.durationMinutes, 0);
          return (
            <section
              key={`${day.dayNumber}-${day.date}`}
              className="overflow-hidden rounded-3xl border border-border/80 bg-white shadow-card"
            >
              <div className="flex flex-col gap-2 border-b border-border/70 bg-surface/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-full bg-teal px-3 py-0.5 text-xs font-semibold text-white">
                      Day {day.dayNumber}
                    </span>
                    <span className="text-sm font-semibold text-ink">
                      {formatReadableDate(day.date)}
                    </span>
                  </div>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-muted">
                    <MapPin className="h-3.5 w-3.5 text-teal" />
                    Zone focus: {day.themeZone}
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs text-ink-soft tabular-nums">
                  <span>
                    {day.stops.length} {day.stops.length === 1 ? 'stop' : 'stops'}
                  </span>
                  <span>Est. {formatDurationMinutes(dayVisitMinutes)} sightseeing</span>
                </div>
              </div>

              <div className="p-4 sm:p-5">
                {day.stops.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-surface/50 px-4 py-7 text-center">
                    <p className="text-sm font-medium text-ink">Open day for leisure or local exploration</p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Add a saved attraction below or move one over from another day.
                    </p>
                  </div>
                ) : (
                  <ol className="space-y-3">
                    {day.stops.map((stop, stopIdx) => {
                      const attraction = attractionLookup.get(stop.attractionId);
                      if (!attraction) return null;
                      const visited = visitTracking
                        ? visitTracking.isStopVisited(stop.id, stop.attractionId)
                        : false;
                      const visitedAt = visitTracking?.getStopVisitedAt?.(stop.id);
                      const isUpdatingStop = Boolean(visitTracking?.togglingStopIds?.[stop.id]);

                      return (
                        <li key={stop.id} className="space-y-2">
                          {stop.travelTimeFromPrevMinutes ? (
                            <div className="ml-4 flex items-center gap-2 border-l-2 border-dashed border-sand-dark py-0.5 pl-4 text-[11px] text-ink-soft">
                              Est. {stop.travelTimeFromPrevMinutes} min travel from previous stop
                            </div>
                          ) : null}

                          <div
                            className={`flex flex-col gap-3 rounded-2xl border p-4 transition sm:flex-row sm:items-start sm:justify-between ${
                              visited
                                ? 'border-emerald-200/90 bg-emerald-50/35'
                                : 'border-border/80 bg-surface/50'
                            }`}
                          >
                            <div className="flex min-w-0 gap-3.5">
                              <div className="w-16 shrink-0 pt-0.5">
                                <span className="text-xs font-semibold text-teal tabular-nums">
                                  {formatClock12h(stop.startTimeEstimate)}
                                </span>
                                <p className="mt-0.5 text-[11px] text-ink-soft">est.</p>
                              </div>
                              <DestinationImage
                                src={attraction.image}
                                alt={attraction.name}
                                destinationId={destinationId}
                                category={attraction.category}
                                className="hidden h-16 w-20 shrink-0 rounded-xl border border-border/70 sm:block"
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  {visitTracking &&
                                    (visited ? (
                                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                    ) : (
                                      <Circle className="h-4 w-4 shrink-0 text-ink-soft" />
                                    ))}
                                  <h3
                                    className={`text-sm font-semibold sm:text-[0.95rem] ${
                                      visited ? 'text-ink-muted line-through' : 'text-ink'
                                    }`}
                                  >
                                    {attraction.name}
                                  </h3>
                                  <CategoryBadge category={attraction.category} />
                                </div>
                                <p className="text-xs leading-relaxed text-ink-muted">
                                  {attraction.description}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-ink-soft">
                                  <span className="inline-flex items-center gap-1 tabular-nums">
                                    <Clock className="h-3 w-3" />
                                    {formatDurationMinutes(stop.durationMinutes)}
                                  </span>
                                  <span>{attraction.area}</span>
                                  {attraction.entryFee && <span>{attraction.entryFee}</span>}
                                  {visited && visitedAt && (
                                    <span className="font-medium text-emerald-700">
                                      Visited{' '}
                                      {new Date(visitedAt).toLocaleString(undefined, {
                                        day: 'numeric',
                                        month: 'short',
                                        hour: 'numeric',
                                        minute: '2-digit',
                                      })}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Visit Toggle (Ongoing) + Reorder / Move / Remove Controls */}
                            <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                              {visitTracking && (
                                <button
                                  type="button"
                                  disabled={isUpdatingStop}
                                  onClick={() =>
                                    visitTracking.onToggleStopVisited(
                                      stop.id,
                                      stop.attractionId,
                                      visited,
                                    )
                                  }
                                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                    visited
                                      ? 'border border-emerald-200 bg-white text-emerald-800 hover:bg-surface-warm hover:text-ink'
                                      : 'bg-teal-soft text-teal hover:bg-teal hover:text-white'
                                  }`}
                                >
                                  {isUpdatingStop
                                    ? 'Updating...'
                                    : visited
                                      ? 'Mark Not Visited'
                                      : 'Mark as Visited'}
                                </button>
                              )}

                              <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-nowrap">
                                <button
                                  type="button"
                                  disabled={stopIdx === 0}
                                  aria-label={`Move ${attraction.name} earlier`}
                                  onClick={() => handleMoveWithinDay(dayIdx, stopIdx, -1)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink-muted hover:text-ink disabled:opacity-35"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={stopIdx === day.stops.length - 1}
                                  aria-label={`Move ${attraction.name} later`}
                                  onClick={() => handleMoveWithinDay(dayIdx, stopIdx, 1)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink-muted hover:text-ink disabled:opacity-35"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                {days.length > 1 && (
                                  <select
                                    aria-label={`Move ${attraction.name} to another day`}
                                    value={day.dayNumber}
                                    onChange={(e) =>
                                      handleMoveToDay(dayIdx, stop.id, Number(e.target.value))
                                    }
                                    className="h-8 rounded-full border border-border bg-white px-2.5 text-xs font-medium text-ink focus:border-teal focus:outline-none"
                                  >
                                    {days.map((d) => (
                                      <option key={d.dayNumber} value={d.dayNumber}>
                                        Day {d.dayNumber}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <button
                                  type="button"
                                  aria-label={`Remove ${attraction.name} from Day ${day.dayNumber}`}
                                  onClick={() => handleRemoveStop(dayIdx, stop.id)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink-soft hover:border-terracotta/40 hover:bg-terracotta-soft hover:text-terracotta"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}

                {/* Meal Break Strip & Add Place Control */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3.5">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                    <span className="inline-flex items-center gap-1.5">
                      <Utensils className="h-3.5 w-3.5 text-terracotta" />
                      Lunch break: {day.mealBreaks.lunchEstimate}
                    </span>
                    {day.mealBreaks.dinnerEstimate && (
                      <span>Dinner: {day.mealBreaks.dinnerEstimate}</span>
                    )}
                  </div>

                  {unscheduled.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setAddMenuDay(addMenuDay === day.dayNumber ? null : day.dayNumber)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-teal/30 bg-teal-soft px-3 py-1.5 text-xs font-semibold text-teal hover:bg-teal hover:text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add from saved
                      </button>

                      {addMenuDay === day.dayNumber && (
                        <div className="absolute right-0 bottom-10 z-20 w-64 rounded-2xl border border-border bg-white p-2 shadow-floating">
                          <p className="px-2.5 py-1.5 text-[11px] font-semibold text-ink-soft">
                            Add to Day {day.dayNumber}
                          </p>
                          <div className="max-h-52 space-y-1 overflow-y-auto">
                            {unscheduled.map((place) => (
                              <button
                                key={place.id}
                                type="button"
                                onClick={() => handleAddStop(dayIdx, place)}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-ink hover:bg-surface-warm"
                              >
                                <span className="truncate font-medium">{place.name}</span>
                                <Plus className="ml-2 h-3.5 w-3.5 shrink-0 text-teal" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function ItineraryPage() {
  const { destinationId } = useParams<{ destinationId: string }>();
  const navigate = useNavigate();
  const {
    setActiveDestination,
    getOrCreateSession,
    generateItineraryForDestination,
    updateActiveItineraryDays,
    updateTripDraft,
    saveItineraryFromDraft,
    showToast,
  } = useApp();

  const destination = destinationId ? getDestinationById(destinationId) : undefined;
  const session = destination ? getOrCreateSession(destination.id) : null;

  const [saveName, setSaveName] = useState('');
  const [showSaveBox, setShowSaveBox] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (destination) {
      setActiveDestination(destination.id);
      setSaveName((prev) => prev || `${destination.name} Trip`);
    }
  }, [destination, setActiveDestination]);

  useEffect(() => {
    if (
      destination &&
      session &&
      session.savedAttractionIds.length > 0 &&
      (!session.activeItineraryDays || session.activeItineraryDays.length === 0)
    ) {
      generateItineraryForDestination(destination.id);
    }
  }, [destination, session, generateItineraryForDestination]);

  if (!destination || !session) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Destination not found</h1>
        <Link to="/" className="mt-4 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white">
          Go home
        </Link>
      </div>
    );
  }

  const days = session.activeItineraryDays ?? [];
  const { draft } = session;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    const saved = await saveItineraryFromDraft(destination.id, saveName);
    setIsSaving(false);
    if (saved) {
      setShowSaveBox(false);
      navigate(`/saved-trips/${saved.id}`);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/destination/${destination.id}/plan`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Edit trip setup
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await generateItineraryForDestination(destination.id);
              showToast('Itinerary regenerated (saved places kept)');
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:bg-surface-warm"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </button>
          <button
            type="button"
            onClick={() => setShowSaveBox(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-teal px-5 py-2 text-xs font-semibold text-white transition hover:bg-teal-hover sm:text-sm"
          >
            <Bookmark className="h-4 w-4" />
            Save itinerary
          </button>
        </div>
      </div>

      {/* Header Summary Card */}
      <div className="mt-4 rounded-[28px] border border-border/80 bg-white p-5 shadow-card sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-teal">
              {destination.regionType === 'Union Territory'
                ? `${destination.stateName} (Union Territory)`
                : destination.stateName}
            </p>
            <h1 className="mt-1 font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
              {destination.name} Itinerary
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted sm:text-sm">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-teal" />
                {formatDateRange(draft.arrivalDate, draft.departureDate)} ({draft.durationDays}{' '}
                {draft.durationDays === 1 ? 'day' : 'days'})
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Users className="h-4 w-4 text-sky" />
                {draft.travellers} {draft.travellers === 1 ? 'traveller' : 'travellers'}
              </span>
              <span className="rounded-full bg-surface-warm px-2.5 py-0.5 text-xs font-medium text-ink">
                {draft.pace} pace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="itin-arrival" className="text-xs text-ink-soft">
              Start date
            </label>
            <input
              id="itin-arrival"
              type="date"
              value={draft.arrivalDate}
              onChange={(e) => {
                if (e.target.value) {
                  updateTripDraft(destination.id, { arrivalDate: e.target.value });
                }
              }}
              className="h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-ink focus:border-teal focus:outline-none"
            />
          </div>
        </div>

        {/* Save Modal Inline Drawer */}
        {showSaveBox && (
          <form
            onSubmit={handleSave}
            className="mt-5 flex flex-col gap-3 rounded-2xl border border-teal/25 bg-teal-soft/60 p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label htmlFor="save-trip-name" className="block text-xs font-semibold text-ink">
                Name this itinerary
              </label>
              <input
                id="save-trip-name"
                type="text"
                required
                maxLength={70}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder={`e.g. ${destination.name} Family Trip`}
                className="mt-1.5 h-11 w-full rounded-xl border border-teal/30 bg-white px-3.5 text-sm text-ink focus:border-teal focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-teal px-5 text-sm font-semibold text-white hover:bg-teal-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                {isSaving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setShowSaveBox(false)}
                className="h-11 rounded-full border border-border bg-white px-4 text-sm font-medium text-ink-muted hover:bg-surface-warm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="mt-4 flex items-start gap-2 rounded-2xl bg-sky-soft/65 px-3.5 py-2.5 text-xs leading-relaxed text-ink-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky" />
          <span>
            Schedules, travel intervals, and meal breaks are illustrative prototype estimates based on curated sample data. Verify opening hours and routes locally before your trip.
          </span>
        </div>
      </div>

      {/* Main Editor */}
      <div className="mt-6">
        {session.savedAttractionIds.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-sand-dark bg-white px-6 py-14 text-center">
            <h2 className="text-lg font-semibold text-ink">No saved places to schedule yet</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Swipe through {destination.name} attractions first, then return to build your schedule.
            </p>
            <Link
              to={`/destination/${destination.id}/swipe`}
              className="mt-5 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
            >
              Swipe {destination.name}
            </Link>
          </div>
        ) : (
          <ItineraryEditorPanel
            destinationId={destination.id}
            days={days}
            shortlistedIds={session.savedAttractionIds}
            pace={draft.pace}
            onDaysChange={(nextDays) => updateActiveItineraryDays(destination.id, nextDays)}
          />
        )}
      </div>
    </div>
  );
}
