export interface MigrationManifestEntry {
  legacyId: string;
  migrationUuid: string;
  userId: string;
  verifiedTripId?: string;
  verifiedAt?: string;
}

const STORAGE_KEY = 'lokal_migration_manifest_v1';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readAllEntries(): Record<string, MigrationManifestEntry> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, MigrationManifestEntry>;
  } catch {
    return {};
  }
}

function writeAllEntries(map: Record<string, MigrationManifestEntry>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota/privacy-mode errors; DB uniqueness still protects idempotency
  }
}

function entryKey(userId: string, legacyId: string): string {
  return `${userId}::${legacyId}`;
}

export const migrationManifest = {
  /**
   * Returns a stable per-(userId, legacyId) migration UUID, creating and persisting
   * it BEFORE any network call so retries always reuse the exact same UUID.
   */
  getOrCreate(userId: string, legacyId: string): MigrationManifestEntry {
    const map = readAllEntries();
    const key = entryKey(userId, legacyId);
    const existing = map[key];
    if (existing && existing.migrationUuid) {
      return existing;
    }
    const created: MigrationManifestEntry = {
      legacyId,
      migrationUuid: generateUuidV4(),
      userId,
    };
    map[key] = created;
    writeAllEntries(map);
    return created;
  },

  markVerified(userId: string, legacyId: string, verifiedTripId: string): MigrationManifestEntry {
    const map = readAllEntries();
    const key = entryKey(userId, legacyId);
    const base = map[key] ?? this.getOrCreate(userId, legacyId);
    const updated: MigrationManifestEntry = {
      ...base,
      verifiedTripId,
      verifiedAt: new Date().toISOString(),
    };
    map[key] = updated;
    writeAllEntries(map);
    return updated;
  },

  getEntry(userId: string, legacyId: string): MigrationManifestEntry | null {
    const map = readAllEntries();
    return map[entryKey(userId, legacyId)] ?? null;
  },

  removeEntry(userId: string, legacyId: string): void {
    const map = readAllEntries();
    delete map[entryKey(userId, legacyId)];
    writeAllEntries(map);
  },
};
