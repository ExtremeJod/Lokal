import type { Attraction, Destination, IndianSeason } from '../types/travel';

export function getSeasonForDate(date = new Date()): {
  season: IndianSeason;
  monthName: string;
  summary: string;
} {
  const month = date.getMonth(); // 0 = Jan .. 11 = Dec
  const monthName = date.toLocaleString('en-IN', { month: 'long' });

  if (month === 11 || month <= 1) {
    return {
      season: 'Winter',
      monthName,
      summary:
        'Crisp mornings and clear skies suit heritage cities, desert forts, coastal coves, and riverbank ghats.',
    };
  }
  if (month >= 2 && month <= 5) {
    return {
      season: 'Summer',
      monthName,
      summary:
        'Cooler Himalayan hill stations, cedar trails, and breezy lakeside evenings are most comfortable.',
    };
  }
  if (month >= 6 && month <= 8) {
    return {
      season: 'Monsoon',
      monthName,
      summary:
        'Lush green hills, monsoon palaces, and lakeside towns shine—avoiding high mountain passes with rain closures.',
    };
  }
  return {
    season: 'Autumn',
    monthName,
    summary:
      'Post-monsoon clarity opens up valleys, stepwells, wildlife reserves, and heritage walks across India.',
  };
}

export function scoreDestinationForSeason(
  dest: Destination,
  season: IndianSeason,
): number {
  let score = 0;
  if (dest.suitableSeasons.includes(season)) score += 10;
  if (dest.featured) score += 3;
  if (dest.popular) score += 2;
  if (season === 'Monsoon' && dest.monsoonAdvisory) score -= 4;
  return score;
}

export function getSeasonalDestinations(
  destinations: Destination[],
  date = new Date(),
): Destination[] {
  const { season } = getSeasonForDate(date);
  return [...destinations].sort(
    (a, b) => scoreDestinationForSeason(b, season) - scoreDestinationForSeason(a, season),
  );
}

export function isAttractionSuitableForSeason(
  attraction: Attraction,
  season: IndianSeason,
): boolean {
  if (attraction.bestSeasons && attraction.bestSeasons.length > 0) {
    return attraction.bestSeasons.includes(season);
  }
  return true;
}

export function sortAttractionsBySeasonAndPopularity(
  attractions: Attraction[],
  date = new Date(),
): Attraction[] {
  const { season } = getSeasonForDate(date);
  return [...attractions].sort((a, b) => {
    const aFit = isAttractionSuitableForSeason(a, season) ? 1 : 0;
    const bFit = isAttractionSuitableForSeason(b, season) ? 1 : 0;
    if (aFit !== bFit) return bFit - aFit;
    return a.popularityRank - b.popularityRank;
  });
}
