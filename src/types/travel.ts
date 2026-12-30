export type AttractionCategory =
  | 'Historical'
  | 'Nature'
  | 'Adventure'
  | 'Food'
  | 'Culture'
  | 'Shopping'
  | 'Hidden Gems';

export type TravelPace = 'Relaxed' | 'Balanced' | 'Packed';

export type TransportMode =
  | 'Car'
  | 'Bike'
  | 'Public Transport'
  | 'Walking'
  | 'Other'
  | 'Cab / Private Car'
  | 'Auto-rickshaw & Walking'
  | 'Self-drive / Scooter'
  | 'Public Transit';

export type TimeOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Anytime';

export type RegionType = 'State' | 'Union Territory';

export type IndianSeason = 'Winter' | 'Summer' | 'Monsoon' | 'Autumn';

export interface RegionInfo {
  id: string;
  name: string;
  type: RegionType;
}

export interface Destination {
  id: string;
  name: string;
  stateId: string;
  stateName: string;
  regionType: RegionType;
  tagline: string;
  description: string;
  coverImage: string;
  recommendedDays: string;
  bestSeason: string;
  suitableSeasons: IndianSeason[];
  monsoonAdvisory?: string;
  highlights: string[];
  featured?: boolean;
  popular?: boolean;
  coordinates: {
    lat: number;
    lng: number;
  };
  sampleNotice: string;
}

export interface Attraction {
  id: string;
  destinationId: string;
  name: string;
  description: string;
  category: AttractionCategory;
  area: string;
  zone: string;
  estimatedDurationMinutes: number;
  suggestedTime: TimeOfDay;
  entryFee?: string;
  feeVerified?: boolean;
  openingTime?: string;
  closingTime?: string;
  weeklyClosedOn?: string;
  contactNumber?: string;
  enquiryHours?: string;
  address?: string;
  bestSeasons?: IndianSeason[];
  seasonalNote?: string;
  popularityRank: number;
  image?: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  tip?: string;
}

export interface SwipeRecord {
  attractionId: string;
  destinationId: string;
  action: 'like' | 'skip';
  timestamp: number;
}

export interface TripDraft {
  startingLocation?: string;
  destinationId: string;
  arrivalDate: string; // ISO YYYY-MM-DD
  departureDate: string; // ISO YYYY-MM-DD
  durationDays: number;
  travellers: number;
  accommodation?: string;
  transportMode: TransportMode;
  pace: TravelPace;
}

export interface ActiveTrip {
  id: string;
  startingLocation: string;
  destinationId: string; // Empty string until user explicitly selects a destination
  arrivalDate: string;
  departureDate: string;
  durationDays: number;
  travellers: number;
  accommodation?: string;
  transportMode: TransportMode;
  pace: TravelPace;
  savedAttractionIds: string[];
  skippedAttractionIds: string[];
  swipeHistory: SwipeRecord[];
  days: ItineraryDay[];
  updatedAt: number;
}

export interface ScheduledStop {
  id: string;
  attractionId: string;
  startTimeEstimate: string; // e.g. "09:30"
  durationMinutes: number;
  travelTimeFromPrevMinutes?: number;
  notes?: string;
}

export interface ItineraryDay {
  dayNumber: number;
  date: string; // ISO YYYY-MM-DD
  themeZone: string;
  stops: ScheduledStop[];
  mealBreaks: {
    lunchEstimate: string;
    dinnerEstimate?: string;
  };
}

export type TripStatus = 'planning' | 'finalized' | 'upcoming' | 'in_progress' | 'completed';

export interface SavedItinerary {
  id: string;
  name: string;
  startingLocation?: string;
  stateId: string;
  stateName: string;
  regionType: RegionType;
  destinationId: string;
  destinationName: string;
  arrivalDate: string;
  departureDate: string;
  durationDays: number;
  travellers: number;
  accommodation?: string;
  transportMode: TransportMode;
  pace: TravelPace;
  /** IDs of all attractions shortlisted when this itinerary was saved */
  shortlistedAttractionIds: string[];
  /** Day-by-day scheduled stops */
  days: ItineraryDay[];
  createdAt: number;
  updatedAt: number;
  /** Attraction IDs actually visited during the trip (populated when marked completed) */
  visitedAttractionIds?: string[];
  /** Trip lifecycle status */
  status: TripStatus;
  /** When the trip was marked as started/in-progress */
  startedAt?: number;
  /** When the trip was marked as completed */
  completedAt?: number;
  isSampleEstimate: boolean;
}

export interface TutorialDismissalState {
  dismissedTutorials: string[];
}

export interface DestinationSession {
  destinationId: string;
  savedAttractionIds: string[];
  skippedAttractionIds: string[];
  swipeHistory: SwipeRecord[];
  draft: TripDraft;
  activeItineraryDays?: ItineraryDay[];
  updatedAt: number;
}

export interface UserPreferences {
  displayName: string;
  email?: string;
  homeAddress?: string;
  avatarDataUrl?: string;
  homeCity: string;
  defaultPace: TravelPace;
  defaultTravellers: number;
  installBannerDismissedAt?: number;
  iosHintDismissedAt?: number;
  activeDestinationId?: string;
}

export const DEFAULT_CARD_LIMIT = 60;
