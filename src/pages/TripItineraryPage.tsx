import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Car,
  Check,
  Info,
  MapPin,
  RefreshCw,
  Users,
} from 'lucide-react';
import { getDestinationById } from '../data/destinations';
import { ItineraryEditorPanel } from './ItineraryPage';
import { useApp } from '../context/AppContext';
import { formatDateRange } from '../utils/dates';

export function TripItineraryPage() {
  const navigate = useNavigate();
  const {
    activeTrip,
    generateActiveTripItinerary,
    updateActiveTripDays,
    updateActiveTrip,
    saveActiveTripItinerary,
    showToast,
  } = useApp();

  const destination = activeTrip.destinationId
    ? getDestinationById(activeTrip.destinationId)
    : undefined;

  const [saveName, setSaveName] = useState('');
  const [showSaveBox, setShowSaveBox] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (destination) {
      setSaveName((prev) => prev || `${destination.name} Trip`);
    }
  }, [destination]);

  useEffect(() => {
    if (
      destination &&
      activeTrip.savedAttractionIds.length > 0 &&
      activeTrip.days.length === 0
    ) {
      generateActiveTripItinerary();
    }
  }, [destination, activeTrip.savedAttractionIds.length, activeTrip.days.length, generateActiveTripItinerary]);

  if (!destination) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">No active trip selected</h1>
        <Link
          to="/plan-trip"
          className="mt-4 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
        >
          Plan Your Trip
        </Link>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    const saved = await saveActiveTripItinerary(saveName);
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
          to="/plan-trip/explore"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore {destination.name}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              await generateActiveTripItinerary();
              showToast('Itinerary regenerated (selected places kept)');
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
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal">
              <MapPin className="h-3.5 w-3.5" />
              {activeTrip.startingLocation
                ? `${activeTrip.startingLocation} → ${destination.name}`
                : destination.name}
              {' • '}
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
                {formatDateRange(activeTrip.arrivalDate, activeTrip.departureDate)} (
                {activeTrip.durationDays} {activeTrip.durationDays === 1 ? 'day' : 'days'})
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Users className="h-4 w-4 text-sky" />
                {activeTrip.travellers} {activeTrip.travellers === 1 ? 'traveller' : 'travellers'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Car className="h-4 w-4 text-sage" />
                {activeTrip.transportMode}
              </span>
              <span className="rounded-full bg-surface-warm px-2.5 py-0.5 text-xs font-medium text-ink">
                {activeTrip.pace} pace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="trip-itin-arrival" className="text-xs text-ink-soft">
              Start date
            </label>
            <input
              id="trip-itin-arrival"
              type="date"
              value={activeTrip.arrivalDate}
              onChange={(e) => {
                if (e.target.value) {
                  updateActiveTrip({ arrivalDate: e.target.value });
                }
              }}
              className="h-9 rounded-xl border border-border bg-surface px-2.5 text-xs text-ink focus:border-teal focus:outline-none"
            />
          </div>
        </div>

        {showSaveBox && (
          <form
            onSubmit={handleSave}
            className="mt-5 flex flex-col gap-3 rounded-2xl border border-teal/25 bg-teal-soft/60 p-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label htmlFor="save-active-trip-name" className="block text-xs font-semibold text-ink">
                Name this itinerary
              </label>
              <input
                id="save-active-trip-name"
                type="text"
                required
                maxLength={70}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                placeholder={`e.g. ${destination.name} Trip`}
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
            Generated using only the {destination.name} places you swiped right on. Schedules and travel intervals are illustrative estimates.
          </span>
        </div>
      </div>

      {/* Main Editor */}
      <div className="mt-6">
        {activeTrip.savedAttractionIds.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-sand-dark bg-white px-6 py-14 text-center">
            <h2 className="text-lg font-semibold text-ink">No selected places yet</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Swipe right on {destination.name} attractions first, then build your itinerary.
            </p>
            <Link
              to="/plan-trip/explore"
              className="mt-5 inline-flex rounded-full bg-teal px-5 py-2.5 text-sm font-semibold text-white"
            >
              Explore {destination.name}
            </Link>
          </div>
        ) : (
          <ItineraryEditorPanel
            destinationId={destination.id}
            days={activeTrip.days}
            shortlistedIds={activeTrip.savedAttractionIds}
            pace={activeTrip.pace}
            onDaysChange={(nextDays) => updateActiveTripDays(nextDays)}
          />
        )}
      </div>
    </div>
  );
}
