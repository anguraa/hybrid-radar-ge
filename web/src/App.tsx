import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radar,
  RefreshCw,
  Scale,
  Sparkles,
  Info,
  AlertCircle,
  X,
  Settings,
  CheckCircle2,
  Database,
  RotateCcw,
  LogIn,
  LogOut,
  Crown,
  ShieldCheck,
} from 'lucide-react';
import {
  CarListing,
  DEFAULT_SEARCH_SETTINGS,
  FilterState,
  ScrapeRunInfo,
  SearchSettings,
  UserProfile,
  isProActive,
} from './types/car';
import { MOCK_CARS } from './data/mockCars';
import {
  fetchCarsFromSupabase,
  fetchLatestScrapeRun,
  fetchMyProfile,
  fetchSearchSettings,
  isSupabaseConfigured,
  savePersonalCarAction,
  savePersonalSearchSettings,
  signOutUser,
  supabase,
  updateMyTelegram,
} from './lib/supabase';
import { StatsBento } from './components/StatsBento';
import { FilterBar } from './components/FilterBar';
import { CarCard } from './components/CarCard';
import { CompareModal } from './components/CompareModal';
import { SearchSettingsModal } from './components/SearchSettingsModal';
import { AuthModal } from './components/AuthModal';
import { PricingModal } from './components/PricingModal';
import { AdminPanelModal } from './components/AdminPanelModal';

const DEMO_STORAGE_KEY = 'hybridradar_demo_flags_v1';
const DEMO_SETTINGS_KEY = 'hybridradar_demo_settings_v1';

interface StoredFlags {
  favorites: number[];
  ignored: number[];
}

function loadDemoFlags(): StoredFlags {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return { favorites: [], ignored: [] };
    const parsed = JSON.parse(raw) as Partial<StoredFlags>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      ignored: Array.isArray(parsed.ignored) ? parsed.ignored : [],
    };
  } catch {
    return { favorites: [], ignored: [] };
  }
}

