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
  location_name: string;
  in_georgia: boolean;
  status?: string;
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

export type SettingsCustomsFilter = 'all' | 'cleared' | 'not_cleared';
export type SettingsLocationFilter = 'all' | 'georgia' | 'abroad';

export interface SearchSettings {
  id: number;
  min_price_usd: number;
  max_price_usd: number;
  stretch_budget_usd: number;
  min_year: number;
  max_year: number;
  max_mileage_km: number;
  customs_filter: SettingsCustomsFilter;
  location_filter: SettingsLocationFilter;
  regions: string[];
  makes: string[];
  fuel_types: string[];
  transmission_filter: string;
  target_models: string[];
  min_ai_score: number;
  updated_at?: string;
}

export type BillingPlanType = 'pro_monthly' | 'pro_yearly';
export type BillingRequestStatus = 'pending' | 'approved' | 'rejected';

export interface BillingRequest {
  id: number;
  user_id: string;
  user_email: string;
  plan_type: BillingPlanType;
  amount_gel: number;
  payment_note: string | null;
  status: BillingRequestStatus;
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export const ALL_TARGET_MODELS: string[] = [
  'Toyota Camry Hybrid',
  'Toyota Corolla Hybrid',
  'Honda Accord Hybrid',
  'Honda Insight',
  'Kia Niro Hybrid',
  'Hyundai Ioniq Hybrid',
  'Toyota Prius',
];

export const AVAILABLE_REGIONS: string[] = [
  'ყველა',
  'თბილისი',
  'რუსთავი',
  'ბათუმი',
  'ქუთაისი',
  'გორი',
  'თელავი',
  'ზუგდიდი',
  'ფოთი',
  'სხვა',
];

export const DEFAULT_SEARCH_SETTINGS: SearchSettings = {
  id: 1,
  min_price_usd: 0,
  max_price_usd: 11000,
  stretch_budget_usd: 11500,
  min_year: 2014,
  max_year: 2026,
  max_mileage_km: 200000,
  customs_filter: 'all',
  location_filter: 'all',
  regions: ['ყველა'],
  makes: ['ყველა'],
  fuel_types: ['ყველა'],
  transmission_filter: 'all',
  target_models: [...ALL_TARGET_MODELS],
  min_ai_score: 7.0,
};

export type SortOption =
  | 'ai_score_desc'
  | 'landed_price_asc'
  | 'mileage_asc'
  | 'year_desc'
  | 'newest';

export type ViewTab = 'all' | 'favorites' | 'price_drops' | 'ignored';
export type CustomsFilter = 'all' | 'cleared' | 'uncleared';

export type UserRole = 'user' | 'admin';
export type SubscriptionPlan = 'free' | 'pro';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  plan: SubscriptionPlan;
  pro_expires_at: string | null;
  telegram_chat_id: string | null;
  telegram_enabled: boolean;
  created_at: string;
}

export function isProActive(profile: UserProfile | null): boolean {
  if (!profile) return false;
  if (profile.role === 'admin') return true;
  if (profile.plan !== 'pro') return false;
  if (!profile.pro_expires_at) return true;
  return new Date(profile.pro_expires_at).getTime() > Date.now();
}

export interface FilterState {
  search: string;
  model: string;
  customs: CustomsFilter;
  maxLandedPrice: number;
  minAiScore: number;
  sortBy: SortOption;
  tab: ViewTab;
}
