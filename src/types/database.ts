import type {
  AttractionCategory,
  IndianSeason,
  RegionType,
  TimeOfDay,
  TransportMode,
  TravelPace,
} from './travel';

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type CloudTripStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
export type LegacyTripStatus = 'planning' | 'finalized' | 'upcoming' | 'in_progress' | 'completed';
export type LocationVisitStatus = 'pending' | 'visited';
export type PreferredBudget = 'budget' | 'moderate' | 'comfort' | 'luxury';
export type GroupPreference = 'solo' | 'couple' | 'family' | 'friends' | 'group';

export interface AdditionalPreferencesJson {
  dietaryNeeds?: string;
  accessibilityNotes?: string;
  accommodationStyle?: string;
  preferredStartTime?: string;
  languagePreferences?: string[];
  customNotes?: string;
  [key: string]: Json | undefined;
}

export interface TripReviewJson {
  rating?: 1 | 2 | 3 | 4 | 5;
  summary?: string;
  highlights?: string[];
  wouldRevisit?: boolean;
  tipsForOthers?: string;
  submittedAt?: string;
  [key: string]: Json | undefined;
}

export interface MealBreaksJson {
  lunchEstimate?: string;
  dinnerEstimate?: string;
  [key: string]: Json | undefined;
}

export interface AttractionMetadataJson {
  suggestedTime?: TimeOfDay;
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
  popularityRank?: number;
  tip?: string;
  missingFromCatalog?: boolean;
  legacyVisitedWithoutTimestamp?: boolean;
  [key: string]: Json | undefined;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          full_name: string;
          avatar_url: string | null;
          bio: string;
          phone_number: string | null;
          home_city: string | null;
          home_address: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          full_name?: string;
          avatar_url?: string | null;
          bio?: string;
          phone_number?: string | null;
          home_city?: string | null;
          home_address?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          username?: string;
          full_name?: string;
          avatar_url?: string | null;
          bio?: string;
          phone_number?: string | null;
          home_city?: string | null;
          home_address?: string | null;
        };
        Relationships: [];
      };
      travel_preferences: {
        Row: {
          id: string;
          user_id: string;
          preferred_transport: TransportMode | null;
          travel_style: string | null;
          preferred_budget: PreferredBudget | null;
          interests: string[];
          preferred_destinations: string[];
          group_preference: GroupPreference | null;
          default_pace: TravelPace;
          default_travellers: number;
          additional_preferences: AdditionalPreferencesJson;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          preferred_transport?: TransportMode | null;
          travel_style?: string | null;
          preferred_budget?: PreferredBudget | null;
          interests?: string[];
          preferred_destinations?: string[];
          group_preference?: GroupPreference | null;
          default_pace?: TravelPace;
          default_travellers?: number;
          additional_preferences?: AdditionalPreferencesJson;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          preferred_transport?: TransportMode | null;
          travel_style?: string | null;
          preferred_budget?: PreferredBudget | null;
          interests?: string[];
          preferred_destinations?: string[];
          group_preference?: GroupPreference | null;
          default_pace?: TravelPace;
          default_travellers?: number;
          additional_preferences?: AdditionalPreferencesJson;
        };
        Relationships: [];
      };
      trips: {
        Row: {
          id: string;
          user_id: string;
          legacy_id: string | null;
          migration_uuid: string | null;
          title: string;
          start_location: string | null;
          state_id: string;
          state_name: string;
          region_type: RegionType;
          destination_id: string;
          destination_name: string;
          start_date: string;
          end_date: string;
          duration_days: number;
          travellers: number;
          accommodation: string | null;
          transport_mode: TransportMode;
          travel_pace: TravelPace;
          status: CloudTripStatus;
          legacy_status: LegacyTripStatus | null;
          is_sample_estimate: boolean;
          actual_start_at: string | null;
          completed_at: string | null;
          cancelled_at: string | null;
          cancellation_reason: string | null;
          trip_review: TripReviewJson;
          legacy_created_at: string | null;
          legacy_updated_at: string | null;
          imported_at: string | null;
          migration_verified_at: string | null;
          migration_checksum: string | null;
          version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          start_location?: string | null;
          state_id: string;
          state_name: string;
          region_type: RegionType;
          destination_id: string;
          destination_name: string;
          start_date: string;
          end_date: string;
          duration_days: number;
          travellers?: number;
          accommodation?: string | null;
          transport_mode: TransportMode;
          travel_pace?: TravelPace;
          status?: 'upcoming';
          is_sample_estimate?: boolean;
        };
        Update: {
          title?: string;
          start_location?: string | null;
          state_id?: string;
          state_name?: string;
          region_type?: RegionType;
          destination_id?: string;
          destination_name?: string;
          start_date?: string;
          end_date?: string;
          duration_days?: number;
          travellers?: number;
          accommodation?: string | null;
          transport_mode?: TransportMode;
          travel_pace?: TravelPace;
          is_sample_estimate?: boolean;
        };
        Relationships: [];
      };
      itinerary_days: {
        Row: {
          id: string;
          trip_id: string;
          user_id: string;
          day_number: number;
          day_date: string;
          theme_zone: string;
          title: string | null;
          meal_breaks: MealBreaksJson;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          trip_id: string;
          user_id: string;
          day_number: number;
          day_date: string;
          theme_zone?: string;
          title?: string | null;
          meal_breaks?: MealBreaksJson;
        };
        Update: {
          day_number?: number;
          day_date?: string;
          theme_zone?: string;
          title?: string | null;
          meal_breaks?: MealBreaksJson;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_itinerary_days_trip_owner';
            columns: ['trip_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      itinerary_locations: {
        Row: {
          id: string;
          trip_id: string;
          itinerary_day_id: string | null;
          user_id: string;
          legacy_stop_id: string | null;
          attraction_id: string | null;
          location_name: string;
          description: string | null;
          category: AttractionCategory | null;
          area: string | null;
          zone: string | null;
          image_url: string | null;
          latitude: number | null;
          longitude: number | null;
          start_time_estimate: string | null;
          duration_minutes: number | null;
          travel_time_from_prev_minutes: number | null;
          notes: string | null;
          sequence_order: number;
          is_shortlisted: boolean;
          status: LocationVisitStatus;
          visited_at: string | null;
          attraction_metadata: AttractionMetadataJson;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          trip_id: string;
          itinerary_day_id?: string | null;
          user_id: string;
          attraction_id?: string | null;
          location_name: string;
          description?: string | null;
          category?: AttractionCategory | null;
          area?: string | null;
          zone?: string | null;
          image_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          start_time_estimate?: string | null;
          duration_minutes?: number | null;
          travel_time_from_prev_minutes?: number | null;
          notes?: string | null;
          sequence_order?: number;
          is_shortlisted?: boolean;
          status?: LocationVisitStatus;
          visited_at?: string | null;
          attraction_metadata?: AttractionMetadataJson;
        };
        Update: {
          itinerary_day_id?: string | null;
          location_name?: string;
          description?: string | null;
          category?: AttractionCategory | null;
          area?: string | null;
          zone?: string | null;
          image_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          start_time_estimate?: string | null;
          duration_minutes?: number | null;
          travel_time_from_prev_minutes?: number | null;
          notes?: string | null;
          sequence_order?: number;
          is_shortlisted?: boolean;
          status?: LocationVisitStatus;
          visited_at?: string | null;
          attraction_metadata?: AttractionMetadataJson;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_itinerary_locations_trip_owner';
            columns: ['trip_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'fk_itinerary_locations_day_trip_owner';
            columns: ['itinerary_day_id', 'trip_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'itinerary_days';
            referencedColumns: ['id', 'trip_id', 'user_id'];
          },
        ];
      };
      trip_status_history: {
        Row: {
          id: string;
          trip_id: string;
          user_id: string;
          previous_status: CloudTripStatus | null;
          new_status: CloudTripStatus;
          changed_at: string;
          reason: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'fk_trip_status_history_trip_owner';
            columns: ['trip_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'trips';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      transition_trip_status: {
        Args: {
          p_trip_id: string;
          p_new_status: CloudTripStatus;
          p_reason?: string | null;
          p_review?: TripReviewJson | null;
        };
        Returns: Database['public']['Tables']['trips']['Row'];
      };
      import_legacy_trip: {
        Args: {
          p_payload: Json;
        };
        Returns: Json;
      };
      create_cloud_trip: {
        Args: {
          p_payload: Json;
        };
        Returns: Json;
      };
      update_cloud_trip: {
        Args: {
          p_trip_id: string;
          p_expected_version: number;
          p_payload: Json;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type TravelPreferencesRow = Database['public']['Tables']['travel_preferences']['Row'];
export type TripRow = Database['public']['Tables']['trips']['Row'];
export type ItineraryDayRow = Database['public']['Tables']['itinerary_days']['Row'];
export type ItineraryLocationRow = Database['public']['Tables']['itinerary_locations']['Row'];
export type TripStatusHistoryRow = Database['public']['Tables']['trip_status_history']['Row'];
