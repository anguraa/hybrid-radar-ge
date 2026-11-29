import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radar,
  RefreshCw,
  Scale,
  Sparkles,
  Info,
  AlertCircle,
  X,
  CheckCircle2,
  Database,
  RotateCcw,
  LogIn,
  LogOut,
  Crown,
  ShieldCheck,
  Send,
  CreditCard,
  User as UserIcon,
} from 'lucide-react';
import {
  CarListing,
  DEFAULT_SEARCH_SETTINGS,
  ScrapeRunInfo,
  SearchSettings,
  SortOption,
  UserProfile,
  ViewTab,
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
import { AuthModal } from './components/AuthModal';
import { BillingModal } from './components/BillingModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { TelegramConnectModal } from './components/TelegramConnectModal';

const DEMO_STORAGE_KEY = 'hybridradar_demo_flags_v1';
const DEMO_SETTINGS_KEY = 'hybridradar_demo_settings_v2';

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
  const [savingSettings, setSavingSettings] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Quick view state
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('ai_score_desc');
  const [activeTab, setActiveTab] = useState<ViewTab>('all');
  const [applyFilters, setApplyFilters] = useState<boolean>(true);

  // Modals
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState<boolean>(false);
  const [showAuth, setShowAuth] = useState<boolean>(false);
  const [showBilling, setShowBilling] = useState<boolean>(false);
  const [showAdmin, setShowAdmin] = useState<boolean>(false);
  const [showTelegram, setShowTelegram] = useState<boolean>(false);

  const userIsPro = isDemoMode || isProActive(profile);
  const userIsAdmin = Boolean(profile && profile.role === 'admin');
  const displayName =
    profile?.full_name?.trim() ||
    profile?.email?.split('@')[0] ||
    authUserEmail?.split('@')[0] ||
    '';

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
      setCars(hydrated);
      setSearchSettings(loadDemoSettings());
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
      setCars(liveCars);
      setLatestRun(runInfo);
      setSearchSettings(liveSettings);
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

  const handleSaveFiltersForTelegram = async () => {
    if (!isDemoMode && !profile) {
      setShowAuth(true);
      showToast('ფილტრების შესანახად და Telegram-ზე მისაღებად გაიარეთ ავტორიზაცია.');
      return;
    }

    setSavingSettings(true);
    try {
      if (isDemoMode) {
        localStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(searchSettings));
      } else if (profile) {
        const saved = await savePersonalSearchSettings(
          profile.id,
          searchSettings,
          profile.role === 'admin'
        );
        setSearchSettings(saved);
      }
      setApplyFilters(true);
      showToast(
        'პარამეტრები შენახულია! საიტიც და Telegram ბოტიც ამ ფილტრებით იმუშავებს.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'შენახვა ვერ მოხერხდა');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleOpenTelegram = () => {
    if (!isDemoMode && !profile) {
      setShowAuth(true);
      showToast('Telegram ბოტის დასაკავშირებლად ჯერ შედით ანგარიშში.');
      return;
    }
    setShowTelegram(true);
  };

  const handleToggleTelegramEnabled = async (enabled: boolean) => {
    if (!profile) return;
    await updateMyTelegram(profile.id, profile.telegram_chat_id || '', enabled);
    setProfile((prev) => (prev ? { ...prev, telegram_enabled: enabled } : prev));
    showToast(enabled ? 'Telegram შეტყობინებები ჩართულია.' : 'Telegram შეტყობინებები შეჩერებულია.');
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

  const handleResetFilters = () => {
    setSearchQuery('');
    setSortBy('ai_score_desc');
    setActiveTab('all');
    setSearchSettings({
      ...DEFAULT_SEARCH_SETTINGS,
      max_price_usd: 50000,
      stretch_budget_usd: 55000,
      min_year: 2005,
      max_mileage_km: 350000,
      makes: ['ყველა'],
      fuel_types: ['ყველა'],
      target_models: [],
      min_ai_score: 5.0,
    });
  };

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
    const q = searchQuery.trim().toLowerCase();

    return cars
      .filter((car) => {
        if (activeTab === 'ignored') {
          if (!car.is_ignored) return false;
        } else {
          if (car.is_ignored) return false;
          if (activeTab === 'favorites' && !car.is_favorite) return false;
          if (activeTab === 'price_drops' && !car.price_dropped) return false;
        }

        if (applyFilters) {
          const maxAllowed = Math.max(
            searchSettings.max_price_usd,
            searchSettings.stretch_budget_usd
          );
          if (car.total_landed_price_usd < searchSettings.min_price_usd) return false;
          if (car.total_landed_price_usd > maxAllowed) return false;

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

          // Make filter
          if (
            searchSettings.makes.length > 0 &&
            !searchSettings.makes.includes('ყველა')
          ) {
            const carMake = car.make.toLowerCase();
            if (!searchSettings.makes.some((m) => carMake.includes(m.toLowerCase()))) {
              return false;
            }
          }

          // Model filter
          if (searchSettings.target_models.length > 0) {
            const carFull = `${car.make} ${car.model} ${car.title}`.toLowerCase();
            const matchesModel = searchSettings.target_models.some(
              (m) => carFull.includes(m.toLowerCase()) || m.toLowerCase().includes(car.model.toLowerCase())
            );
            if (!matchesModel) return false;
          }

          // Fuel type filter
          if (
            searchSettings.fuel_types.length > 0 &&
            !searchSettings.fuel_types.includes('ყველა')
          ) {
            const carFuel = (car.fuel_type || '').toLowerCase();
            if (!searchSettings.fuel_types.some((f) => carFuel === f.toLowerCase())) {
              return false;
            }
          }

          // Transmission filter
          if (
            searchSettings.transmission_filter &&
            searchSettings.transmission_filter !== 'all'
          ) {
            const carTrans = (car.transmission || '').toLowerCase();
            if (!carTrans.includes(searchSettings.transmission_filter.toLowerCase())) {
              return false;
            }
          }

          // AI score filter (only when PRO can see AI score)
          if (userIsPro && searchSettings.min_ai_score > 0 && car.ai_score > 0) {
            if (car.ai_score < searchSettings.min_ai_score) return false;
          }
        }

        if (q) {
          const hay = [
            car.title,
            car.make,
            car.model,
            car.fuel_type,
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
        switch (sortBy) {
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
  }, [cars, searchQuery, sortBy, activeTab, applyFilters, searchSettings, userIsPro]);

  const comparedCars = useMemo(
    () => cars.filter((c) => compareIds.includes(c.myauto_id)),
    [cars, compareIds]
  );

  return (
    <div className="min-h-screen pb-24">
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
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070b14]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-glow">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  HybridRadar <span className="text-emerald-400">GE</span>
                </h1>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 sm:inline-flex">
                  AI ავტო-რადარი
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                MyAuto.ge სრული ძებნა • ექსპერტული AI შეფასება • Telegram ბოტი
              </p>
            </div>
          </div>

          {/* Right Action Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Official Telegram Connect Button */}
            <button
              type="button"
              onClick={handleOpenTelegram}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#229ED9]/50 bg-[#229ED9]/15 px-3 py-2 text-xs font-bold text-[#38BDF8] transition hover:bg-[#229ED9]/25"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Telegram</span>
              {profile?.telegram_chat_id && (
                <span className="h-2 w-2 rounded-full bg-emerald-400" title="დაკავშირებულია" />
              )}
            </button>

            {/* Billing & Subscription Button */}
            <button
              type="button"
              onClick={() => setShowBilling(true)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                userIsPro
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              {userIsPro ? (
                <>
                  <CreditCard className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">გამოწერა</span>
                </>
              ) : (
                <>
                  <Crown className="h-3.5 w-3.5" />
                  <span>PRO — 9.99 ₾</span>
                </>
              )}
            </button>

            {/* Admin-Only Panel */}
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

            {/* User Account Chip / Auth Button */}
            {!isDemoMode &&
              (profile || authUserEmail ? (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 py-1 pl-2.5 pr-1">
                  <div className="flex items-center gap-1.5">
                    <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                      <UserIcon className="h-3.5 w-3.5" />
                    </div>
                    <div className="leading-tight">
                      <div className="max-w-[110px] truncate text-xs font-bold text-white">
                        {displayName}
                      </div>
                      <div className="text-[9px] font-bold uppercase tracking-wide text-emerald-400">
                        {userIsAdmin ? 'ADMIN • PRO' : userIsPro ? 'PRO წევრი' : 'უფასო'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    title="გასვლა"
                    className="ml-1 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAuth(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:brightness-110"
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

        {/* MyAuto.ge-Style Unified Search & Filter Panel */}
        <FilterBar
          search={searchQuery}
          sortBy={sortBy}
          tab={activeTab}
          settings={searchSettings}
          saving={savingSettings}
          isLoggedIn={Boolean(profile || isDemoMode)}
          isPro={userIsPro}
          counts={tabCounts}
          onSearchChange={setSearchQuery}
          onSortChange={setSortBy}
          onTabChange={setActiveTab}
          onSettingsChange={(next) => {
            setSearchSettings(next);
            setApplyFilters(true);
          }}
          onSaveForTelegram={handleSaveFiltersForTelegram}
          onReset={() => {
            handleResetFilters();
            setApplyFilters(false);
          }}
        />

        {/* Visible DB / Filter Status Indicator */}
        {!loading && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <Database className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                {isDemoMode ? 'დემო ბაზა:' : 'ბაზაშია:'}{' '}
                <strong className="text-slate-200">{cars.length}</strong> მანქანა
              </span>
              <span>•</span>
              <span>
                ნაჩვენებია: <strong className="text-emerald-400">{filteredCars.length}</strong>
              </span>

              <button
                type="button"
                onClick={() => setApplyFilters((v) => !v)}
                className={`ml-1 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  applyFilters
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                {applyFilters ? '🎯 ფილტრები აქტიურია' : '🌐 ყველა მანქანა'}
              </button>
            </div>

            {cars.length > 0 && filteredCars.length < tabCounts.all && (
              <button
                type="button"
                onClick={() => setApplyFilters(false)}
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
              ბაზაში ჯერ მანქანები არ არის შენახული (0 ჩანაწერი)
            </h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-400">
              სკრაპერი ავტომატურად განაახლებს მონაცემებს უახლოეს წუთებში.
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
              ბაზაში არის {cars.length} მანქანა, მაგრამ არჩეული ფილტრებით ვერ მოიძებნა
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              შეინახეთ ეს ფილტრი Telegram-ისთვის და როგორც კი ასეთი მანქანა დაიდება MyAuto.ge-ზე,
              ბოტი მაშინვე მოგწერთ — ან ნახეთ ყველა არსებული მანქანა.
            </p>
            <button
              type="button"
              onClick={() => setApplyFilters(false)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ყველა მანქანის ჩვენება ({tabCounts.all})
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
                onOpenPricing={() => setShowBilling(true)}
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

      {showAuth && (
        <AuthModal
          onClose={() => setShowAuth(false)}
          onSuccess={() => {
            showToast('კეთილი იყოს თქვენი მობრძანება HybridRadar GE-ზე!');
            void loadData();
          }}
        />
      )}

      {showBilling && (
        <BillingModal
          profile={profile}
          onClose={() => setShowBilling(false)}
          onOpenAuth={() => {
            setShowBilling(false);
            setShowAuth(true);
          }}
        />
      )}

      {showTelegram && profile && (
        <TelegramConnectModal
          profile={profile}
          onClose={() => setShowTelegram(false)}
          onOpenBilling={() => {
            setShowTelegram(false);
            setShowBilling(true);
          }}
          onToggleEnabled={handleToggleTelegramEnabled}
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
