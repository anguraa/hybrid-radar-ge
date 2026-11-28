import { Search, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { CustomsFilter, FilterState, SortOption, ViewTab } from '../types/car';

interface FilterBarProps {
  filters: FilterState;
  maxPriceCap: number;
  onChange: (next: FilterState) => void;
  availableModels: string[];
  counts: {
    all: number;
    favorites: number;
    price_drops: number;
    ignored: number;
  };
}

export function FilterBar({
  filters,
  maxPriceCap,
  onChange,
  availableModels,
  counts,
}: FilterBarProps) {
  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const resetFilters = () => {
    onChange({
      search: '',
      model: 'ALL',
      customs: 'all',
      maxLandedPrice: maxPriceCap,
      minAiScore: 0,
      sortBy: 'ai_score_desc',
      tab: 'all',
    });
  };

  const tabs: { id: ViewTab; label: string; count: number }[] = [
    { id: 'all', label: 'ყველა', count: counts.all },
    { id: 'favorites', label: 'ფავორიტები', count: counts.favorites },
    { id: 'price_drops', label: 'ფასდაკლება', count: counts.price_drops },
    { id: 'ignored', label: 'დამალული', count: counts.ignored },
  ];

  const customsOptions: { id: CustomsFilter; label: string }[] = [
    { id: 'all', label: 'ყველა' },
    { id: 'cleared', label: 'განბაჟებული' },
    { id: 'uncleared', label: 'განუბაჟებელი' },
  ];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 backdrop-blur-md">
      {/* Top row: Tabs + Search + Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-950/70 p-1">
          {tabs.map((tab) => {
            const active = filters.tab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => update('tab', tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 flex-col gap-2 sm:flex-row lg:max-w-xl">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => update('search', e.target.value)}
              placeholder="ძებნა (მოდელი, ქალაქი, VIN, აღწერა)..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500/60"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={filters.sortBy}
              onChange={(e) => update('sortBy', e.target.value as SortOption)}
              className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500/60"
            >
              <option value="ai_score_desc">დალაგება: AI ქულა (მაღალი)</option>
              <option value="landed_price_asc">დალაგება: სრული ფასი (იაფი)</option>
              <option value="mileage_asc">დალაგება: გარბენი (დაბალი)</option>
              <option value="year_desc">დალაგება: წელი (ახალი)</option>
              <option value="newest">დალაგება: უახლესი</option>
            </select>

            <button
              type="button"
              onClick={resetFilters}
              title="ფილტრების გასუფთავება"
              className="rounded-xl border border-slate-800 bg-slate-950/80 p-2 text-slate-400 transition hover:border-slate-700 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom row: Model pills + Customs + Price & AI Score sliders */}
      <div className="flex flex-col gap-3 border-t border-slate-800/80 pt-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5" /> მოდელი:
          </span>
          <button
            type="button"
            onClick={() => update('model', 'ALL')}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              filters.model === 'ALL'
                ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                : 'bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            ყველა
          </button>
          {availableModels.map((model) => (
            <button
              key={model}
              type="button"
              onClick={() => update('model', model)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                filters.model === model
                  ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              {model}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Customs toggle */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-950/70 p-0.5">
            {customsOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update('customs', opt.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  filters.customs === opt.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Max landed price */}
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <span className="whitespace-nowrap text-slate-400">მაქს. ფასი:</span>
            <input
              type="range"
              min={5000}
              max={maxPriceCap}
              step={250}
              value={Math.min(filters.maxLandedPrice, maxPriceCap)}
              onChange={(e) => update('maxLandedPrice', Number(e.target.value))}
              className="h-1.5 w-24 cursor-pointer accent-emerald-500"
            />
            <span className="w-14 font-bold text-emerald-400">
              ${filters.maxLandedPrice.toLocaleString()}
            </span>
          </label>

          {/* Min AI score */}
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <span className="whitespace-nowrap text-slate-400">AI ≥</span>
            <select
              value={filters.minAiScore}
              onChange={(e) => update('minAiScore', Number(e.target.value))}
              className="rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-xs font-semibold text-emerald-400 outline-none"
            >
              <option value={0}>ყველა</option>
              <option value={6}>6.0+</option>
              <option value={7}>7.0+</option>
              <option value={8}>8.0+</option>
              <option value={8.5}>8.5+ (ტოპ)</option>
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}
