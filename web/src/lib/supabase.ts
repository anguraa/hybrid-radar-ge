import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  ALL_TARGET_MODELS,
  CarListing,
  DEFAULT_SEARCH_SETTINGS,
  ScrapeRunInfo,
  SearchSettings,
} from '../types/car';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('YOUR_PROJECT_ID') &&
    !supabaseAnonKey.includes('YOUR_ANON_PUBLIC_KEY')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

function fixMyAutoImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  return url.trim().replace('https://static.my.ge/', 'https://static.tnet.ge/');
}

export async function fetchCarsFromSupabase(): Promise<CarListing[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('cars')
    .select('*')
    .order('ai_score', { ascending: false })
    .order('total_landed_price_usd', { ascending: true })
    .limit(200);

  if (error) {
    throw new Error(`Supabase fetch error: ${error.message}`);
  }

  return (data || []).map((row) => {
    const locationName =
      (typeof row.location_name === 'string' && row.location_name.trim()) ||
      (typeof row.location === 'string' && row.location.trim()) ||
      'თბილისი';

    return {
      ...row,
      price_usd: Number(row.price_usd ?? 0),
      previous_price_usd:
        row.previous_price_usd != null ? Number(row.previous_price_usd) : null,
      estimated_customs_usd: Number(row.estimated_customs_usd ?? 0),
      total_landed_price_usd: Number(row.total_landed_price_usd ?? row.price_usd ?? 0),
      mileage_km: Number(row.mileage_km ?? 0),
      engine_volume_cc: Number(row.engine_volume_cc ?? 1800),
      location: locationName,
      location_name: locationName,
      in_georgia: row.in_georgia !== false,
      ai_score: Number(row.ai_score ?? 0),
      ai_summary_ka: typeof row.ai_summary_ka === 'string' ? row.ai_summary_ka : '',
      description: typeof row.description === 'string' ? row.description : '',
      is_favorite: Boolean(row.is_favorite),
      is_ignored: Boolean(row.is_ignored),
      price_dropped: Boolean(row.price_dropped),
      customs_cleared: Boolean(row.customs_cleared),
      image_url: fixMyAutoImageUrl(row.image_url),
      images: Array.isArray(row.images)
        ? row.images
            .map((u: unknown) => fixMyAutoImageUrl(u))
            .filter((u: string | null): u is string => Boolean(u))
        : [],
      ai_pros_ka: Array.isArray(row.ai_pros_ka) ? row.ai_pros_ka : [],
      ai_cons_ka: Array.isArray(row.ai_cons_ka) ? row.ai_cons_ka : [],
      ai_red_flags_ka: Array.isArray(row.ai_red_flags_ka) ? row.ai_red_flags_ka : [],
    };
  }) as CarListing[];
}

export async function fetchLatestScrapeRun(): Promise<ScrapeRunInfo | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('scrape_runs')
    .select('id, finished_at, total_scanned, new_saved, price_drops_found, status')
    .order('finished_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return null;
  return data as ScrapeRunInfo | null;
}

export async function updateCarFlags(
  myautoId: number,
  updates: Partial<Pick<CarListing, 'is_favorite' | 'is_ignored' | 'status'>>
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('cars')
    .update(updates)
    .eq('myauto_id', myautoId);

  if (error) {
    throw new Error(`Supabase update error: ${error.message}`);
  }
}

export async function fetchSearchSettings(): Promise<SearchSettings> {
  if (!supabase) return DEFAULT_SEARCH_SETTINGS;

  const { data, error } = await supabase
    .from('search_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_SEARCH_SETTINGS;
  }

  return {
    id: 1,
    min_price_usd: Number(data.min_price_usd ?? 0),
    max_price_usd: Number(data.max_price_usd ?? 11000),
    stretch_budget_usd: Number(data.stretch_budget_usd ?? 11500),
    min_year: Number(data.min_year ?? 2014),
    max_year: Number(data.max_year ?? 2026),
    max_mileage_km: Number(data.max_mileage_km ?? 200000),
    customs_filter:
      data.customs_filter === 'cleared' || data.customs_filter === 'not_cleared'
        ? data.customs_filter
        : 'all',
    location_filter:
      data.location_filter === 'georgia' || data.location_filter === 'abroad'
        ? data.location_filter
        : 'all',
    regions:
      Array.isArray(data.regions) && data.regions.length > 0 ? data.regions : ['ყველა'],
    target_models:
      Array.isArray(data.target_models) && data.target_models.length > 0
        ? data.target_models
        : [...ALL_TARGET_MODELS],
    min_ai_score: Number(data.min_ai_score ?? 7.0),
    updated_at: data.updated_at,
  };
}

export async function saveSearchSettings(settings: SearchSettings): Promise<SearchSettings> {
  if (!supabase) return settings;

  const payload = {
    id: 1,
    min_price_usd: settings.min_price_usd,
    max_price_usd: settings.max_price_usd,
    stretch_budget_usd: settings.stretch_budget_usd,
    min_year: settings.min_year,
    max_year: settings.max_year,
    max_mileage_km: settings.max_mileage_km,
    customs_filter: settings.customs_filter,
    location_filter: settings.location_filter,
    regions: settings.regions.length > 0 ? settings.regions : ['ყველა'],
    target_models: settings.target_models,
    min_ai_score: settings.min_ai_score,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('search_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`პარამეტრების შენახვა ვერ მოხერხდა: ${error.message}`);
  }

  return {
    ...payload,
    updated_at: data?.updated_at || payload.updated_at,
  };
}
