import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import {
  ALL_TARGET_MODELS,
  BillingPlanType,
  BillingRequest,
  CarListing,
  DEFAULT_SEARCH_SETTINGS,
  ScrapeRunInfo,
  SearchSettings,
  SubscriptionPlan,
  UserProfile,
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

function normalizeSettingsRow(data: Record<string, unknown> | null): SearchSettings {
  if (!data) return DEFAULT_SEARCH_SETTINGS;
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
      Array.isArray(data.regions) && data.regions.length > 0
        ? (data.regions as string[])
        : ['ყველა'],
    makes:
      Array.isArray(data.makes) && data.makes.length > 0
        ? (data.makes as string[])
        : ['ყველა'],
    fuel_types:
      Array.isArray(data.fuel_types) && data.fuel_types.length > 0
        ? (data.fuel_types as string[])
        : ['ყველა'],
    transmission_filter:
      typeof data.transmission_filter === 'string' && data.transmission_filter
        ? data.transmission_filter
        : 'all',
    target_models:
      Array.isArray(data.target_models) && data.target_models.length > 0
        ? (data.target_models as string[])
        : [...ALL_TARGET_MODELS],
    min_ai_score: Number(data.min_ai_score ?? 7.0),
    updated_at: typeof data.updated_at === 'string' ? data.updated_at : undefined,
  };
}

// =============================================================================
// AUTH & PROFILES
// =============================================================================

export async function signInWithEmail(email: string, password: string): Promise<User | null> {
  if (!supabase) throw new Error('Supabase არ არის კონფიგურირებული');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data.user;
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName: string
): Promise<{ user: User | null; needsEmailConfirm: boolean }> {
  if (!supabase) throw new Error('Supabase არ არის კონფიგურირებული');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: { full_name: fullName.trim() || email.split('@')[0] },
    },
  });
  if (error) throw new Error(error.message);
  return {
    user: data.user,
    needsEmailConfirm: Boolean(data.user && !data.session),
  };
}

export async function signOutUser(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export async function fetchMyProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as UserProfile;
}

