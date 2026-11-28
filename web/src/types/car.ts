export type AIVerdict = 'MUST_BUY' | 'GOOD_DEAL' | 'FAIR' | 'AVOID';

export interface CarListing {
  id: number;
  myauto_id: number;
  title: string;
  make: string;
  model: string;
  year: number;
  price_usd: number;
  previous_price_usd: number | null;
  price_dropped: boolean;
  customs_cleared: boolean;
  estimated_customs_usd: number;
  total_landed_price_usd: number;
  mileage_km: number;
  engine_volume_cc: number;
  fuel_type: string;
  transmission: string;
  location: string;
  vin: string | null;
  description: string;
  url: string;
  image_url: string | null;
  images: string[];
  seller_phone: string | null;
  ai_score: number;
  ai_verdict: AIVerdict;
  ai_summary_ka: string;
  ai_pros_ka: string[];
  ai_cons_ka: string[];
  ai_red_flags_ka: string[];
  is_favorite: boolean;
  is_ignored: boolean;
  notified_telegram: boolean;
  first_seen_at: string;
  last_seen_at: string;
}

export interface ScrapeRunInfo {
  id: number;
  finished_at: string;
  total_scanned: number;
  new_saved: number;
  price_drops_found: number;
  status: string;
}

export type SortOption =
  | 'ai_score_desc'
  | 'landed_price_asc'
  | 'mileage_asc'
  | 'year_desc'
  | 'newest';

export type ViewTab = 'all' | 'favorites' | 'price_drops' | 'ignored';
export type CustomsFilter = 'all' | 'cleared' | 'uncleared';

export interface FilterState {
  search: string;
  model: string;
  customs: CustomsFilter;
  maxLandedPrice: number;
  minAiScore: number;
  sortBy: SortOption;
  tab: ViewTab;
}
