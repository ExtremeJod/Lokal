import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveTrip,
  DestinationSession,
  ItineraryDay,
  SavedItinerary,
  TripDraft,
  TutorialDismissalState,
  UserPreferences,
} from '../types/travel';
import type { TripReviewJson } from '../types/database';
import {
  createEmptyActiveTrip,
  createEmptySession,
  lokalStore,
  uiPrefs,
} from '../db/lokalDb';
import { getDestinationById } from '../data/destinations';
import { getAttractionsByIds } from '../data/attractions';
import {
  generateDeterministicItinerary,
  recalculateDaySchedule,
} from '../services/itineraryEngine';
import {
  createCloudTrip,
  deleteCloudTrip,
  fetchCloudTrips,
  formatCloudError,
  importGuestTripToCloud,
  isStaleOrConflictError,
  transitionCloudTripStatus,
  updateCloudLocationVisitStatus,
  updateCloudTrip,
  type CloudActionResult,
  type GuestImportItemResult,
} from '../services/cloudTrips';
import { migrationManifest } from '../services/migrationManifest';
import { useAuth } from './AuthContext';
import { computeDepartureFromDuration, computeDurationDays, generateDateSequence } from '../utils/dates';
import { safeId, sanitizeUserText } from '../utils/sanitize';

interface AppContextValue {
  ready: boolean;
  isOnline: boolean;
  preferences: UserPreferences;
  sessions: Record<string, DestinationSession>;
  itineraries: SavedItinerary[];
  guestItineraries: SavedItinerary[];
  cloudSyncLoading: boolean;
  cloudSyncError: string | null;
  activeDestinationId: string;
  activeTrip: ActiveTrip;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  setActiveDestination: (destinationId: string) => void;
  startNewTrip: (prefillDestinationId?: string) => Promise<void>;
  updateActiveTrip: (patch: Partial<ActiveTrip>) => Promise<void>;
  swipeActiveTripAttraction: (attractionId: string, action: 'like' | 'skip') => Promise<void>;
  undoActiveTripSwipe: () => Promise<{ attractionId: string; action: 'like' | 'skip' } | null>;
  resetActiveTripSkipped: () => Promise<void>;
  generateActiveTripItinerary: () => Promise<{ days: ItineraryDay[]; unscheduledIds: string[] }>;
  updateActiveTripDays: (days: ItineraryDay[]) => Promise<void>;
  saveActiveTripItinerary: (customName: string) => Promise<SavedItinerary | null>;
  getOrCreateSession: (destinationId: string) => DestinationSession;
  swipeAttraction: (destinationId: string, attractionId: string, action: 'like' | 'skip') => Promise<void>;
  undoLastSwipe: (destinationId: string) => Promise<{ attractionId: string; action: 'like' | 'skip' } | null>;
  toggleSavedAttraction: (destinationId: string, attractionId: string) => Promise<void>;
  removeSavedAttraction: (destinationId: string, attractionId: string) => Promise<void>;
  resetSkippedQueue: (destinationId: string) => Promise<void>;
  updateTripDraft: (destinationId: string, patch: Partial<TripDraft>) => Promise<void>;
  generateItineraryForDestination: (destinationId: string) => Promise<{
    days: ItineraryDay[];
    unscheduledIds: string[];
  }>;
  updateActiveItineraryDays: (destinationId: string, days: ItineraryDay[]) => Promise<void>;
  saveItineraryFromDraft: (destinationId: string, customName: string) => Promise<SavedItinerary | null>;
  updateSavedItinerary: (itinerary: SavedItinerary) => Promise<void>;
  deleteSavedItinerary: (id: string) => Promise<void>;
  loadItineraryIntoDraft: (itinerary: SavedItinerary) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  clearAllData: () => Promise<void>;
  tutorialDismissalState: TutorialDismissalState;
  markTripStarted: (id: string) => Promise<CloudActionResult>;
  markTripCompleted: (id: string, review?: TripReviewJson) => Promise<CloudActionResult>;
  markTripCancelled: (id: string, reason?: string) => Promise<CloudActionResult>;
  toggleLocationVisited: (
    tripId: string,
    locationId: string,
    attractionId: string,
    nextStatus: 'pending' | 'visited',
  ) => Promise<CloudActionResult>;
  refreshCloudTrips: () => Promise<void>;
  importGuestTrips: (legacyIds: string[]) => Promise<GuestImportItemResult[]>;
  removeImportedGuestTripsLocally: (verifiedLegacyIds: string[]) => Promise<void>;
  dismissTutorial: (tutorialId: string) => void;
  resetTutorial: (tutorialId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { user, isAuthenticated, profile, travelPreferences } = useAuth();
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [localPreferences, setLocalPreferences] = useState<UserPreferences>({
    displayName: 'Traveler',
    homeCity: 'Delhi NCR',
    defaultPace: 'Balanced',
    defaultTravellers: 2,
  });
  const [sessions, setSessions] = useState<Record<string, DestinationSession>>({});
  const [guestItineraries, setGuestItineraries] = useState<SavedItinerary[]>([]);
  const [cloudItineraries, setCloudItineraries] = useState<SavedItinerary[]>([]);
  const [cloudSyncLoading, setCloudSyncLoading] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const cloudLoadSeqRef = useRef<number>(0);
  const [activeDestinationId, setActiveDestinationIdState] = useState<string>('');
  const [activeTrip, setActiveTrip] = useState<ActiveTrip>(() => createEmptyActiveTrip());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [tutorialDismissalState, setTutorialDismissalState] = useState<TutorialDismissalState>({
    dismissedTutorials: [],
  });

  // Effective preferences merge cloud defaults when authenticated without erasing local guest prefs
  const preferences: UserPreferences = useMemo(() => {
    if (!isAuthenticated) return localPreferences;
    return {
      ...localPreferences,
      displayName: profile?.full_name || profile?.username || localPreferences.displayName,
      email: user?.email ?? undefined,
      homeCity: profile?.home_city ?? localPreferences.homeCity,
      homeAddress: profile?.home_address ?? undefined,
      defaultPace: travelPreferences?.default_pace ?? localPreferences.defaultPace,
      defaultTravellers: travelPreferences?.default_travellers ?? localPreferences.defaultTravellers,
    };
  }, [isAuthenticated, localPreferences, profile, travelPreferences, user]);

  // Active itineraries source: Supabase for signed-in accounts, IndexedDB for guests
  const itineraries = isAuthenticated ? cloudItineraries : guestItineraries;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  // Rehydrate tutorial dismissal state from localStorage
  useEffect(() => {
    const raw = uiPrefs.getItem('tutorial_dismissals');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as TutorialDismissalState;
        if (Array.isArray(parsed.dismissedTutorials)) {
          setTutorialDismissalState({ dismissedTutorials: parsed.dismissedTutorials });
        }
      } catch {
        // Ignore malformed state
      }
    }
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const [loadedPrefs, loadedSessions, loadedItineraries, loadedActiveTrip] = await Promise.all([
        lokalStore.getPreferences(),
        lokalStore.getAllSessions(),
        lokalStore.getAllItineraries(),
        lokalStore.getActiveTrip(),
      ]);
      if (!active) return;

      const sessionMap: Record<string, DestinationSession> = {};
      for (const session of loadedSessions) {
        sessionMap[session.destinationId] = session;
      }

      const remembered = uiPrefs.getItem('active_destination') ?? loadedPrefs.activeDestinationId;
      const validDestination =
        remembered && getDestinationById(remembered) ? remembered : '';

      setLocalPreferences(loadedPrefs);
      setSessions(sessionMap);
      setGuestItineraries(loadedItineraries);
      setActiveDestinationIdState(validDestination);
      setActiveTrip(loadedActiveTrip ?? createEmptyActiveTrip(loadedPrefs));
      setReady(true);
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const refreshCloudTrips = useCallback(async () => {
    if (!isAuthenticated || !user) {
      cloudLoadSeqRef.current += 1;
      setCloudItineraries([]);
      setCloudSyncError(null);
      setCloudSyncLoading(false);
      return;
    }
    const seq = ++cloudLoadSeqRef.current;
    setCloudSyncLoading(true);
    setCloudSyncError(null);
    try {
      const trips = await fetchCloudTrips(user.id);
      if (seq !== cloudLoadSeqRef.current) return;
      setCloudItineraries(trips);
    } catch (err) {
      if (seq !== cloudLoadSeqRef.current) return;
      const message = err instanceof Error ? err.message : 'Failed to load trips from cloud.';
      setCloudSyncError(message);
    } finally {
      if (seq === cloudLoadSeqRef.current) {
        setCloudSyncLoading(false);
      }
    }
  }, [isAuthenticated, user]);

  // Synchronize cloud trips on login and immediately clear them on logout
  useEffect(() => {
    if (!isAuthenticated || !user) {
      cloudLoadSeqRef.current += 1;
      setCloudItineraries([]);
      setCloudSyncError(null);
      setCloudSyncLoading(false);
      return;
    }
    void refreshCloudTrips();
  }, [isAuthenticated, user, refreshCloudTrips]);

  const setActiveDestination = useCallback((destinationId: string) => {
    if (!getDestinationById(destinationId)) return;
    setActiveDestinationIdState(destinationId);
    uiPrefs.setItem('active_destination', destinationId);
  }, []);

  const persistActiveTrip = useCallback(async (nextTrip: ActiveTrip) => {
    const updated: ActiveTrip = { ...nextTrip, updatedAt: Date.now() };
    setActiveTrip(updated);
    await lokalStore.saveActiveTrip(updated);
  }, []);

  const startNewTrip = useCallback(
    async (prefillDestinationId = '') => {
      const fresh = createEmptyActiveTrip(preferences);
      if (prefillDestinationId && getDestinationById(prefillDestinationId)) {
        fresh.destinationId = prefillDestinationId;
      }
      await persistActiveTrip(fresh);
    },
    [preferences, persistActiveTrip],
  );

  const updateActiveTrip = useCallback(
    async (patch: Partial<ActiveTrip>) => {
      const destinationChanged =
        patch.destinationId !== undefined && patch.destinationId !== activeTrip.destinationId;

      const next: ActiveTrip = {
        ...activeTrip,
        ...patch,
        ...(destinationChanged
          ? {
              savedAttractionIds: [],
              skippedAttractionIds: [],
              swipeHistory: [],
              days: [],
            }
          : {}),
      };

      if (patch.arrivalDate && !patch.departureDate && !patch.durationDays) {
        next.departureDate = computeDepartureFromDuration(patch.arrivalDate, next.durationDays);
      } else if (patch.durationDays !== undefined) {
        const safeDays = Math.max(1, Math.min(30, Math.round(patch.durationDays)));
        next.durationDays = safeDays;
        next.departureDate = computeDepartureFromDuration(next.arrivalDate, safeDays);
      } else if (patch.arrivalDate || patch.departureDate) {
        if (next.departureDate < next.arrivalDate) {
          next.departureDate = next.arrivalDate;
        }
        next.durationDays = computeDurationDays(next.arrivalDate, next.departureDate);
      }

      if (patch.travellers !== undefined) {
        next.travellers = Math.max(1, Math.min(20, Math.round(patch.travellers)));
      }

      // Sync existing itinerary dates if dates/duration changed without changing destination
      if (
        !destinationChanged &&
        next.days.length > 0 &&
        (patch.arrivalDate || patch.departureDate || patch.durationDays)
      ) {
        const newDates = generateDateSequence(next.arrivalDate, next.durationDays);
        const attractionMap = new Map(
          getAttractionsByIds(next.savedAttractionIds).map((a) => [a.id, a]),
        );
        next.days = newDates.map((date, idx) => {
          const existing = next.days[idx];
          if (existing) return { ...existing, dayNumber: idx + 1, date };
          return recalculateDaySchedule(
            {
              dayNumber: idx + 1,
              date,
              themeZone: 'Open day / leisure',
              stops: [],
              mealBreaks: { lunchEstimate: '1:00 PM (approx.)' },
            },
            attractionMap,
            next.pace,
          );
        });
      }

      await persistActiveTrip(next);
    },
    [activeTrip, persistActiveTrip],
  );

  const swipeActiveTripAttraction = useCallback(
    async (attractionId: string, action: 'like' | 'skip') => {
      const savedSet = new Set(activeTrip.savedAttractionIds);
      const skippedSet = new Set(activeTrip.skippedAttractionIds);
      if (action === 'like') {
        savedSet.add(attractionId);
        skippedSet.delete(attractionId);
      } else {
        skippedSet.add(attractionId);
        savedSet.delete(attractionId);
      }

      await persistActiveTrip({
        ...activeTrip,
        savedAttractionIds: Array.from(savedSet),
        skippedAttractionIds: Array.from(skippedSet),
        swipeHistory: [
          ...activeTrip.swipeHistory.slice(-119),
          {
            attractionId,
            destinationId: activeTrip.destinationId,
            action,
            timestamp: Date.now(),
          },
        ],
      });
    },
    [activeTrip, persistActiveTrip],
  );

  const undoActiveTripSwipe = useCallback(async () => {
    if (activeTrip.swipeHistory.length === 0) return null;
    const last = activeTrip.swipeHistory[activeTrip.swipeHistory.length - 1];
    const nextHistory = activeTrip.swipeHistory.slice(0, -1);

    const saved = activeTrip.savedAttractionIds.filter((id) => id !== last.attractionId);
    const skipped = activeTrip.skippedAttractionIds.filter((id) => id !== last.attractionId);
    const prior = [...nextHistory].reverse().find((r) => r.attractionId === last.attractionId);
    if (prior?.action === 'like') saved.push(last.attractionId);
    if (prior?.action === 'skip') skipped.push(last.attractionId);

    await persistActiveTrip({
      ...activeTrip,
      savedAttractionIds: saved,
      skippedAttractionIds: skipped,
      swipeHistory: nextHistory,
    });
    return { attractionId: last.attractionId, action: last.action };
  }, [activeTrip, persistActiveTrip]);

  const resetActiveTripSkipped = useCallback(async () => {
    await persistActiveTrip({ ...activeTrip, skippedAttractionIds: [] });
  }, [activeTrip, persistActiveTrip]);

  const generateActiveTripItinerary = useCallback(async () => {
    const savedAttractions = getAttractionsByIds(activeTrip.savedAttractionIds).filter(
      (a) => a.destinationId === activeTrip.destinationId,
    );
    const result = generateDeterministicItinerary({
      savedAttractions,
      arrivalDate: activeTrip.arrivalDate,
      durationDays: activeTrip.durationDays,
      pace: activeTrip.pace,
    });
    await persistActiveTrip({ ...activeTrip, days: result.days });
    return result;
  }, [activeTrip, persistActiveTrip]);

  const updateActiveTripDays = useCallback(
    async (days: ItineraryDay[]) => {
      await persistActiveTrip({ ...activeTrip, days });
    },
    [activeTrip, persistActiveTrip],
  );

  const saveActiveTripItinerary = useCallback(
    async (customName: string) => {
      const destination = getDestinationById(activeTrip.destinationId);
      if (!destination) return null;

      const cleanName = sanitizeUserText(customName, 70) || `${destination.name} Trip`;
      let days = activeTrip.days;
      if (days.length === 0) {
        const savedAttractions = getAttractionsByIds(activeTrip.savedAttractionIds).filter(
          (a) => a.destinationId === activeTrip.destinationId,
        );
        days = generateDeterministicItinerary({
          savedAttractions,
          arrivalDate: activeTrip.arrivalDate,
          durationDays: activeTrip.durationDays,
          pace: activeTrip.pace,
        }).days;
      }

      const now = Date.now();
      const baseDraft = {
        name: cleanName,
        startingLocation: sanitizeUserText(activeTrip.startingLocation, 70),
        stateId: destination.stateId,
        stateName: destination.stateName,
        regionType: destination.regionType,
        destinationId: destination.id,
        destinationName: destination.name,
        arrivalDate: activeTrip.arrivalDate,
        departureDate: activeTrip.departureDate,
        durationDays: activeTrip.durationDays,
        travellers: activeTrip.travellers,
        accommodation: sanitizeUserText(activeTrip.accommodation ?? '', 90),
        transportMode: activeTrip.transportMode,
        pace: activeTrip.pace,
        shortlistedAttractionIds: [...activeTrip.savedAttractionIds],
        days,
        isSampleEstimate: true,
        status: (isAuthenticated ? 'upcoming' : 'finalized') as SavedItinerary['status'],
        startedAt: undefined,
        completedAt: undefined,
      };

      if (isAuthenticated && user) {
        if (!isOnline) {
          showToast('You are offline. Reconnect to save this trip to your account.');
          return null;
        }
        try {
          const created = await createCloudTrip(user.id, baseDraft);
          setCloudItineraries((prev) => [created, ...prev]);
          showToast(`Saved "${cleanName}"`);
          return created;
        } catch (err) {
          showToast(formatCloudError(err, 'Failed to save trip.'));
          return null;
        }
      }

      const newItinerary: SavedItinerary = {
        ...baseDraft,
        id: safeId('trip'),
        createdAt: now,
        updatedAt: now,
        source: 'local',
      };

      await lokalStore.saveItinerary(newItinerary);
      setGuestItineraries((prev) => [newItinerary, ...prev]);
      showToast(`Saved "${cleanName}"`);
      return newItinerary;
    },
    [activeTrip, isAuthenticated, user, isOnline, showToast],
  );

  const getOrCreateSession = useCallback(
    (destinationId: string): DestinationSession => {
      return sessions[destinationId] ?? createEmptySession(destinationId, preferences);
    },
    [sessions, preferences],
  );

  const persistSession = useCallback(async (updated: DestinationSession) => {
    setSessions((prev) => ({ ...prev, [updated.destinationId]: updated }));
    await lokalStore.saveSession(updated);
  }, []);

  const swipeAttraction = useCallback(
    async (destinationId: string, attractionId: string, action: 'like' | 'skip') => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const savedSet = new Set(base.savedAttractionIds);
      const skippedSet = new Set(base.skippedAttractionIds);

      if (action === 'like') {
        savedSet.add(attractionId);
        skippedSet.delete(attractionId);
      } else {
        skippedSet.add(attractionId);
        savedSet.delete(attractionId);
      }

      const updated: DestinationSession = {
        ...base,
        savedAttractionIds: Array.from(savedSet),
        skippedAttractionIds: Array.from(skippedSet),
        swipeHistory: [
          ...base.swipeHistory.slice(-119),
          { attractionId, destinationId, action, timestamp: Date.now() },
        ],
        updatedAt: Date.now(),
      };
      await persistSession(updated);
    },
    [sessions, preferences, persistSession],
  );

