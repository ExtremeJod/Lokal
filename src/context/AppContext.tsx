import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  DestinationSession,
  ItineraryDay,
  SavedItinerary,
  TripDraft,
  UserPreferences,
} from '../types/travel';
import {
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
import { computeDepartureFromDuration, computeDurationDays, generateDateSequence } from '../utils/dates';
import { safeId, sanitizeUserText } from '../utils/sanitize';

interface AppContextValue {
  ready: boolean;
  isOnline: boolean;
  preferences: UserPreferences;
  sessions: Record<string, DestinationSession>;
  itineraries: SavedItinerary[];
  activeDestinationId: string;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  setActiveDestination: (destinationId: string) => void;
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
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [preferences, setPreferences] = useState<UserPreferences>({
    displayName: 'Traveler',
    homeCity: 'Delhi NCR',
    defaultPace: 'Balanced',
    defaultTravellers: 2,
  });
  const [sessions, setSessions] = useState<Record<string, DestinationSession>>({});
  const [itineraries, setItineraries] = useState<SavedItinerary[]>([]);
  const [activeDestinationId, setActiveDestinationIdState] = useState<string>('udaipur');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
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
      const [loadedPrefs, loadedSessions, loadedItineraries] = await Promise.all([
        lokalStore.getPreferences(),
        lokalStore.getAllSessions(),
        lokalStore.getAllItineraries(),
      ]);
      if (!active) return;

      const sessionMap: Record<string, DestinationSession> = {};
      for (const session of loadedSessions) {
        sessionMap[session.destinationId] = session;
      }

      const remembered = uiPrefs.getItem('active_destination') ?? loadedPrefs.activeDestinationId;
      const validDestination =
        remembered && getDestinationById(remembered) ? remembered : 'udaipur';

      setPreferences(loadedPrefs);
      setSessions(sessionMap);
      setItineraries(loadedItineraries);
      setActiveDestinationIdState(validDestination);
      setReady(true);
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const setActiveDestination = useCallback((destinationId: string) => {
    if (!getDestinationById(destinationId)) return;
    setActiveDestinationIdState(destinationId);
    uiPrefs.setItem('active_destination', destinationId);
  }, []);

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
      const newItinerary: SavedItinerary = {
        id: safeId('trip'),
        name: cleanName,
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
        createdAt: now,
        updatedAt: now,
        isSampleEstimate: true,
      };

      await lokalStore.saveItinerary(newItinerary);
      setItineraries((prev) => [newItinerary, ...prev]);
      showToast(`Saved "${cleanName}"`);
      return newItinerary;
    },
    [sessions, showToast],
  );

  const updateSavedItinerary = useCallback(
    async (itinerary: SavedItinerary) => {
      const updated: SavedItinerary = {
        ...itinerary,
        name: sanitizeUserText(itinerary.name, 70) || `${itinerary.destinationName} Trip`,
        accommodation: sanitizeUserText(itinerary.accommodation ?? '', 90),
        updatedAt: Date.now(),
      };
      await lokalStore.saveItinerary(updated);
      setItineraries((prev) =>
        [updated, ...prev.filter((item) => item.id !== updated.id)].sort(
          (a, b) => b.updatedAt - a.updatedAt,
        ),
      );
      showToast('Itinerary updated');
    },
    [showToast],
  );

  const deleteSavedItinerary = useCallback(
    async (id: string) => {
      await lokalStore.deleteItinerary(id);
      setItineraries((prev) => prev.filter((item) => item.id !== id));
      showToast('Itinerary deleted');
    },
    [showToast],
  );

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
        ...preferences,
        ...patch,
        displayName:
          patch.displayName !== undefined
            ? sanitizeUserText(patch.displayName, 40) || 'Traveler'
            : preferences.displayName,
        email:
          patch.email !== undefined
            ? sanitizeUserText(patch.email, 80)
            : preferences.email,
        homeAddress:
          patch.homeAddress !== undefined
            ? sanitizeUserText(patch.homeAddress, 120)
            : preferences.homeAddress,
        avatarDataUrl:
          patch.avatarDataUrl !== undefined
            ? patch.avatarDataUrl.startsWith('data:image/')
              ? patch.avatarDataUrl
              : undefined
            : preferences.avatarDataUrl,
        homeCity:
          patch.homeCity !== undefined
            ? sanitizeUserText(patch.homeCity, 50)
            : preferences.homeCity,
      };
      setPreferences(updated);
      await lokalStore.savePreferences(updated);
    },
    [preferences],
  );

  const clearAllData = useCallback(async () => {
    await lokalStore.clearAllLocalData();
    setSessions({});
    setItineraries([]);
    setPreferences({
      displayName: 'Traveler',
      homeCity: 'Delhi NCR',
      defaultPace: 'Balanced',
      defaultTravellers: 2,
    });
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
        activeDestinationId,
        toastMessage,
        showToast,
        setActiveDestination,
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
