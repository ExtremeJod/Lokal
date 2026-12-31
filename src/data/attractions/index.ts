import { DEFAULT_CARD_LIMIT, type Attraction, type AttractionCategory } from '../../types/travel';
import { sortAttractionsBySeasonAndPopularity } from '../../services/seasonalDiscovery';
import { RAJASTHAN_ATTRACTIONS } from './rajasthan';
import { HIMALAYA_ATTRACTIONS } from './himalaya';
import { NORTH_INDIA_ATTRACTIONS } from './north';
import { HERITAGE_COAST_ATTRACTIONS } from './heritageCoast';
import { ATTRACTION_PHOTOS } from './placePhotos';

export const ALL_ATTRACTIONS: Attraction[] = [
  ...RAJASTHAN_ATTRACTIONS,
  ...HIMALAYA_ATTRACTIONS,
  ...NORTH_INDIA_ATTRACTIONS,
  ...HERITAGE_COAST_ATTRACTIONS,
].map((attraction) => ({
  ...attraction,
  image: attraction.image ?? ATTRACTION_PHOTOS[attraction.id],
}));

const ATTRACTION_MAP = new Map<string, Attraction>(ALL_ATTRACTIONS.map((a) => [a.id, a]));

/**
 * Returns curated, deduplicated attractions for a destination sorted by popularity.
 * Enforces the strict default cap of 60 cards without padding obscure filler items.
 */
export function getAttractionsForDestination(
  destinationId: string,
  options?: { maxCards?: number; category?: AttractionCategory | 'All'; seasonal?: boolean },
): Attraction[] {
  const maxCards = Math.min(options?.maxCards ?? DEFAULT_CARD_LIMIT, DEFAULT_CARD_LIMIT);
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  const filtered = ALL_ATTRACTIONS.filter((item) => {
    if (item.destinationId !== destinationId) return false;
    if (options?.category && options.category !== 'All' && item.category !== options.category) {
      return false;
    }
    const normalizedName = item.name.trim().toLowerCase();
    if (seenIds.has(item.id) || seenNames.has(normalizedName)) return false;
    seenIds.add(item.id);
    seenNames.add(normalizedName);
    return true;
  });

  const sorted = options?.seasonal
    ? sortAttractionsBySeasonAndPopularity(filtered)
    : filtered.sort((a, b) => a.popularityRank - b.popularityRank);

  return sorted.slice(0, maxCards);
}

/**
 * Enforces the card limit and deduplication on any external/future attraction list.
 */
export function normalizeAttractionStack(
  attractions: Attraction[],
  limit = DEFAULT_CARD_LIMIT,
): Attraction[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: Attraction[] = [];

  for (const item of [...attractions].sort((a, b) => a.popularityRank - b.popularityRank)) {
    const normalizedName = item.name.trim().toLowerCase();
    if (seenIds.has(item.id) || seenNames.has(normalizedName)) continue;
    seenIds.add(item.id);
    seenNames.add(normalizedName);
    result.push(item);
    if (result.length >= limit) break;
  }

  return result;
}

export function getAttractionById(id: string): Attraction | undefined {
  return ATTRACTION_MAP.get(id);
}

export function getAttractionsByIds(ids: string[]): Attraction[] {
  const results: Attraction[] = [];
  for (const id of ids) {
    const found = ATTRACTION_MAP.get(id);
    if (found) results.push(found);
  }
  return results;
}

export const CATEGORY_LIST: AttractionCategory[] = [
  'Historical',
  'Nature',
  'Adventure',
  'Food',
  'Culture',
  'Shopping',
  'Hidden Gems',
];
