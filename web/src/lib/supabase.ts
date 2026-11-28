import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { CarListing, ScrapeRunInfo } from '../types/car';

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

  return (data || []).map((row) => ({
    ...row,
    ai_score: Number(row.ai_score ?? 0),
    images: Array.isArray(row.images) ? row.images : [],
    ai_pros_ka: Array.isArray(row.ai_pros_ka) ? row.ai_pros_ka : [],
    ai_cons_ka: Array.isArray(row.ai_cons_ka) ? row.ai_cons_ka : [],
    ai_red_flags_ka: Array.isArray(row.ai_red_flags_ka) ? row.ai_red_flags_ka : [],
  })) as CarListing[];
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
  updates: Partial<Pick<CarListing, 'is_favorite' | 'is_ignored'>>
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