export async function updateMyTelegram(
  userId: string,
  telegramChatId: string,
  telegramEnabled: boolean
): Promise<void> {
  if (!supabase) return;
  const cleaned = telegramChatId.trim() || null;
  const { error } = await supabase
    .from('profiles')
    .update({
      telegram_chat_id: cleaned,
      telegram_enabled: telegramEnabled,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (error) {
    throw new Error(`Telegram პარამეტრების შენახვა ვერ მოხერხდა: ${error.message}`);
  }
}

// =============================================================================
// ADMIN FUNCTIONS (RLS-protected — only works when profile.role === 'admin')
// =============================================================================

export async function fetchAllProfilesAdmin(): Promise<UserProfile[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) throw new Error(`მომხმარებლების ჩატვირთვა ვერ მოხერხდა: ${error.message}`);
  return (data || []) as UserProfile[];
}

export async function setUserPlanAdmin(
  targetUserId: string,
  plan: SubscriptionPlan,
  durationDays = 30
): Promise<void> {
  if (!supabase) return;
  const proExpiresAt =
    plan === 'pro'
      ? new Date(Date.now() + durationDays * 24 * 3600 * 1000).toISOString()
      : null;

  const { error } = await supabase
    .from('profiles')
    .update({
      plan,
      pro_expires_at: proExpiresAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', targetUserId);

  if (error) throw new Error(`პაკეტის შეცვლა ვერ მოხერხდა: ${error.message}`);
}

// =============================================================================
// CARS & PERSONAL ACTIONS
// =============================================================================

export async function fetchCarsFromSupabase(userId?: string | null): Promise<CarListing[]> {
  if (!supabase) return [];

  // Prefer server-side PRO-gated RPC (`get_cars_secure`) so Free/Guest users
  // never receive PRO AI analysis in raw network payloads.
  const rpcResult = await supabase.rpc('get_cars_secure', { p_limit: 200 });
  let rows: Record<string, unknown>[] = [];
  let usedSecureRpc = false;

  if (!rpcResult.error && Array.isArray(rpcResult.data)) {
    rows = rpcResult.data as Record<string, unknown>[];
    usedSecureRpc = true;
  } else {
    const { data, error } = await supabase
      .from('cars')
      .select('*')
      .order('ai_score', { ascending: false })
      .order('total_landed_price_usd', { ascending: true })
      .limit(200);

    if (error) {
      throw new Error(`Supabase fetch error: ${error.message}`);
    }
    rows = (data || []) as Record<string, unknown>[];
  }

  // Only fetch user_car_actions separately if fallback query was used
  const actionMap = new Map<number, { is_favorite: boolean; is_ignored: boolean }>();
  if (userId && !usedSecureRpc) {
    const { data: actions } = await supabase
      .from('user_car_actions')
      .select('myauto_id, is_favorite, is_ignored')
      .eq('user_id', userId);
    if (Array.isArray(actions)) {
      for (const a of actions) {
        actionMap.set(Number(a.myauto_id), {
          is_favorite: Boolean(a.is_favorite),
          is_ignored: Boolean(a.is_ignored),
        });
      }
    }
  }

  return rows.map((row) => {
    const locationName =
      (typeof row.location_name === 'string' && row.location_name.trim()) ||
      (typeof row.location === 'string' && row.location.trim()) ||
      'თბილისი';

    const myautoId = Number(row.myauto_id);
    const personal = actionMap.get(myautoId);

    return {
      ...row,
      myauto_id: myautoId,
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
      is_favorite: usedSecureRpc
        ? Boolean(row.is_favorite)
        : userId
          ? Boolean(personal?.is_favorite)
          : Boolean(row.is_favorite),
      is_ignored: usedSecureRpc
        ? Boolean(row.is_ignored)
        : userId
          ? Boolean(personal?.is_ignored)
          : Boolean(row.is_ignored),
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

export async function savePersonalCarAction(
  userId: string,
  myautoId: number,
  isFavorite: boolean,
  isIgnored: boolean
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('user_car_actions').upsert(
    {
      user_id: userId,
      myauto_id: myautoId,
      is_favorite: isFavorite,
      is_ignored: isIgnored,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,myauto_id' }
  );
  if (error) throw new Error(error.message);
}

// =============================================================================
// PERSONAL & GLOBAL SEARCH SETTINGS
// =============================================================================

export async function fetchSearchSettings(userId?: string | null): Promise<SearchSettings> {
  if (!supabase) return DEFAULT_SEARCH_SETTINGS;

  if (userId) {
    const { data, error } = await supabase
      .from('user_search_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      return normalizeSettingsRow(data as Record<string, unknown>);
    }
  }

  const { data } = await supabase
    .from('search_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  return normalizeSettingsRow((data as Record<string, unknown>) || null);
}

export async function savePersonalSearchSettings(
  userId: string,
  settings: SearchSettings,
  alsoUpdateGlobalAdmin = false
): Promise<SearchSettings> {
  if (!supabase) return settings;

  const fullPayload = {
    min_price_usd: settings.min_price_usd,
    max_price_usd: settings.max_price_usd,
    stretch_budget_usd: settings.stretch_budget_usd,
    min_year: settings.min_year,
    max_year: settings.max_year,
    max_mileage_km: settings.max_mileage_km,
    customs_filter: settings.customs_filter,
    location_filter: settings.location_filter,
    regions: settings.regions.length > 0 ? settings.regions : ['ყველა'],
    makes: settings.makes.length > 0 ? settings.makes : ['ყველა'],
    fuel_types: settings.fuel_types.length > 0 ? settings.fuel_types : ['ყველა'],
    transmission_filter: settings.transmission_filter || 'all',
    target_models: settings.target_models,
    min_ai_score: settings.min_ai_score,
    updated_at: new Date().toISOString(),
  };

  let { error } = await supabase
    .from('user_search_settings')
    .upsert({ user_id: userId, ...fullPayload }, { onConflict: 'user_id' });

  // Graceful fallback if v2 columns aren't migrated yet
  if (error && (error.message.includes('makes') || error.message.includes('fuel_types'))) {
    const legacyPayload = {
      min_price_usd: fullPayload.min_price_usd,
      max_price_usd: fullPayload.max_price_usd,
      stretch_budget_usd: fullPayload.stretch_budget_usd,
      min_year: fullPayload.min_year,
      max_year: fullPayload.max_year,
      max_mileage_km: fullPayload.max_mileage_km,
      customs_filter: fullPayload.customs_filter,
      location_filter: fullPayload.location_filter,
      regions: fullPayload.regions,
      target_models: fullPayload.target_models,
      min_ai_score: fullPayload.min_ai_score,
      updated_at: fullPayload.updated_at,
    };
    const retry = await supabase
      .from('user_search_settings')
      .upsert({ user_id: userId, ...legacyPayload }, { onConflict: 'user_id' });
    error = retry.error;
  }

  if (error) {
    throw new Error(`პარამეტრების შენახვა ვერ მოხერხდა: ${error.message}`);
  }

  if (alsoUpdateGlobalAdmin) {
    await supabase.from('search_settings').update(fullPayload).eq('id', 1);
  }

  return { id: 1, ...fullPayload };
}

// =============================================================================
// BILLING & SUBSCRIPTIONS
// =============================================================================

export async function fetchMyBillingRequests(userId: string): Promise<BillingRequest[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('billing_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data as BillingRequest[];
}

export async function createBillingRequest(
  userId: string,
  userEmail: string,
  planType: BillingPlanType,
  paymentNote: string
): Promise<void> {
  if (!supabase) return;
  const amountGel = planType === 'pro_yearly' ? 99.0 : 9.99;
  const { error } = await supabase.from('billing_requests').insert({
    user_id: userId,
    user_email: userEmail,
    plan_type: planType,
    amount_gel: amountGel,
    payment_note: paymentNote.trim() || null,
    status: 'pending',
  });
  if (error) {
    throw new Error(`მოთხოვნის გაგზავნა ვერ მოხერხდა: ${error.message}`);
  }
}

export async function fetchAllBillingRequestsAdmin(): Promise<BillingRequest[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('billing_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return [];
  return data as BillingRequest[];
}

export async function reviewBillingRequestAdmin(
  requestId: number,
  approve: boolean,
  adminNote?: string
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.rpc('review_billing_request', {
    p_request_id: requestId,
    p_approve: approve,
    p_admin_note: adminNote || null,
  });
  if (error) {
    throw new Error(`მოთხოვნის დამუშავება ვერ მოხერხდა: ${error.message}`);
  }
}
