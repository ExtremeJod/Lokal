import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  Compass,
  MapPin,
  Minus,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { DESTINATIONS, getDestinationById } from '../data/destinations';
import type { TransportMode, TravelPace } from '../types/travel';
import { useApp } from '../context/AppContext';
import { DestinationImage } from '../components/DestinationImage';
import { formatDateRange } from '../utils/dates';

const TRANSPORT_OPTIONS: TransportMode[] = [
  'Car',
  'Bike',
  'Public Transport',
  'Walking',
  'Other',
];

const PACE_OPTIONS: Array<{
  value: TravelPace;
  label: string;
  desc: string;
}> = [
  {
    value: 'Relaxed',
    label: 'Relaxed',
    desc: 'Fewer attractions and more free time.',
  },
  {
    value: 'Balanced',
    label: 'Balanced',
    desc: 'A reasonable number of attractions per day.',
  },
  {
    value: 'Packed',
    label: 'Packed',
    desc: 'More attractions and a fuller schedule.',
  },
];

export function PlanTripPage() {
  const navigate = useNavigate();
  const { activeTrip, updateActiveTrip } = useApp();

  const selectedDestination = activeTrip.destinationId
    ? getDestinationById(activeTrip.destinationId)
    : undefined;

  const [destQuery, setDestQuery] = useState(selectedDestination?.name ?? '');
  const [destMenuOpen, setDestMenuOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const matchingDestinations = useMemo(() => {
    const q = destQuery.trim().toLowerCase();
    if (!q) return DESTINATIONS;
    return DESTINATIONS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.stateName.toLowerCase().includes(q),
    );
  }, [destQuery]);

  const handleSelectDestination = async (destinationId: string, name: string) => {
    setDestQuery(name);
    setDestMenuOpen(false);
    setFormError(null);
    await updateActiveTrip({ destinationId });
  };

  const handleClearDestination = async () => {
    setDestQuery('');
    setDestMenuOpen(true);
    await updateActiveTrip({ destinationId: '' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip.startingLocation.trim()) {
      setFormError('Please enter where you are travelling from.');
      return;
    }
    if (!activeTrip.destinationId || !getDestinationById(activeTrip.destinationId)) {
      setFormError('Please select a destination from the list.');
      return;
    }
    if (!activeTrip.arrivalDate || !activeTrip.departureDate) {
      setFormError('Please choose both arrival and departure dates.');
      return;
    }
    if (activeTrip.departureDate < activeTrip.arrivalDate) {
      setFormError('Departure date must be on or after the arrival date.');
      return;
    }
    setFormError(null);
    navigate('/plan-trip/explore');
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <Link
        to="/my-places"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to My Places
      </Link>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="overflow-hidden rounded-[28px] border border-border/80 bg-white shadow-card"
      >
        <div className="border-b border-border/70 p-5 sm:p-7">
          <h1 className="font-serif text-3xl font-medium tracking-[-0.02em] text-ink">
            Plan Your Trip
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Set your route, dates, transport, and pace before discovering attractions for your destination.
          </p>
        </div>

        <div className="space-y-6 p-5 sm:p-7">
          {/* A. Starting Location */}
          <div>
            <label htmlFor="trip-start-location" className="block text-sm font-semibold text-ink">
              Where are you travelling from?
            </label>
            <div className="relative mt-2">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-teal" />
              <input
                id="trip-start-location"
                type="text"
                required
                maxLength={70}
                value={activeTrip.startingLocation}
                onChange={(e) => {
                  setFormError(null);
                  updateActiveTrip({ startingLocation: e.target.value });
                }}
                placeholder="Enter your starting city (e.g. Chandigarh, Delhi, Mumbai)"
                className="h-12 w-full rounded-xl border border-border bg-surface pr-4 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* B. Destination — Searchable Selector (never preselected to Udaipur) */}
          <div>
            <label htmlFor="trip-destination-search" className="block text-sm font-semibold text-ink">
              Where are you going?
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 h-4 w-4 -translate-y-1/2 text-ink-soft" />
              <input
                id="trip-destination-search"
                type="text"
                role="combobox"
                aria-expanded={destMenuOpen}
                aria-autocomplete="list"
                value={destQuery}
                onFocus={() => setDestMenuOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setDestMenuOpen(false), 160);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setDestQuery(val);
                  setDestMenuOpen(true);
                  setFormError(null);
                  if (selectedDestination && val !== selectedDestination.name) {
                    updateActiveTrip({ destinationId: '' });
                  }
                }}
                placeholder="Search and select a destination (e.g. Goa, Udaipur, Jaipur, Manali)"
                className="h-12 w-full rounded-xl border border-border bg-surface pr-10 pl-10 text-sm text-ink placeholder:text-ink-soft focus:border-teal focus:bg-white focus:outline-none"
              />
              {(destQuery || selectedDestination) && (
                <button
                  type="button"
                  aria-label="Clear destination"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleClearDestination}
                  className="absolute top-1/2 right-2.5 z-10 -translate-y-1/2 rounded-full p-1.5 text-ink-soft hover:bg-surface-warm hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              {destMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Select destination"
                  className="absolute right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-border bg-white shadow-floating"
                >
                  {matchingDestinations.length === 0 ? (
                    <div className="px-4 py-5 text-center">
                      <p className="text-sm font-medium text-ink">
                        No destinations match "{destQuery.trim()}"
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Try Goa, Udaipur, Jaipur, Manali, Shimla, or Amritsar.
                      </p>
                    </div>
                  ) : (
                    <ul className="max-h-64 divide-y divide-border/60 overflow-y-auto">
                      {matchingDestinations.map((dest) => {
                        const isSelected = activeTrip.destinationId === dest.id;
                        return (
                          <li key={dest.id}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleSelectDestination(dest.id, dest.name)}
                              className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-warm ${
                                isSelected ? 'bg-teal-soft/60' : ''
                              }`}
                            >
                              <DestinationImage
                                src={dest.coverImage}
                                alt={dest.name}
                                destinationId={dest.id}
                                className="h-10 w-13 shrink-0 rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold text-ink">{dest.name}</p>
                                <p className="truncate text-xs text-ink-soft">
                                  {dest.regionType === 'Union Territory'
                                    ? `${dest.stateName} (UT)`
                                    : dest.stateName}
                                </p>
                              </div>
                              {isSelected && <Check className="h-4 w-4 shrink-0 text-teal" />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {selectedDestination && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-teal-soft/60 px-3.5 py-2 text-xs font-medium text-teal">
                <Compass className="h-3.5 w-3.5 shrink-0" />
                Selected: {selectedDestination.name},{' '}
                {selectedDestination.regionType === 'Union Territory'
                  ? `${selectedDestination.stateName} (UT)`
                  : selectedDestination.stateName}
              </div>
            )}
          </div>

          {/* C, D, E. Arrival Date, Departure Date, Trip Duration */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="trip-arrival" className="block text-sm font-semibold text-ink">
                Arrival date
              </label>
              <input
                id="trip-arrival"
                type="date"
                required
                value={activeTrip.arrivalDate}
                onChange={(e) => {
                  setFormError(null);
                  if (e.target.value) {
                    updateActiveTrip({ arrivalDate: e.target.value });
                  }
                }}
                className="mt-2 h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="trip-departure" className="block text-sm font-semibold text-ink">
                Departure date
              </label>
              <input
                id="trip-departure"
                type="date"
                required
                min={activeTrip.arrivalDate}
                value={activeTrip.departureDate}
                onChange={(e) => {
                  setFormError(null);
                  if (e.target.value) {
                    if (e.target.value < activeTrip.arrivalDate) {
                      setFormError('Departure date must be on or after the arrival date.');
                      return;
                    }
                    updateActiveTrip({ departureDate: e.target.value });
                  }
                }}
                className="mt-2 h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus:border-teal focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-sm font-semibold text-ink">Trip duration</span>
              <div className="mt-2 flex h-11 items-center justify-between rounded-xl border border-border bg-surface px-3">
                <button
                  type="button"
                  aria-label="Decrease duration"
                  onClick={() =>
                    updateActiveTrip({
                      durationDays: Math.max(1, activeTrip.durationDays - 1),
                    })
                  }
                  className="rounded-full p-1 text-ink-muted hover:bg-white hover:text-ink"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-sm font-semibold text-ink tabular-nums">
                  {activeTrip.durationDays} {activeTrip.durationDays === 1 ? 'day' : 'days'}
                </span>
                <button
                  type="button"
                  aria-label="Increase duration"
                  onClick={() =>
                    updateActiveTrip({
                      durationDays: Math.min(30, activeTrip.durationDays + 1),
                    })
                  }
                  className="rounded-full p-1 text-ink-muted hover:bg-white hover:text-ink"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-[11px] text-ink-soft">
                {formatDateRange(activeTrip.arrivalDate, activeTrip.departureDate)}
              </p>
            </div>
          </div>

          {/* F. Preferred Mode of Transportation */}
          <div>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Car className="h-4 w-4 text-teal" />
              Preferred mode of transportation
            </span>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {TRANSPORT_OPTIONS.map((mode) => {
                const active = activeTrip.transportMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateActiveTrip({ transportMode: mode })}
                    className={`rounded-full border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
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
          </div>

          {/* G. Travel Pace */}
          <div>
            <span className="block text-sm font-semibold text-ink">Travel pace</span>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              {PACE_OPTIONS.map((option) => {
                const active = activeTrip.pace === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updateActiveTrip({ pace: option.value })}
                    className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-teal bg-teal-soft/80 shadow-sm'
                        : 'border-border bg-surface hover:border-sand-dark hover:bg-white'
                    }`}
                  >
                    <span className={`text-sm font-semibold ${active ? 'text-teal' : 'text-ink'}`}>
                      {option.label}
                    </span>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{option.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Travellers count (compact row) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-surface px-4 py-3">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
              <Users className="h-4 w-4 text-sky" />
              Travellers
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Decrease travellers"
                onClick={() =>
                  updateActiveTrip({ travellers: Math.max(1, activeTrip.travellers - 1) })
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink hover:bg-surface-warm"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-16 text-center text-sm font-semibold text-ink tabular-nums">
                {activeTrip.travellers}
              </span>
              <button
                type="button"
                aria-label="Increase travellers"
                onClick={() =>
                  updateActiveTrip({ travellers: Math.min(20, activeTrip.travellers + 1) })
                }
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-white text-ink hover:bg-surface-warm"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-2xl border border-terracotta/30 bg-terracotta-soft px-4 py-3 text-xs font-medium text-terracotta"
            >
              {formError}
            </div>
          )}

          {/* Primary Action: Explore New Places */}
          <div className="flex justify-end border-t border-border/70 pt-5">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-teal px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-teal-hover sm:w-auto"
            >
              Explore New Places
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