function saveDemoFlags(cars: CarListing[]) {
  try {
    const payload: StoredFlags = {
      favorites: cars.filter((c) => c.is_favorite).map((c) => c.myauto_id),
      ignored: cars.filter((c) => c.is_ignored).map((c) => c.myauto_id),
    };
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function loadDemoSettings(): SearchSettings {
  try {
    const raw = localStorage.getItem(DEMO_SETTINGS_KEY);
    if (!raw) return DEFAULT_SEARCH_SETTINGS;
    return { ...DEFAULT_SEARCH_SETTINGS, ...(JSON.parse(raw) as Partial<SearchSettings>) };
  } catch {
    return DEFAULT_SEARCH_SETTINGS;
  }
}

export default function App() {
  const [cars, setCars] = useState<CarListing[]>([]);
  const [latestRun, setLatestRun] = useState<ScrapeRunInfo | null>(null);
  const [searchSettings, setSearchSettings] = useState<SearchSettings>(DEFAULT_SEARCH_SETTINGS);
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(!isSupabaseConfigured);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showAuth, setShowAuth] = useState<boolean>(false);
  const [showPricing, setShowPricing] = useState<boolean>(false);
  const [showAdmin, setShowAdmin] = useState<boolean>(false);
  const [applyMySettings, setApplyMySettings] = useState<boolean>(true);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    model: 'ALL',
    customs: 'all',
    maxLandedPrice: 11500,
    minAiScore: 0,
    sortBy: 'ai_score_desc',
    tab: 'all',
  });

  const userIsPro = isDemoMode || isProActive(profile);
  const userIsAdmin = Boolean(profile && profile.role === 'admin');

  const maxPriceCap = useMemo(() => {
    const highestCar = cars.reduce((m, c) => Math.max(m, c.total_landed_price_usd), 0);
    const settingsCap = Math.max(
      searchSettings.max_price_usd,
      searchSettings.stretch_budget_usd
    );
    const raw = Math.max(11500, settingsCap, highestCar);
    return Math.ceil(raw / 500) * 500;
  }, [cars, searchSettings]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    if (!isSupabaseConfigured || !supabase) {
      const saved = loadDemoFlags();
      const hydrated = MOCK_CARS.map((car) => ({
        ...car,
        is_favorite:
          saved.favorites.length > 0
            ? saved.favorites.includes(car.myauto_id)
            : car.is_favorite,
        is_ignored: saved.ignored.includes(car.myauto_id),
      }));
      const demoSettings = loadDemoSettings();
      setCars(hydrated);
      setSearchSettings(demoSettings);
      setFilters((prev) => ({
        ...prev,
        maxLandedPrice: Math.max(
          prev.maxLandedPrice,
          demoSettings.stretch_budget_usd,
          11500
        ),
      }));
      setIsDemoMode(true);
      setLoading(false);
      return;
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user || null;
      const userId = user?.id || null;
      setAuthUserEmail(user?.email || null);

      const [liveProfile, liveCars, runInfo, liveSettings] = await Promise.all([
        userId ? fetchMyProfile(userId) : Promise.resolve(null),
        fetchCarsFromSupabase(userId),
        fetchLatestScrapeRun(),
        fetchSearchSettings(userId),
      ]);

      setProfile(liveProfile);
      if (userId && !liveProfile) {
        setErrorMsg(
          'თქვენ შესული ხართ ანგარიშში, მაგრამ პროფილი ვერ მოიძებნა. გაუშვით saas_upgrade.sql Supabase SQL Editor-ში და განაახლეთ გვერდი.'
        );
      }
      setCars(liveCars);
      setLatestRun(runInfo);
      setSearchSettings(liveSettings);

      const highestCar = liveCars.reduce(
        (m, c) => Math.max(m, c.total_landed_price_usd),
        0
      );
      const nextCap =
        Math.ceil(
          Math.max(
            11500,
            liveSettings.max_price_usd,
            liveSettings.stretch_budget_usd,
            highestCar
          ) / 500
        ) * 500;

      setFilters((prev) => ({
        ...prev,
        maxLandedPrice: Math.max(prev.maxLandedPrice, nextCap),
      }));
      setIsDemoMode(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'მონაცემების ჩატვირთვა ვერ მოხერხდა';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    if (!supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      void loadData();
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadData]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((current) => (current === msg ? null : current));
    }, 5000);
  };

  const handleOpenSettings = () => {
    if (!isDemoMode && !profile) {
      setShowAuth(true);
      showToast('პერსონალური ფილტრებისა და Telegram-ის დასაყენებლად შედით ანგარიშში.');
      return;
    }
    setShowSettings(true);
  };

  const handleSaveSettings = async (
    nextSettings: SearchSettings,
    telegramChatId: string,
    telegramEnabled: boolean
  ) => {
    if (isDemoMode) {
      localStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(nextSettings));
      setSearchSettings(nextSettings);
    } else if (profile) {
      const saved = await savePersonalSearchSettings(
        profile.id,
        nextSettings,
        profile.role === 'admin'
      );
      await updateMyTelegram(profile.id, telegramChatId, telegramEnabled);
      setSearchSettings(saved);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              telegram_chat_id: telegramChatId || null,
              telegram_enabled: telegramEnabled,
            }
          : prev
      );
    }

    const nextCap = Math.max(
      11500,
      nextSettings.max_price_usd,
      nextSettings.stretch_budget_usd
    );
    setFilters((prev) => ({
      ...prev,
      maxLandedPrice: Math.max(prev.maxLandedPrice, nextCap),
    }));

    showToast('პარამეტრები შენახულია! შემდეგ შემოწმებაზე ბოტი ამ წესებით იმუშავებს.');
  };

  const handleSignOut = async () => {
    await signOutUser();
    setProfile(null);
    setAuthUserEmail(null);
    showToast('თქვენ გამოხვედით ანგარიშიდან.');
  };

  const handleToggleFavorite = async (myautoId: number) => {
    if (!isDemoMode && !profile) {
      setShowAuth(true);
      return;
    }

    let nextFav = false;
    let currentIgnored = false;
    setCars((prev) => {
      const updated = prev.map((c) => {
        if (c.myauto_id !== myautoId) return c;
        nextFav = !c.is_favorite;
        currentIgnored = c.is_ignored;
        return { ...c, is_favorite: nextFav };
      });
      if (isDemoMode) saveDemoFlags(updated);
      return updated;
    });

    if (!isDemoMode && profile) {
      try {
        await savePersonalCarAction(profile.id, myautoId, nextFav, currentIgnored);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleIgnore = async (myautoId: number) => {
    if (!isDemoMode && !profile) {
      setShowAuth(true);
      return;
    }

    let nextIgnored = false;
    let currentFav = false;
    setCars((prev) => {
      const updated = prev.map((c) => {
        if (c.myauto_id !== myautoId) return c;
        nextIgnored = !c.is_ignored;
        currentFav = c.is_favorite;
        return { ...c, is_ignored: nextIgnored };
      });
      if (isDemoMode) saveDemoFlags(updated);
      return updated;
    });

    setCompareIds((prev) => prev.filter((id) => id !== myautoId));

    if (!isDemoMode && profile) {
      try {
        await savePersonalCarAction(profile.id, myautoId, currentFav, nextIgnored);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleCompare = (myautoId: number) => {
    setCompareIds((prev) => {
      if (prev.includes(myautoId)) return prev.filter((id) => id !== myautoId);
      if (prev.length >= 3) return [...prev.slice(1), myautoId];
      return [...prev, myautoId];
    });
  };

  const resetAllFilters = () => {
    setFilters({
      search: '',
      model: 'ALL',
      customs: 'all',
      maxLandedPrice: maxPriceCap,
      minAiScore: 0,
      sortBy: 'ai_score_desc',
      tab: 'all',
    });
  };

  const availableModels = useMemo(() => {
    const set = new Set(cars.map((c) => c.model));
    return Array.from(set).sort();
  }, [cars]);

  const tabCounts = useMemo(() => {
    const active = cars.filter((c) => !c.is_ignored);
    return {
      all: active.length,
      favorites: active.filter((c) => c.is_favorite).length,
      price_drops: active.filter((c) => c.price_dropped).length,
      ignored: cars.filter((c) => c.is_ignored).length,
    };
  }, [cars]);

  const filteredCars = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const usePersonalSettings = applyMySettings && (Boolean(profile) || isDemoMode);

    return cars
      .filter((car) => {
        if (filters.tab === 'ignored') {
          if (!car.is_ignored) return false;
        } else {
          if (car.is_ignored) return false;
          if (filters.tab === 'favorites' && !car.is_favorite) return false;
          if (filters.tab === 'price_drops' && !car.price_dropped) return false;
        }

        // Apply user's saved personal SearchSettings when "🎯 ჩემი ფილტრებით" is active
        if (usePersonalSettings) {
          const maxAllowed = Math.max(
            searchSettings.max_price_usd,
            searchSettings.stretch_budget_usd
          );
          if (car.total_landed_price_usd < searchSettings.min_price_usd) return false;
          if (car.total_landed_price_usd > maxAllowed) return false;
          if (
            car.total_landed_price_usd > searchSettings.max_price_usd &&
            car.ai_score < 8.5
          ) {
            return false;
          }
          if (car.year < searchSettings.min_year || car.year > searchSettings.max_year) {
            return false;
          }
          if (car.mileage_km > searchSettings.max_mileage_km) return false;

          if (searchSettings.customs_filter === 'cleared' && !car.customs_cleared) return false;
          if (searchSettings.customs_filter === 'not_cleared' && car.customs_cleared) return false;

          if (searchSettings.location_filter === 'georgia' && car.in_georgia === false) {
            return false;
          }
          if (searchSettings.location_filter === 'abroad' && car.in_georgia !== false) {
            return false;
          }

          if (
            car.in_georgia !== false &&
            searchSettings.regions.length > 0 &&
            !searchSettings.regions.includes('ყველა')
          ) {
            const loc = (car.location_name || car.location || '').toLowerCase();
            if (!searchSettings.regions.some((r) => loc.includes(r.toLowerCase()))) {
              return false;
            }
          }

          if (searchSettings.target_models.length > 0) {
            const carFull = `${car.make} ${car.model}`.toLowerCase();
            const matchesModel = searchSettings.target_models.some(
              (m) => carFull.includes(m.toLowerCase()) || m.toLowerCase().includes(carFull)
            );
            if (!matchesModel) return false;
          }
        }

        if (filters.model !== 'ALL' && car.model !== filters.model) return false;
        if (filters.customs === 'cleared' && !car.customs_cleared) return false;
        if (filters.customs === 'uncleared' && car.customs_cleared) return false;
        if (car.total_landed_price_usd > filters.maxLandedPrice) return false;
        if (car.ai_score < filters.minAiScore) return false;

        if (q) {
          const hay = [
            car.title,
            car.make,
            car.model,
            car.location_name || car.location,
            car.vin || '',
            car.ai_summary_ka,
            car.description,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        switch (filters.sortBy) {
          case 'landed_price_asc':
            return a.total_landed_price_usd - b.total_landed_price_usd;
          case 'mileage_asc':
            return a.mileage_km - b.mileage_km;
          case 'year_desc':
            return b.year - a.year;
          case 'newest':
            return new Date(b.first_seen_at).getTime() - new Date(a.first_seen_at).getTime();
          case 'ai_score_desc':
          default:
            return b.ai_score - a.ai_score || a.total_landed_price_usd - b.total_landed_price_usd;
        }
      });
  }, [cars, filters, applyMySettings, profile, isDemoMode, searchSettings]);

  const comparedCars = useMemo(
    () => cars.filter((c) => compareIds.includes(c.myauto_id)),
    [cars, compareIds]
  );

  return (
    <div className="min-h-screen pb-24">
      {/* Subtle Demo Mode Banner */}
      {isDemoMode && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-medium text-amber-200 backdrop-blur-md">
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-amber-400" />
            დემო რეჟიმი — რეალური მანქანების სანახავად მიჰყევით{' '}
            <code className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-amber-100">
              SETUP_KA.md
            </code>{' '}
            ინსტრუქციას
          </span>
        </div>
      )}

      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b14]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-glow">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  HybridRadar <span className="text-emerald-400">GE</span>
                </h1>
                {profile && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      userIsPro
                        ? 'border border-amber-400/40 bg-amber-500/20 text-amber-300'
                        : 'border border-slate-700 bg-slate-800 text-slate-300'
                    }`}
                  >
                    {userIsAdmin ? '🛡️ ADMIN • PRO' : userIsPro ? '👑 PRO' : '🆓 უფასო'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                MyAuto.ge • ბიუჯეტი ≤ ${searchSettings.max_price_usd.toLocaleString()} •{' '}
                {searchSettings.min_year}–{searchSettings.max_year} წ.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* PRO Pricing Button (shown if not PRO) */}
            {!userIsPro && (
              <button
                type="button"
                onClick={() => setShowPricing(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-extrabold text-amber-300 transition hover:bg-amber-500/25"
              >
                <Crown className="h-3.5 w-3.5" />
                <span>PRO — 9.99 ₾</span>
              </button>
            )}

            {/* Admin-Only Panel Button (completely hidden for non-admins!) */}
            {userIsAdmin && (
              <button
                type="button"
                onClick={() => setShowAdmin(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>ადმინი</span>
              </button>
            )}

            {/* Personal Search Settings Button */}
            <button
              type="button"
              onClick={handleOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>⚙️ ძებნის პარამეტრები</span>
            </button>

            {/* Auth Button */}
            {!isDemoMode &&
              (profile || authUserEmail ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title={`გასვლა (${profile?.email || authUserEmail})`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">გასვლა</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuth(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>შესვლა</span>
                </button>
              ))}

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              title="მონაცემების განახლება"
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Success Toast */}
      {toastMsg && (
        <div className="fixed right-4 top-20 z-50 flex max-w-md items-center gap-2.5 rounded-2xl border border-emerald-500/50 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-emerald-200 shadow-2xl backdrop-blur-xl">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="ml-1 rounded-lg p-0.5 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-6">
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <StatsBento cars={cars} latestRun={latestRun} isDemoMode={isDemoMode} />

        <FilterBar
          filters={filters}
          maxPriceCap={maxPriceCap}
          onChange={setFilters}
          availableModels={availableModels}
          counts={tabCounts}
        />

        {/* Visible DB / Filter Status Indicator */}
        {!loading && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                {isDemoMode ? 'დემო ბაზა:' : 'Supabase ბაზაშია:'}{' '}
                <strong className="text-slate-200">{cars.length}</strong> მანქანა
              </span>
              <span>•</span>
              <span>
                ნაჩვენებია: <strong className="text-emerald-400">{filteredCars.length}</strong>
              </span>

              {(profile || isDemoMode) && (
                <button
                  type="button"
                  onClick={() => setApplyMySettings((v) => !v)}
                  className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                    applyMySettings
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {applyMySettings ? '🎯 ჩემი პარამეტრებით' : '🌐 ყველა მანქანა'}
                </button>
              )}
            </div>

            {cars.length > 0 && filteredCars.length < tabCounts.all && (
              <button
                type="button"
                onClick={() => {
                  setApplyMySettings(false);
                  resetAllFilters();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
              >
                <RotateCcw className="h-3 w-3" />
                ყველას ჩვენება ({tabCounts.all})
              </button>
            )}
          </div>
        )}

        {/* Listings Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-96 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
              />
            ))}
          </div>
        ) : cars.length === 0 && !isDemoMode ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 px-6 py-16 text-center">
            <Database className="h-10 w-10 text-slate-600" />
            <h3 className="mt-3 text-base font-bold text-slate-200">
              Supabase ბაზაში ჯერ მანქანები არ არის შენახული (0 ჩანაწერი)
            </h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-400">
              გაუშვით GitHub Actions სკრაპერი — რამდენიმე წამში მანქანები გამოჩნდება.
            </p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              ხელახლა შემოწმება
            </button>
          </div>
        ) : filteredCars.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-16 text-center">
            <Sparkles className="h-10 w-10 text-slate-600" />
            <h3 className="mt-3 text-base font-bold text-slate-200">
              ბაზაში არის {cars.length} მანქანა, მაგრამ მიმდინარე ფილტრებმა ყველა დამალა
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              სცადეთ მაქსიმალური ფასის გაზრდა, სხვა მოდელის არჩევა ან ფილტრების გასუფთავება.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ფილტრების გასუფთავება
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredCars.map((car) => (
              <CarCard
                key={car.myauto_id}
                car={car}
                isCompared={compareIds.includes(car.myauto_id)}
                canViewAi={userIsPro}
                onOpenPricing={() => setShowPricing(true)}
                onToggleFavorite={handleToggleFavorite}
                onToggleIgnore={handleToggleIgnore}
                onToggleCompare={handleToggleCompare}
              />
            ))}
          </section>
        )}
      </main>

      {/* Floating Compare Dock */}
      {comparedCars.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-cyan-500/40 bg-slate-900/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Scale className="h-4 w-4 text-cyan-400" />
            <span>არჩეულია შესადარებლად: {comparedCars.length}/3</span>
          </div>
          <button
            type="button"
            onClick={() => setShowCompare(true)}
            className="rounded-xl bg-cyan-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-300"
          >
            შედარება
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            title="გასუფთავება"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Modals */}
      {showCompare && (
        <CompareModal
          cars={comparedCars}
          onClose={() => setShowCompare(false)}
          onRemove={(id) => {
            setCompareIds((prev) => {
              const next = prev.filter((item) => item !== id);
              if (next.length === 0) setShowCompare(false);
              return next;
            });
          }}
        />
      )}

      {showSettings && (
        <SearchSettingsModal
          userId={profile?.id || null}
          initialSettings={searchSettings}
          initialTelegramChatId={profile?.telegram_chat_id || ''}
          initialTelegramEnabled={profile?.telegram_enabled ?? true}
          isPro={userIsPro}
          isDemoMode={isDemoMode}
          onClose={() => setShowSettings(false)}
          onOpenPricing={() => {
            setShowSettings(false);
            setShowPricing(true);
          }}
          onSave={handleSaveSettings}
        />
      )}

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={() => {
            showToast('კეთილი იყოს თქვენი მობრძანება HybridRadar GE-ზე!');
            void loadData();
          }}
        />
      )}

      {showPricing && (
        <PricingModal
          profile={profile}
          onClose={() => setShowPricing(false)}
          onOpenAuth={() => {
            setShowPricing(false);
            setShowAuth(true);
          }}
        />
      )}

      {showAdmin && userIsAdmin && profile && (
        <AdminPanelModal
          currentUserId={profile.id}
          onClose={() => setShowAdmin(false)}
        />
      )}
    </div>
  );
}