  const undoLastSwipe = useCallback(
    async (destinationId: string) => {
      const base = sessions[destinationId];
      if (!base || base.swipeHistory.length === 0) return null;

      const last = base.swipeHistory[base.swipeHistory.length - 1];
      const nextHistory = base.swipeHistory.slice(0, -1);

      const saved = base.savedAttractionIds.filter((id) => id !== last.attractionId);
      const skipped = base.skippedAttractionIds.filter((id) => id !== last.attractionId);

      // If an earlier action existed for this same attraction, restore it
      const prior = [...nextHistory].reverse().find((r) => r.attractionId === last.attractionId);
      if (prior?.action === 'like') saved.push(last.attractionId);
      if (prior?.action === 'skip') skipped.push(last.attractionId);

      const updated: DestinationSession = {
        ...base,
        savedAttractionIds: saved,
        skippedAttractionIds: skipped,
        swipeHistory: nextHistory,
        updatedAt: Date.now(),
      };
      await persistSession(updated);
      return { attractionId: last.attractionId, action: last.action };
    },
    [sessions, persistSession],
  );

  const toggleSavedAttraction = useCallback(
    async (destinationId: string, attractionId: string) => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const exists = base.savedAttractionIds.includes(attractionId);
      await swipeAttraction(destinationId, attractionId, exists ? 'skip' : 'like');
    },
    [sessions, preferences, swipeAttraction],
  );

  const removeSavedAttraction = useCallback(
    async (destinationId: string, attractionId: string) => {
      const base = sessions[destinationId];
      if (!base) return;
      const updatedDays = base.activeItineraryDays?.map((day) => ({
        ...day,
        stops: day.stops.filter((stop) => stop.attractionId !== attractionId),
      }));
      const updated: DestinationSession = {
        ...base,
        savedAttractionIds: base.savedAttractionIds.filter((id) => id !== attractionId),
        activeItineraryDays: updatedDays,
        updatedAt: Date.now(),
      };
      await persistSession(updated);
    },
    [sessions, persistSession],
  );

  const resetSkippedQueue = useCallback(
    async (destinationId: string) => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const updated: DestinationSession = {
        ...base,
        skippedAttractionIds: [],
        updatedAt: Date.now(),
      };
      await persistSession(updated);
    },
    [sessions, preferences, persistSession],
  );

  const updateTripDraft = useCallback(
    async (destinationId: string, patch: Partial<TripDraft>) => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const nextDraft: TripDraft = { ...base.draft, ...patch, destinationId };

      if (patch.arrivalDate && !patch.departureDate && !patch.durationDays) {
        nextDraft.departureDate = computeDepartureFromDuration(
          patch.arrivalDate,
          base.draft.durationDays,
        );
      } else if (patch.durationDays !== undefined) {
        const safeDays = Math.max(1, Math.min(14, Math.round(patch.durationDays)));
        nextDraft.durationDays = safeDays;
        nextDraft.departureDate = computeDepartureFromDuration(nextDraft.arrivalDate, safeDays);
      } else if (patch.arrivalDate || patch.departureDate) {
        if (nextDraft.departureDate < nextDraft.arrivalDate) {
          nextDraft.departureDate = nextDraft.arrivalDate;
        }
        nextDraft.durationDays = computeDurationDays(
          nextDraft.arrivalDate,
          nextDraft.departureDate,
        );
      }

      if (patch.travellers !== undefined) {
        nextDraft.travellers = Math.max(1, Math.min(20, Math.round(patch.travellers)));
      }

      // Sync existing itinerary day dates if present while keeping saved attractions intact
      let nextDays = base.activeItineraryDays;
      if (nextDays && nextDays.length > 0 && (patch.arrivalDate || patch.departureDate || patch.durationDays)) {
        const newDates = generateDateSequence(nextDraft.arrivalDate, nextDraft.durationDays);
        const attractionMap = new Map(
          getAttractionsByIds(base.savedAttractionIds).map((a) => [a.id, a]),
        );
        const resized: ItineraryDay[] = newDates.map((date, idx) => {
          const existing = nextDays![idx];
          if (existing) {
            return { ...existing, dayNumber: idx + 1, date };
          }
          return recalculateDaySchedule(
            {
              dayNumber: idx + 1,
              date,
              themeZone: 'Open day / leisure',
              stops: [],
              mealBreaks: { lunchEstimate: '1:00 PM (approx.)' },
            },
            attractionMap,
            nextDraft.pace,
          );
        });
        nextDays = resized;
      }

      const updated: DestinationSession = {
        ...base,
        draft: nextDraft,
        activeItineraryDays: nextDays,
        updatedAt: Date.now(),
      };
      await persistSession(updated);
    },
    [sessions, preferences, persistSession],
  );

  const generateItineraryForDestination = useCallback(
    async (destinationId: string) => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const savedAttractions = getAttractionsByIds(base.savedAttractionIds);
      const result = generateDeterministicItinerary({
        savedAttractions,
        arrivalDate: base.draft.arrivalDate,
        durationDays: base.draft.durationDays,
        pace: base.draft.pace,
      });

      const updated: DestinationSession = {
        ...base,
        activeItineraryDays: result.days,
        updatedAt: Date.now(),
      };
      await persistSession(updated);
      return result;
    },
    [sessions, preferences, persistSession],
  );

  const updateActiveItineraryDays = useCallback(
    async (destinationId: string, days: ItineraryDay[]) => {
      const base = sessions[destinationId] ?? createEmptySession(destinationId, preferences);
      const updated: DestinationSession = {
        ...base,
        activeItineraryDays: days,
        updatedAt: Date.now(),
      };
      await persistSession(updated);
    },
    [sessions, preferences, persistSession],
  );

  const saveItineraryFromDraft = useCallback(
    async (destinationId: string, customName: string) => {
      const destination = getDestinationById(destinationId);
      const base = sessions[destinationId];
      if (!destination || !base) return null;

      const cleanName = sanitizeUserText(customName, 70) || `${destination.name} Trip`;
      let days = base.activeItineraryDays;
      if (!days || days.length === 0) {
        const generated = generateDeterministicItinerary({
          savedAttractions: getAttractionsByIds(base.savedAttractionIds),
          arrivalDate: base.draft.arrivalDate,
          durationDays: base.draft.durationDays,
          pace: base.draft.pace,
        });
        days = generated.days;
      }

      const now = Date.now();
      const baseDraft = {
        name: cleanName,
        startingLocation: sanitizeUserText(base.draft.startingLocation ?? '', 70) || undefined,
        stateId: destination.stateId,
        stateName: destination.stateName,
        regionType: destination.regionType,
        destinationId: destination.id,
        destinationName: destination.name,
        arrivalDate: base.draft.arrivalDate,
        departureDate: base.draft.departureDate,
        durationDays: base.draft.durationDays,
        travellers: base.draft.travellers,
        accommodation: sanitizeUserText(base.draft.accommodation ?? '', 90),
        transportMode: base.draft.transportMode,
        pace: base.draft.pace,
        shortlistedAttractionIds: [...base.savedAttractionIds],
        days,
        isSampleEstimate: true,
        status: (isAuthenticated ? 'upcoming' : 'finalized') as SavedItinerary['status'],
        startedAt: undefined,
        completedAt: undefined,
      };

      if (isAuthenticated && user) {
        if (!isOnline) {
          showToast('You are offline. Reconnect to save this trip to your account.');
          return null;
        }
        try {
          const created = await createCloudTrip(user.id, baseDraft);
          setCloudItineraries((prev) => [created, ...prev]);
          showToast(`Saved "${cleanName}"`);
          return created;
        } catch (err) {
          showToast(formatCloudError(err, 'Failed to save trip.'));
          return null;
        }
      }

      const newItinerary: SavedItinerary = {
        ...baseDraft,
        id: safeId('trip'),
        createdAt: now,
        updatedAt: now,
        source: 'local',
      };

      await lokalStore.saveItinerary(newItinerary);
      setGuestItineraries((prev) => [newItinerary, ...prev]);
      showToast(`Saved "${cleanName}"`);
      return newItinerary;
    },
    [sessions, isAuthenticated, user, isOnline, showToast],
  );

  const updateSavedItinerary = useCallback(
    async (itinerary: SavedItinerary) => {
      const sanitized: SavedItinerary = {
        ...itinerary,
        name: sanitizeUserText(itinerary.name, 70) || `${itinerary.destinationName} Trip`,
        accommodation: sanitizeUserText(itinerary.accommodation ?? '', 90),
        updatedAt: Date.now(),
        ...(itinerary.status === undefined ? { status: isAuthenticated ? 'upcoming' : 'finalized' } : {}),
      };

      if (isAuthenticated && user) {
        if (!isOnline) {
          showToast('You are offline. Reconnect to update this itinerary.');
          return;
        }
        try {
          const saved = await updateCloudTrip(user.id, sanitized);
          setCloudItineraries((prev) =>
            [saved, ...prev.filter((item) => item.id !== saved.id)].sort(
              (a, b) => b.updatedAt - a.updatedAt,
            ),
          );
          showToast('Itinerary updated');
        } catch (err) {
          showToast(formatCloudError(err, 'Failed to update itinerary.'));
          if (isStaleOrConflictError(err)) {
            await refreshCloudTrips();
          }
        }
        return;
      }

      await lokalStore.saveItinerary(sanitized);
      setGuestItineraries((prev) =>
        [sanitized, ...prev.filter((item) => item.id !== sanitized.id)].sort(
          (a, b) => b.updatedAt - a.updatedAt,
        ),
      );
      showToast('Itinerary updated');
    },
    [isAuthenticated, user, isOnline, showToast, refreshCloudTrips],
  );

  const deleteSavedItinerary = useCallback(
    async (id: string) => {
      if (isAuthenticated && user) {
        if (!isOnline) {
          showToast('You are offline. Reconnect to delete this trip.');
          return;
        }
        try {
          await deleteCloudTrip(user.id, id);
          setCloudItineraries((prev) => prev.filter((item) => item.id !== id));
          showToast('Itinerary deleted');
        } catch (err) {
          showToast(formatCloudError(err, 'Unable to delete trip.'));
          if (isStaleOrConflictError(err)) {
            void refreshCloudTrips();
          }
        }
        return;
      }

      await lokalStore.deleteItinerary(id);
      setGuestItineraries((prev) => prev.filter((item) => item.id !== id));
      showToast('Itinerary deleted');
    },
    [isAuthenticated, user, isOnline, showToast, refreshCloudTrips],
  );

  /** Mark a saved trip as started (Ongoing) */
  const markTripStarted = useCallback(
    async (id: string): Promise<CloudActionResult> => {
      if (isAuthenticated && user) {
        if (!isOnline) {
          const msg = 'You are offline. Reconnect to start this trip.';
          showToast(msg);
          return { ok: false, error: msg };
        }
        try {
          const refreshed = await transitionCloudTripStatus(user.id, id, 'ongoing');
          setCloudItineraries((prev) => prev.map((item) => (item.id === id ? refreshed : item)));
          showToast(`Started "${refreshed.name}"`);
          return { ok: true };
        } catch (err) {
          const msg = formatCloudError(err, 'Unable to start trip.');
          showToast(msg);
          if (isStaleOrConflictError(err)) {
            void refreshCloudTrips();
          }
          return { ok: false, error: msg };
        }
      }

      const trip = guestItineraries.find((i) => i.id === id);
      if (!trip) return { ok: false, error: 'Trip not found.' };
      if (
        trip.status === 'completed' ||
        trip.status === 'cancelled' ||
        trip.status === 'in_progress' ||
        trip.status === 'ongoing'
      ) {
        const msg = 'Only upcoming trips can be started.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const updated: SavedItinerary = {
        ...trip,
        status: 'in_progress',
        startedAt: Date.now(),
        updatedAt: Date.now(),
      };
      await lokalStore.saveItinerary(updated);
      setGuestItineraries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      showToast(`Started "${trip.name}"`);
      return { ok: true };
    },
    [isAuthenticated, user, isOnline, guestItineraries, showToast, refreshCloudTrips],
  );

  /** Mark a saved trip as completed */
  const markTripCompleted = useCallback(
    async (id: string, review?: TripReviewJson): Promise<CloudActionResult> => {
      if (isAuthenticated && user) {
        if (!isOnline) {
          const msg = 'You are offline. Reconnect to complete this trip.';
          showToast(msg);
          return { ok: false, error: msg };
        }
        try {
          const refreshed = await transitionCloudTripStatus(
            user.id,
            id,
            'completed',
            undefined,
            review,
          );
          setCloudItineraries((prev) => prev.map((item) => (item.id === id ? refreshed : item)));
          showToast(`Completed "${refreshed.name}"`);
          return { ok: true };
        } catch (err) {
          const msg = formatCloudError(err, 'Unable to complete trip.');
          showToast(msg);
          if (isStaleOrConflictError(err)) {
            void refreshCloudTrips();
          }
          return { ok: false, error: msg };
        }
      }

      const trip = guestItineraries.find((i) => i.id === id);
      if (!trip) return { ok: false, error: 'Trip not found.' };
      if (trip.status !== 'in_progress' && trip.status !== 'ongoing') {
        const msg = 'Only ongoing trips can be completed.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const updated: SavedItinerary = {
        ...trip,
        status: 'completed',
        completedAt: Date.now(),
        tripReview: review,
        updatedAt: Date.now(),
      };
      await lokalStore.saveItinerary(updated);
      setGuestItineraries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      showToast(`Completed "${trip.name}"`);
      return { ok: true };
    },
    [isAuthenticated, user, isOnline, guestItineraries, showToast, refreshCloudTrips],
  );

  /** Mark a saved trip as cancelled (permanent outcome, distinct from completed) */
  const markTripCancelled = useCallback(
    async (id: string, reason?: string): Promise<CloudActionResult> => {
      if (isAuthenticated && user) {
        if (!isOnline) {
          const msg = 'You are offline. Reconnect to cancel this trip.';
          showToast(msg);
          return { ok: false, error: msg };
        }
        try {
          const refreshed = await transitionCloudTripStatus(user.id, id, 'cancelled', reason);
          setCloudItineraries((prev) => prev.map((item) => (item.id === id ? refreshed : item)));
          showToast(`Cancelled "${refreshed.name}"`);
          return { ok: true };
        } catch (err) {
          const msg = formatCloudError(err, 'Unable to cancel trip.');
          showToast(msg);
          if (isStaleOrConflictError(err)) {
            void refreshCloudTrips();
          }
          return { ok: false, error: msg };
        }
      }

      const trip = guestItineraries.find((i) => i.id === id);
      if (!trip) return { ok: false, error: 'Trip not found.' };
      if (trip.status === 'completed' || trip.status === 'cancelled') {
        const msg = `Trip is already permanently ${trip.status}.`;
        showToast(msg);
        return { ok: false, error: msg };
      }
      const prevStatus: 'upcoming' | 'ongoing' =
        trip.status === 'in_progress' || trip.status === 'ongoing' ? 'ongoing' : 'upcoming';
      const updated: SavedItinerary = {
        ...trip,
        status: 'cancelled',
        cancelledAt: Date.now(),
        cancelledFromStatus: prevStatus,
        cancellationReason: reason?.trim() || undefined,
        updatedAt: Date.now(),
      };
      await lokalStore.saveItinerary(updated);
      setGuestItineraries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      showToast(`Cancelled "${trip.name}"`);
      return { ok: true };
    },
    [isAuthenticated, user, isOnline, guestItineraries, showToast, refreshCloudTrips],
  );

  /** Toggle an individual itinerary location visited/pending (never auto-completes trip) */
  const toggleLocationVisited = useCallback(
    async (
      tripId: string,
      locationId: string,
      attractionId: string,
      nextStatus: 'pending' | 'visited',
    ): Promise<CloudActionResult> => {
      if (isAuthenticated && user) {
        if (!isOnline) {
          const msg = 'You are offline. Reconnect to update stop progress.';
          showToast(msg);
          return { ok: false, error: msg };
        }
        try {
          const updatedLoc = await updateCloudLocationVisitStatus(user.id, locationId, nextStatus);
          setCloudItineraries((prev) =>
            prev.map((trip) => {
              if (trip.id !== tripId) return trip;
              const nextProgress = {
                ...(trip.locationProgress ?? {}),
                [updatedLoc.id]: {
                  locationId: updatedLoc.id,
                  attractionId: updatedLoc.attraction_id,
                  status: updatedLoc.status,
                  visitedAt: updatedLoc.visited_at ? Date.parse(updatedLoc.visited_at) : undefined,
                },
              };
              const visitedSet = new Set<string>();
              for (const entry of Object.values(nextProgress)) {
                if (entry.status === 'visited' && entry.attractionId) {
                  visitedSet.add(entry.attractionId);
                }
              }
              return {
                ...trip,
                locationProgress: nextProgress,
                visitedAttractionIds: Array.from(visitedSet),
                updatedAt: Date.now(),
              };
            }),
          );
          showToast(nextStatus === 'visited' ? 'Marked as visited' : 'Marked as not visited');
          return { ok: true };
        } catch (err) {
          const msg = formatCloudError(err, 'Unable to update stop progress.');
          showToast(msg);
          if (isStaleOrConflictError(err)) {
            void refreshCloudTrips();
          }
          return { ok: false, error: msg };
        }
      }

      const trip = guestItineraries.find((i) => i.id === tripId);
      if (!trip) return { ok: false, error: 'Trip not found.' };
      if (trip.status === 'completed' || trip.status === 'cancelled') {
        const msg = 'Completed and cancelled trips are read-only.';
        showToast(msg);
        return { ok: false, error: msg };
      }
      const visitedSet = new Set(trip.visitedAttractionIds ?? []);
      if (nextStatus === 'visited') visitedSet.add(attractionId);
      else visitedSet.delete(attractionId);
      const nextProgress = {
        ...(trip.locationProgress ?? {}),
        [locationId]: {
          locationId,
          attractionId,
          status: nextStatus,
          visitedAt: nextStatus === 'visited' ? Date.now() : undefined,
        },
      };
      const updated: SavedItinerary = {
        ...trip,
        locationProgress: nextProgress,
        visitedAttractionIds: Array.from(visitedSet),
        updatedAt: Date.now(),
      };
      await lokalStore.saveItinerary(updated);
      setGuestItineraries((prev) => prev.map((item) => (item.id === tripId ? updated : item)));
      showToast(nextStatus === 'visited' ? 'Marked as visited' : 'Marked as not visited');
      return { ok: true };
    },
    [isAuthenticated, user, isOnline, guestItineraries, showToast, refreshCloudTrips],
  );

  /** Explicitly import selected guest IndexedDB trips into authenticated Supabase account */
  const importGuestTrips = useCallback(
    async (legacyIds: string[]): Promise<GuestImportItemResult[]> => {
      if (!isAuthenticated || !user) return [];
      const targets = guestItineraries.filter((t) => legacyIds.includes(t.id));
      const results: GuestImportItemResult[] = [];
      for (const trip of targets) {
        const res = await importGuestTripToCloud(user.id, trip);
        results.push(res);
      }
      await refreshCloudTrips();
      const succeeded = results.filter((r) => r.status !== 'failed').length;
      if (succeeded > 0) {
        showToast(`Verified ${succeeded} of ${results.length} imported trip(s)`);
      }
      return results;
    },
    [isAuthenticated, user, guestItineraries, refreshCloudTrips, showToast],
  );

  /** Optional user-approved removal of ONLY verified imported guest trips from IndexedDB */
  const removeImportedGuestTripsLocally = useCallback(
    async (verifiedLegacyIds: string[]) => {
      if (!isAuthenticated || !user) return;
      const cloudLegacySet = new Set(
        cloudItineraries.map((c) => c.legacyId).filter((id): id is string => Boolean(id)),
      );
      const safeToRemove = verifiedLegacyIds.filter(
        (legacyId) =>
          cloudLegacySet.has(legacyId) ||
          Boolean(migrationManifest.getEntry(user.id, legacyId)?.verifiedTripId),
      );
      for (const legacyId of safeToRemove) {
        await lokalStore.deleteItinerary(legacyId);
      }
      if (safeToRemove.length > 0) {
        setGuestItineraries((prev) => prev.filter((t) => !safeToRemove.includes(t.id)));
        showToast(`Cleared ${safeToRemove.length} verified local copy(s)`);
      }
    },
    [isAuthenticated, user, cloudItineraries, showToast],
  );

  /** Mark tutorial as dismissed */
  const dismissTutorial = useCallback(
    (tutorialId: string) => {
      setTutorialDismissalState((prev) => {
        if (prev.dismissedTutorials.includes(tutorialId)) return prev;
        const next: TutorialDismissalState = {
          dismissedTutorials: [...prev.dismissedTutorials, tutorialId],
        };
        uiPrefs.setItem('tutorial_dismissals', JSON.stringify(next));
        return next;
      });
    },
    [],
  );

  /** Reset a specific tutorial so it can be shown again */
  const resetTutorial = useCallback((tutorialId: string) => {
    setTutorialDismissalState((prev) => {
      const next: TutorialDismissalState = {
        dismissedTutorials: prev.dismissedTutorials.filter((t) => t !== tutorialId),
      };
      uiPrefs.setItem('tutorial_dismissals', JSON.stringify(next));
      return next;
    });
  }, []);

  const loadItineraryIntoDraft = useCallback(
    async (itinerary: SavedItinerary) => {
      const existing = sessions[itinerary.destinationId] ?? createEmptySession(itinerary.destinationId, preferences);
      const mergedSaved = Array.from(
        new Set([...existing.savedAttractionIds, ...itinerary.shortlistedAttractionIds]),
      );
      const updated: DestinationSession = {
        ...existing,
        savedAttractionIds: mergedSaved,
        draft: {
          destinationId: itinerary.destinationId,
          arrivalDate: itinerary.arrivalDate,
          departureDate: itinerary.departureDate,
          durationDays: itinerary.durationDays,
          travellers: itinerary.travellers,
          accommodation: itinerary.accommodation ?? '',
          transportMode: itinerary.transportMode,
          pace: itinerary.pace,
        },
        activeItineraryDays: itinerary.days,
        updatedAt: Date.now(),
      };
      setActiveDestinationIdState(itinerary.destinationId);
      uiPrefs.setItem('active_destination', itinerary.destinationId);
      await persistSession(updated);
    },
    [sessions, preferences, persistSession],
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const updated: UserPreferences = {
        ...localPreferences,
        ...patch,
        displayName:
          patch.displayName !== undefined
            ? sanitizeUserText(patch.displayName, 40) || 'Traveler'
            : localPreferences.displayName,
        email:
          patch.email !== undefined
            ? sanitizeUserText(patch.email, 80)
            : localPreferences.email,
        homeAddress:
          patch.homeAddress !== undefined
            ? sanitizeUserText(patch.homeAddress, 120)
            : localPreferences.homeAddress,
        avatarDataUrl:
          patch.avatarDataUrl !== undefined
            ? patch.avatarDataUrl.startsWith('data:image/')
              ? patch.avatarDataUrl
              : undefined
            : localPreferences.avatarDataUrl,
        homeCity:
          patch.homeCity !== undefined
            ? sanitizeUserText(patch.homeCity, 50)
            : localPreferences.homeCity,
      };
      setLocalPreferences(updated);
      await lokalStore.savePreferences(updated);
    },
    [localPreferences],
  );

  const clearAllData = useCallback(async () => {
    await lokalStore.clearAllLocalData();
    setSessions({});
    setGuestItineraries([]);
    setLocalPreferences({
      displayName: 'Traveler',
      homeCity: 'Delhi NCR',
      defaultPace: 'Balanced',
      defaultTravellers: 2,
    });
    setTutorialDismissalState({ dismissedTutorials: [] });
    uiPrefs.removeItem('tutorial_dismissals');
    showToast('Local data cleared');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        ready,
        isOnline,
        preferences,
        sessions,
        itineraries,
        guestItineraries,
        cloudSyncLoading,
        cloudSyncError,
        activeDestinationId,
        activeTrip,
        toastMessage,
        showToast,
        setActiveDestination,
        startNewTrip,
        updateActiveTrip,
        swipeActiveTripAttraction,
        undoActiveTripSwipe,
        resetActiveTripSkipped,
        generateActiveTripItinerary,
        updateActiveTripDays,
        saveActiveTripItinerary,
        getOrCreateSession,
        swipeAttraction,
        undoLastSwipe,
        toggleSavedAttraction,
        removeSavedAttraction,
        resetSkippedQueue,
        updateTripDraft,
        generateItineraryForDestination,
        updateActiveItineraryDays,
        saveItineraryFromDraft,
        updateSavedItinerary,
        deleteSavedItinerary,
        loadItineraryIntoDraft,
        updatePreferences,
        clearAllData,
        tutorialDismissalState,
        markTripStarted,
        markTripCompleted,
        markTripCancelled,
        toggleLocationVisited,
        refreshCloudTrips,
        importGuestTrips,
        removeImportedGuestTripsLocally,
        dismissTutorial,
        resetTutorial,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
