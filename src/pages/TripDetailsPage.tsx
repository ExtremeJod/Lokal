import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Edit3,
  Hotel,
  MapPin,
  Play,
  Star,
  Trash2,
  Users,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { ItineraryEditorPanel } from './ItineraryPage';
import { formatDateRange, formatReadableDate, generateDateSequence } from '../utils/dates';
import { getAttractionById, getAttractionsByIds } from '../data/attractions';
import { formatClock12h, recalculateDaySchedule } from '../services/itineraryEngine';
import { normalizeTripStatus, TripStatusBadge } from '../components/TripStatusBadge';
import type { ItineraryDay } from '../types/travel';

export function TripDetailsPage() {
  const { itineraryId } = useParams<{ itineraryId: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const {
    ready,
    isOnline,
    itineraries,
    cloudSyncLoading,
    updateSavedItinerary,
    deleteSavedItinerary,
    loadItineraryIntoDraft,
    markTripStarted,
    markTripCompleted,
    markTripCancelled,
    toggleLocationVisited,
  } = useApp();

  const trip = itineraries.find((i) => i.id === itineraryId);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(trip?.name ?? '');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingStopIds, setTogglingStopIds] = useState<Record<string, boolean>>({});
  const progressSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDraftName(trip?.name ?? '');
    setEditingName(false);
    setConfirmStart(false);
    setConfirmComplete(false);
    setConfirmCancel(false);
    setActionError(null);
  }, [trip?.id, trip?.name]);

  // Inline lifecycle confirmation dialogs
  const [confirmStart, setConfirmStart] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reviewRating, setReviewRating] = useState<1 | 2 | 3 | 4 | 5 | 0>(0);
  const [reviewSummary, setReviewSummary] = useState('');
  const [cancelReason, setCancelReason] = useState('');

  const allStops = useMemo(
    () => (trip ? trip.days.flatMap((d) => d.stops) : []),
    [trip],
  );

  if (!trip && (authLoading || !ready || (isAuthenticated && cloudSyncLoading))) {
    return (
      <div className="mx-auto flex min-h-[55dvh] max-w-xl items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-white px-6 py-4 shadow-card">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal/30 border-t-teal" />
          <span className="text-sm text-ink-muted">Loading itinerary...</span>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Itinerary not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          This trip may have been deleted or belongs to a different account.
        </p>
        <Link
          to="/saved-trips"
          className="mt-5 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Saved Trips
        </Link>
      </div>
    );
  }

  const status = normalizeTripStatus(trip.status);
  const isTerminal = status === 'completed' || status === 'cancelled';
  const canDelete = !isAuthenticated || status === 'upcoming';

  const isStopVisited = (stopId: string, attractionId: string) => {
    const progress = trip.locationProgress?.[stopId];
    if (progress) return progress.status === 'visited';
    return Boolean(trip.visitedAttractionIds?.includes(attractionId));
  };

  const getStopVisitedAt = (stopId: string): number | undefined =>
    trip.locationProgress?.[stopId]?.visitedAt;

  const visitedStopsCount = allStops.filter((s) => isStopVisited(s.id, s.attractionId)).length;
  const remainingStopsCount = Math.max(0, allStops.length - visitedStopsCount);
  const progressPercent =
    allStops.length > 0 ? Math.round((visitedStopsCount / allStops.length) * 100) : 0;
  const nextPendingStop = allStops.find((s) => !isStopVisited(s.id, s.attractionId));
  const nextPendingAttraction = nextPendingStop
    ? getAttractionById(nextPendingStop.attractionId)
    : undefined;

  const handleContinueTrip = () => {
    progressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleStop = async (stopId: string, attractionId: string, currentlyVisited: boolean) => {
    if (status !== 'ongoing' || togglingStopIds[stopId]) return;
    setTogglingStopIds((prev) => ({ ...prev, [stopId]: true }));
    try {
      await toggleLocationVisited(
        trip.id,
        stopId,
        attractionId,
        currentlyVisited ? 'pending' : 'visited',
      );
    } finally {
      setTogglingStopIds((prev) => {
        const next = { ...prev };
        delete next[stopId];
        return next;
      });
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim() || isTerminal) return;
    await updateSavedItinerary({ ...trip, name: draftName });
    setEditingName(false);
  };

  const handleArrivalChange = async (nextArrival: string) => {
    if (!nextArrival || isTerminal) return;
    const dates = generateDateSequence(nextArrival, trip.durationDays);
    const lookup = new Map(
      getAttractionsByIds(trip.shortlistedAttractionIds).map((a) => [a.id, a]),
    );
    const nextDays: ItineraryDay[] = trip.days.map((day, idx) =>
      recalculateDaySchedule({ ...day, date: dates[idx] ?? day.date }, lookup, trip.pace),
    );
    await updateSavedItinerary({
      ...trip,
      arrivalDate: dates[0],
      departureDate: dates[dates.length - 1],
      days: nextDays,
    });
  };

  const handleStartTrip = async () => {
    if (busyAction) return;
    setBusyAction('start');
    setActionError(null);
    const res = await markTripStarted(trip.id);
    setBusyAction(null);
    if (res.ok) {
      setConfirmStart(false);
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const handleCompleteTrip = async () => {
    if (busyAction) return;
    setBusyAction('complete');
    setActionError(null);
    const review =
      reviewRating > 0 || reviewSummary.trim()
        ? {
            ...(reviewRating > 0 ? { rating: reviewRating as 1 | 2 | 3 | 4 | 5 } : {}),
            ...(reviewSummary.trim() ? { summary: reviewSummary.trim() } : {}),
            submittedAt: new Date().toISOString(),
          }
        : undefined;
    const res = await markTripCompleted(trip.id, review);
    setBusyAction(null);
    if (res.ok) {
      setConfirmComplete(false);
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  const handleCancelTrip = async () => {
    if (busyAction) return;
    setBusyAction('cancel');
    setActionError(null);
    const res = await markTripCancelled(trip.id, cancelReason.trim() || undefined);
    setBusyAction(null);
    if (res.ok) {
      setConfirmCancel(false);
    } else if (res.error) {
      setActionError(res.error);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/saved-trips"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Saved Trips
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {!isTerminal && (
            <button
              type="button"
              onClick={async () => {
                await loadItineraryIntoDraft(trip);
                navigate(`/destination/${trip.destinationId}/itinerary`);
              }}
              className="rounded-full border border-border bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-warm"
            >
              Open in planner
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={async () => {
                await deleteSavedItinerary(trip.id);
                navigate('/saved-trips');
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/30 bg-white px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta-soft"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Offline Notice for Authenticated Cloud Trips */}
      {isAuthenticated && !isOnline && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          You are currently offline. Reconnect to save itinerary edits or lifecycle updates.
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Trip Control Centre Header */}
      <div className="mt-4 rounded-[28px] border border-border/80 bg-white p-5 shadow-card sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal">
            <MapPin className="h-3.5 w-3.5" />
            {trip.startingLocation ? `From ${trip.startingLocation} • ` : ''}
            {trip.regionType === 'Union Territory'
              ? `${trip.stateName} (Union Territory)`
              : trip.stateName}{' '}
            → {trip.destinationName}
          </p>
          <TripStatusBadge status={trip.status} />
        </div>

        {editingName && !isTerminal ? (
          <form onSubmit={handleRenameSubmit} className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draftName}
              maxLength={70}
              onChange={(e) => setDraftName(e.target.value)}
              aria-label="Itinerary name"
              className="h-11 min-w-[220px] flex-1 rounded-xl border border-teal px-3 text-lg font-medium text-ink focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-teal px-4 text-sm font-semibold text-white"
            >
              <Check className="h-4 w-4" />
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftName(trip.name);
                setEditingName(false);
              }}
              className="h-11 rounded-full border border-border px-4 text-sm text-ink-muted"
            >
              Cancel
            </button>
          </form>
        ) : (
          <div className="mt-1.5 flex items-center gap-2.5">
            <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">
              {trip.name}
            </h1>
            {!isTerminal && (
              <button
                type="button"
                aria-label="Rename itinerary"
                onClick={() => {
                  setDraftName(trip.name);
                  setEditingName(true);
                }}
                className="rounded-full p-2 text-ink-soft hover:bg-surface-warm hover:text-ink"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted sm:text-sm">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-teal" />
            {formatDateRange(trip.arrivalDate, trip.departureDate)} ({trip.durationDays}{' '}
            {trip.durationDays === 1 ? 'day' : 'days'})
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Users className="h-4 w-4 text-sky" />
            {trip.travellers} {trip.travellers === 1 ? 'traveller' : 'travellers'}
          </span>
          <span className="rounded-full bg-surface-warm px-2.5 py-0.5 text-xs font-medium text-ink">
            {trip.pace} pace
          </span>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-ink-muted">
            {trip.transportMode}
          </span>
          {trip.accommodation && (
            <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
              <Hotel className="h-3.5 w-3.5 text-sand-dark" />
              {trip.accommodation}
            </span>
          )}
        </div>

        {/* Progress Bar */}
        {allStops.length > 0 && (
          <div className="mt-4 rounded-2xl bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-ink tabular-nums">
                {allStops.length} total • {visitedStopsCount} visited • {remainingStopsCount}{' '}
                remaining
              </span>
              <span className="font-semibold text-teal tabular-nums">{progressPercent}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border/60">
              <div
                className="h-full rounded-full bg-teal transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {status === 'ongoing' && allStops.length > 0 && remainingStopsCount === 0 && (
              <p className="mt-2 text-[11px] font-medium text-teal">
                All planned locations visited — click Complete Trip when you are ready to finalize
                your journey.
              </p>
            )}
          </div>
        )}

        {/* Lifecycle Action Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {status === 'upcoming' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmStart(true);
                    setConfirmCancel(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal px-4 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start Trip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmCancel(true);
                    setConfirmStart(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/35 bg-white px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta-soft"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Trip
                </button>
              </>
            )}

            {status === 'ongoing' && (
              <>
                <button
                  type="button"
                  onClick={handleContinueTrip}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal/35 bg-teal-soft px-4 py-2 text-xs font-semibold text-teal hover:bg-teal hover:text-white"
                >
                  <Compass className="h-3.5 w-3.5" />
                  {nextPendingAttraction
                    ? `Continue Trip • Next: ${nextPendingAttraction.name}`
                    : 'Continue Trip'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmComplete(true);
                    setConfirmCancel(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-teal px-4 py-2 text-xs font-semibold text-white hover:bg-teal-hover"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Complete Trip
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmCancel(true);
                    setConfirmComplete(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-terracotta/35 bg-white px-4 py-2 text-xs font-semibold text-terracotta hover:bg-terracotta-soft"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel Trip
                </button>
              </>
            )}

            {isTerminal && (
              <span className="text-xs font-medium text-ink-soft">
                This trip is permanently {status} and preserved in read-only mode.
              </span>
            )}
          </div>

          {!isTerminal && (
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="detail-start-date" className="text-ink-soft">
                Shift start date
              </label>
              <input
                id="detail-start-date"
                type="date"
                value={trip.arrivalDate}
                onChange={(e) => handleArrivalChange(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-ink focus:border-teal focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Confirm Start Panel */}
        {confirmStart && status === 'upcoming' && (
          <div className="mt-4 rounded-2xl border border-teal/30 bg-teal-soft/40 p-4">
            <p className="text-sm font-semibold text-ink">Start this trip now?</p>
            <p className="mt-1 text-xs text-ink-muted">
              This marks the trip as Ongoing and records your actual start timestamp.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleStartTrip}
                className="rounded-full bg-teal px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-hover disabled:opacity-60"
              >
                {busyAction === 'start' ? 'Starting...' : 'Confirm Start'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmStart(false)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs text-ink-muted"
              >
                Not yet
              </button>
            </div>
          </div>
        )}

        {/* Confirm Complete Panel */}
        {confirmComplete && status === 'ongoing' && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-sm font-semibold text-ink">Complete this trip?</p>
            <p className="mt-1 text-xs text-ink-muted">
              Completion is permanent ({visitedStopsCount}/{allStops.length} stops marked visited).
              Add an optional review below.
            </p>
            <div className="mt-3 flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} stars`}
                  onClick={() => setReviewRating(star as 1 | 2 | 3 | 4 | 5)}
                  className="p-1"
                >
                  <Star
                    className={`h-5 w-5 ${
                      star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-ink-soft'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={400}
              value={reviewSummary}
              onChange={(e) => setReviewSummary(e.target.value)}
              placeholder="Optional trip highlights or notes..."
              className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2 text-xs text-ink focus:border-teal focus:outline-none"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCompleteTrip}
                className="rounded-full bg-teal px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-hover disabled:opacity-60"
              >
                {busyAction === 'complete' ? 'Completing...' : 'Confirm Complete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmComplete(false)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs text-ink-muted"
              >
                Keep ongoing
              </button>
            </div>
          </div>
        )}

        {/* Confirm Cancel Panel */}
        {confirmCancel && !isTerminal && (
          <div className="mt-4 rounded-2xl border border-terracotta/30 bg-terracotta-soft/50 p-4">
            <p className="text-sm font-semibold text-ink">Cancel this trip?</p>
            <p className="mt-1 text-xs text-ink-muted">
              Cancellation is permanent and distinct from completion. Your itinerary and visited
              progress will be preserved in read-only mode.
            </p>
            <input
              type="text"
              maxLength={500}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Optional reason for cancellation"
              className="mt-2.5 h-10 w-full rounded-xl border border-border bg-white px-3 text-xs text-ink focus:border-terracotta focus:outline-none"
            />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCancelTrip}
                className="rounded-full bg-terracotta px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busyAction === 'cancel' ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs text-ink-muted"
              >
                Go back
              </button>
            </div>
          </div>
        )}

        {/* Permanent Completed / Cancelled Summary Banner */}
        {status === 'completed' && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-ink">
            <p className="font-semibold text-emerald-900">Completed Trip Summary</p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
              {trip.startedAt && (
                <span>Started: {new Date(trip.startedAt).toLocaleDateString()}</span>
              )}
              {trip.completedAt && (
                <span>Completed: {new Date(trip.completedAt).toLocaleDateString()}</span>
              )}
              <span>
                Visited: {visitedStopsCount}/{allStops.length} ({progressPercent}%)
              </span>
            </div>
            {trip.tripReview?.summary && (
              <p className="mt-2 text-ink">
                {trip.tripReview.rating ? `${'★'.repeat(trip.tripReview.rating)} ` : ''}
                {trip.tripReview.summary}
              </p>
            )}
          </div>
        )}

        {status === 'cancelled' && (
          <div className="mt-4 rounded-2xl border border-terracotta/30 bg-terracotta-soft/45 p-4 text-xs text-ink">
            <p className="font-semibold text-terracotta">Cancelled Trip Summary</p>
            <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
              <span>Original dates: {formatDateRange(trip.arrivalDate, trip.departureDate)}</span>
              {trip.cancelledAt && (
                <span>Cancelled: {new Date(trip.cancelledAt).toLocaleDateString()}</span>
              )}
              {trip.cancelledFromStatus && (
                <span>Previous status: {trip.cancelledFromStatus}</span>
              )}
              <span>
                Visited: {visitedStopsCount} • Remaining: {remainingStopsCount}
              </span>
            </div>
            {trip.cancellationReason && (
              <p className="mt-2 text-ink">Reason: {trip.cancellationReason}</p>
            )}
          </div>
        )}
      </div>

      {/* Individual Stop Progress Tracker (Ongoing) or Read-Only View (Completed / Cancelled) */}
      {(status === 'ongoing' || isTerminal) && trip.days.length > 0 && (
        <section ref={progressSectionRef} id="location-progress-section" className="mt-6 space-y-4">
          <h2 className="text-base font-semibold text-ink">
            {status === 'ongoing' ? 'Track Location Progress' : 'Preserved Itinerary Stops'}
          </h2>
          {trip.days.map((day) => (
            <div
              key={day.dayNumber}
              className="rounded-3xl border border-border/80 bg-white p-5 shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  Day {day.dayNumber} — {formatReadableDate(day.date)}
                </h3>
                {day.themeZone && <span className="text-xs text-ink-muted">{day.themeZone}</span>}
              </div>

              {day.stops.length === 0 ? (
                <p className="mt-3 text-xs text-ink-soft">No stops scheduled on this day.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border/60">
                  {day.stops.map((stop) => {
                    const attr = getAttractionById(stop.attractionId);
                    const visited = isStopVisited(stop.id, stop.attractionId);
                    const visitedAt = getStopVisitedAt(stop.id);
                    const isUpdatingStop = Boolean(togglingStopIds[stop.id]);
                    return (
                      <li
                        key={stop.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex items-center gap-3">
                          {visited ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="h-5 w-5 shrink-0 text-ink-soft" />
                          )}
                          <div>
                            <p
                              className={`text-sm font-medium ${
                                visited ? 'text-ink-muted line-through' : 'text-ink'
                              }`}
                            >
                              {attr?.name ?? stop.attractionId}
                            </p>
                            <p className="text-xs text-ink-soft">
                              {formatClock12h(stop.startTimeEstimate)} • {stop.durationMinutes} min
                              {attr?.area ? ` • ${attr.area}` : ''}
                              {visited && visitedAt
                                ? ` • Visited ${new Date(visitedAt).toLocaleString(undefined, {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  })}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        {status === 'ongoing' ? (
                          <button
                            type="button"
                            disabled={isUpdatingStop}
                            onClick={() => void handleToggleStop(stop.id, stop.attractionId, visited)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                              visited
                                ? 'border border-border bg-surface text-ink-muted hover:text-ink'
                                : 'bg-teal-soft text-teal hover:bg-teal hover:text-white'
                            }`}
                          >
                            {isUpdatingStop
                              ? 'Updating...'
                              : visited
                                ? 'Mark Not Visited'
                                : 'Mark as Visited'}
                          </button>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              visited
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-surface-warm text-ink-soft'
                            }`}
                          >
                            {visited ? 'Visited' : 'Not visited'}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Interactive Day Editor (Upcoming trips only, or non-terminal) */}
      {!isTerminal && (
        <div className="mt-6">
          <ItineraryEditorPanel
            destinationId={trip.destinationId}
            days={trip.days}
            shortlistedIds={trip.shortlistedAttractionIds}
            pace={trip.pace}
            onDaysChange={(nextDays) => updateSavedItinerary({ ...trip, days: nextDays })}
          />
        </div>
      )}
    </div>
  );
}
