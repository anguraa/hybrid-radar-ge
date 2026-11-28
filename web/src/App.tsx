import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radar,
  RefreshCw,
  Scale,
  Sparkles,
  Info,
  AlertCircle,
  X,
} from 'lucide-react';
import { CarListing, FilterState, ScrapeRunInfo } from './types/car';
import { MOCK_CARS } from './data/mockCars';
import {
  fetchCarsFromSupabase,
  fetchLatestScrapeRun,
  isSupabaseConfigured,
  updateCarFlags,
} from './lib/supabase';
import { StatsBento } from './components/StatsBento';
import { FilterBar } from './components/FilterBar';
import { CarCard } from './components/CarCard';
import { CompareModal } from './components/CompareModal';

const DEMO_STORAGE_KEY = 'hybridradar_demo_flags_v1';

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

export default function App() {
  const [cars, setCars] = useState<CarListing[]>([]);
  const [latestRun, setLatestRun] = useState<ScrapeRunInfo | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(!isSupabaseConfigured);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState<boolean>(false);

  const [filters, setFilters] = useState<FilterState>({
    search: '',
    model: 'ALL',
    customs: 'all',
    maxLandedPrice: 11500,
    minAiScore: 0,
    sortBy: 'ai_score_desc',
    tab: 'all',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    if (!isSupabaseConfigured) {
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
      setIsDemoMode(true);
      setLoading(false);
      return;
    }

    try {
      const [liveCars, runInfo] = await Promise.all([
        fetchCarsFromSupabase(),
        fetchLatestScrapeRun(),
      ]);
      setCars(liveCars);
      setLatestRun(runInfo);
      setIsDemoMode(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'მონაცემების ჩატვირთვა ვერ მოხერხდა';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleToggleFavorite = async (myautoId: number) => {
    let nextValue = false;
    setCars((prev) => {
      const updated = prev.map((c) => {
        if (c.myauto_id !== myautoId) return c;
        nextValue = !c.is_favorite;
        return { ...c, is_favorite: nextValue };
      });
      if (isDemoMode) saveDemoFlags(updated);
      return updated;
    });

    if (!isDemoMode) {
      try {
        await updateCarFlags(myautoId, { is_favorite: nextValue });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleIgnore = async (myautoId: number) => {
    let nextValue = false;
    setCars((prev) => {
      const updated = prev.map((c) => {
        if (c.myauto_id !== myautoId) return c;
        nextValue = !c.is_ignored;
        return { ...c, is_ignored: nextValue };
      });
      if (isDemoMode) saveDemoFlags(updated);
      return updated;
    });

    setCompareIds((prev) => prev.filter((id) => id !== myautoId));

    if (!isDemoMode) {
      try {
        await updateCarFlags(myautoId, { is_ignored: nextValue });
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

    return cars
      .filter((car) => {
        if (filters.tab === 'ignored') {
          if (!car.is_ignored) return false;
        } else {
          if (car.is_ignored) return false;
          if (filters.tab === 'favorites' && !car.is_favorite) return false;
          if (filters.tab === 'price_drops' && !car.price_dropped) return false;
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
            car.location,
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
  }, [cars, filters]);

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
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-glow">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white">
                  HybridRadar <span className="text-emerald-400">GE</span>
                </h1>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 sm:inline-flex">
                  AI ჰიბრიდების რადარი
                </span>
              </div>
              <p className="text-xs text-slate-400">
                MyAuto.ge • ბიუჯეტი ≤ $11,000 ($11,500 ტოპ AI 8.5+) • განბაჟების ავტო-კალკულატორი
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">განახლება</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {errorMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        <StatsBento cars={cars} latestRun={latestRun} isDemoMode={isDemoMode} />

        <FilterBar
          filters={filters}
          onChange={setFilters}
          availableModels={availableModels}
          counts={tabCounts}
        />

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
        ) : filteredCars.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/30 px-6 py-16 text-center">
            <Sparkles className="h-10 w-10 text-slate-600" />
            <h3 className="mt-3 text-base font-bold text-slate-200">
              მითითებული ფილტრებით მანქანა ვერ მოიძებნა
            </h3>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              სცადეთ მაქსიმალური ფასის გაზრდა, სხვა მოდელის არჩევა ან ფილტრების გასუფთავება.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredCars.map((car) => (
              <CarCard
                key={car.myauto_id}
                car={car}
                isCompared={compareIds.includes(car.myauto_id)}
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

      {/* Compare Modal */}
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
    </div>
  );
}
