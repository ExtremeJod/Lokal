import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  ActiveTrip,
  DestinationSession,
  SavedItinerary,
  TripDraft,
  UserPreferences,
} from '../types/travel';
import { getDefaultTripDates } from '../utils/dates';
import { safeId } from '../utils/sanitize';

interface LokalDBSchema extends DBSchema {
  sessions: {
    key: string;
    value: DestinationSession;
  };
  itineraries: {
    key: string;
    value: SavedItinerary;
    indexes: {
      'by-state': string;
      'by-destination': string;
      'by-updated': number;
    };
  };
  preferences: {
    key: string;
    value: { id: string; data: UserPreferences };
  };
}

const DB_NAME = 'lokal-travel-db';
const DB_VERSION = 1;
const PREFS_KEY = 'default';
const ACTIVE_TRIP_KEY = 'active_trip';

const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: 'Traveler',
  homeCity: 'Delhi NCR',
  defaultPace: 'Balanced',
  defaultTravellers: 2,
};

let dbPromise: Promise<IDBPDatabase<LokalDBSchema> | null> | null = null;
const memoryFallback = {
  sessions: new Map<string, DestinationSession>(),
  itineraries: new Map<string, SavedItinerary>(),
  preferences: DEFAULT_PREFERENCES,
  activeTrip: null as ActiveTrip | null,
};

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

async function getDb(): Promise<IDBPDatabase<LokalDBSchema> | null> {
  if (!hasIndexedDB()) return null;
  if (!dbPromise) {
    dbPromise = openDB<LokalDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          db.createObjectStore('sessions', { keyPath: 'destinationId' });
        }
        if (!db.objectStoreNames.contains('itineraries')) {
          const store = db.createObjectStore('itineraries', { keyPath: 'id' });
          store.createIndex('by-state', 'stateId');
          store.createIndex('by-destination', 'destinationId');
          store.createIndex('by-updated', 'updatedAt');
        }
        if (!db.objectStoreNames.contains('preferences')) {
          db.createObjectStore('preferences', { keyPath: 'id' });
        }
      },
    }).catch(() => {
      dbPromise = null;
      return null;
    });
  }
  return dbPromise;
}

export function createEmptyActiveTrip(preferences?: Partial<UserPreferences>): ActiveTrip {
  const { arrivalDate, departureDate, durationDays } = getDefaultTripDates(3);
  return {
    id: safeId('active'),
    startingLocation: '',
    destinationId: '',
    arrivalDate,
    departureDate,
    durationDays,
    travellers: preferences?.defaultTravellers ?? 2,
    accommodation: '',
    transportMode: 'Car',
    pace: preferences?.defaultPace ?? 'Balanced',
    savedAttractionIds: [],
    skippedAttractionIds: [],
    swipeHistory: [],
    days: [],
    updatedAt: Date.now(),
  };
}

export function createEmptyDraft(
  destinationId: string,
  preferences?: Partial<UserPreferences>,
): TripDraft {
  const { arrivalDate, departureDate, durationDays } = getDefaultTripDates(3);
  return {
    startingLocation: '',
    destinationId,
    arrivalDate,
    departureDate,
    durationDays,
    travellers: preferences?.defaultTravellers ?? 2,
    accommodation: '',
    transportMode: 'Car',
    pace: preferences?.defaultPace ?? 'Balanced',
  };
}

export function createEmptySession(
  destinationId: string,
  preferences?: Partial<UserPreferences>,
): DestinationSession {
  return {
    destinationId,
    savedAttractionIds: [],
    skippedAttractionIds: [],
    swipeHistory: [],
    draft: createEmptyDraft(destinationId, preferences),
    updatedAt: Date.now(),
  };
}

export const lokalStore = {
  async getPreferences(): Promise<UserPreferences> {
    const db = await getDb();
    if (!db) return { ...memoryFallback.preferences };
    const record = await db.get('preferences', PREFS_KEY);
    return record?.data ? { ...DEFAULT_PREFERENCES, ...record.data } : { ...DEFAULT_PREFERENCES };
  },

  async savePreferences(prefs: UserPreferences): Promise<void> {
    memoryFallback.preferences = { ...prefs };
    const db = await getDb();
    if (!db) return;
    await db.put('preferences', { id: PREFS_KEY, data: prefs });
  },

  async getActiveTrip(): Promise<ActiveTrip | null> {
    const db = await getDb();
    if (!db) return memoryFallback.activeTrip;
    const record = await db.get('preferences', ACTIVE_TRIP_KEY);
    return (record?.data as unknown as ActiveTrip) ?? null;
  },

  async saveActiveTrip(trip: ActiveTrip): Promise<void> {
    const updated: ActiveTrip = { ...trip, updatedAt: Date.now() };
    memoryFallback.activeTrip = updated;
    const db = await getDb();
    if (!db) return;
    await db.put('preferences', {
      id: ACTIVE_TRIP_KEY,
      data: updated as unknown as UserPreferences,
    });
  },

  async getSession(destinationId: string): Promise<DestinationSession | undefined> {
    const db = await getDb();
    if (!db) return memoryFallback.sessions.get(destinationId);
    return db.get('sessions', destinationId);
  },

  async getAllSessions(): Promise<DestinationSession[]> {
    const db = await getDb();
    if (!db) return Array.from(memoryFallback.sessions.values());
    return db.getAll('sessions');
  },

  async saveSession(session: DestinationSession): Promise<void> {
    const updated: DestinationSession = { ...session, updatedAt: Date.now() };
    memoryFallback.sessions.set(updated.destinationId, updated);
    const db = await getDb();
    if (!db) return;
    await db.put('sessions', updated);
  },

  async getAllItineraries(): Promise<SavedItinerary[]> {
    const db = await getDb();
    const list = db
      ? await db.getAll('itineraries')
      : Array.from(memoryFallback.itineraries.values());
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async getItinerary(id: string): Promise<SavedItinerary | undefined> {
    const db = await getDb();
    if (!db) return memoryFallback.itineraries.get(id);
    return db.get('itineraries', id);
  },

  async saveItinerary(itinerary: SavedItinerary): Promise<void> {
    const updated: SavedItinerary = { ...itinerary, updatedAt: Date.now() };
    memoryFallback.itineraries.set(updated.id, updated);
    const db = await getDb();
    if (!db) return;
    await db.put('itineraries', updated);
  },

  async deleteItinerary(id: string): Promise<void> {
    memoryFallback.itineraries.delete(id);
    const db = await getDb();
    if (!db) return;
    await db.delete('itineraries', id);
  },

  async clearAllLocalData(): Promise<void> {
    memoryFallback.sessions.clear();
    memoryFallback.itineraries.clear();
    memoryFallback.preferences = { ...DEFAULT_PREFERENCES };
    const db = await getDb();
    if (!db) return;
    const tx = db.transaction(['sessions', 'itineraries', 'preferences'], 'readwrite');
    await Promise.all([
      tx.objectStore('sessions').clear(),
      tx.objectStore('itineraries').clear(),
      tx.objectStore('preferences').clear(),
      tx.done,
    ]);
  },
};

/**
 * Tiny UI-only preferences kept in localStorage (no large structured data).
 */
export const uiPrefs = {
  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(`lokal_ui_${key}`);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(`lokal_ui_${key}`, value);
    } catch {
      // Ignore quota / privacy mode errors
    }
  },
  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(`lokal_ui_${key}`);
    } catch {
      // Ignore errors
    }
  },
};
