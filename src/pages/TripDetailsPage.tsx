import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Edit3,
  Hotel,
  MapPin,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ItineraryEditorPanel } from './ItineraryPage';
import { formatDateRange, generateDateSequence } from '../utils/dates';
import { getAttractionsByIds } from '../data/attractions';
import { recalculateDaySchedule } from '../services/itineraryEngine';
import type { ItineraryDay } from '../types/travel';

export function TripDetailsPage() {
  const { itineraryId } = useParams<{ itineraryId: string }>();
  const navigate = useNavigate();
  const { itineraries, updateSavedItinerary, deleteSavedItinerary, loadItineraryIntoDraft } =
    useApp();

  const trip = itineraries.find((i) => i.id === itineraryId);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(trip?.name ?? '');

  if (!trip) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-semibold text-ink">Itinerary not found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          This saved trip may have been deleted from your device.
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

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftName.trim()) return;
    await updateSavedItinerary({ ...trip, name: draftName });
    setEditingName(false);
  };

  const handleArrivalChange = async (nextArrival: string) => {
    if (!nextArrival) return;
    const dates = generateDateSequence(nextArrival, trip.durationDays);
    const lookup = new Map(
      getAttractionsByIds(trip.shortlistedAttractionIds).map((a) => [a.id, a]),
    );
    const nextDays: ItineraryDay[] = trip.days.map((day, idx) =>
      recalculateDaySchedule(
        { ...day, date: dates[idx] ?? day.date },
        lookup,
        trip.pace,
      ),
    );
    await updateSavedItinerary({
      ...trip,
      arrivalDate: dates[0],
      departureDate: dates[dates.length - 1],
      days: nextDays,
    });
  };

  const scheduledCount = trip.days.reduce((sum, d) => sum + d.stops.length, 0);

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
        </div>
      </div>

      {/* Trip Summary Header */}
      <div className="mt-4 rounded-[28px] border border-border/80 bg-white p-5 shadow-card sm:p-7">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-teal">
          <MapPin className="h-3.5 w-3.5" />
          {trip.startingLocation ? `From ${trip.startingLocation} • ` : ''}
          {trip.regionType === 'Union Territory'
            ? `${trip.stateName} (Union Territory)`
            : trip.stateName}{' '}
          → {trip.destinationName}
        </p>

        {editingName ? (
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

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4 text-xs">
          <span className="text-ink-soft tabular-nums">
            {scheduledCount} scheduled stops • {trip.shortlistedAttractionIds.length} saved places in this trip
          </span>
          <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Interactive Day Editor */}
      <div className="mt-6">
        <ItineraryEditorPanel
          destinationId={trip.destinationId}
          days={trip.days}
          shortlistedIds={trip.shortlistedAttractionIds}
          pace={trip.pace}
          onDaysChange={(nextDays) => updateSavedItinerary({ ...trip, days: nextDays })}
        />
      </div>
    </div>
  );
}
