import {
  Search,
  RotateCcw,
  Save,
  Loader2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useState } from 'react';
import {
  AVAILABLE_REGIONS,
  SearchSettings,
  SettingsCustomsFilter,
  SettingsLocationFilter,
  SortOption,
  ViewTab,
} from '../types/car';
import {
  FUEL_TYPE_OPTIONS,
  MYAUTO_MAKES_CATALOG,
  TRANSMISSION_OPTIONS,
} from '../data/myautoCatalog';

export interface MyAutoFilterBarProps {
  search: string;
  sortBy: SortOption;
  tab: ViewTab;
  settings: SearchSettings;
  saving: boolean;
  isLoggedIn: boolean;
  isPro: boolean;
  counts: {
    all: number;
    favorites: number;
    price_drops: number;
    ignored: number;
  };
  onSearchChange: (q: string) => void;
  onSortChange: (sort: SortOption) => void;
  onTabChange: (tab: ViewTab) => void;
  onSettingsChange: (next: SearchSettings) => void;
  onSaveForTelegram: () => Promise<void>;
  onReset: () => void;
}

export function FilterBar({
  search,
  sortBy,
  tab,
  settings,
  saving,
  isLoggedIn,
  isPro,
  counts,
  onSearchChange,
  onSortChange,
  onTabChange,
  onSettingsChange,
  onSaveForTelegram,
  onReset,
}: MyAutoFilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(true);

  const selectedMake =
    settings.makes.length === 1 && settings.makes[0] !== 'ყველა' ? settings.makes[0] : 'ყველა';

  const makeEntry = MYAUTO_MAKES_CATALOG.find((m) => m.make === selectedMake);
  const availableModelsForMake = makeEntry ? makeEntry.models : [];

  const selectedModel =
    settings.target_models.length === 1 ? settings.target_models[0] : 'ყველა';

  const selectedFuel =
    settings.fuel_types.length === 1 && settings.fuel_types[0] !== 'ყველა'
      ? settings.fuel_types[0]
      : 'ყველა';

  const selectedRegion =
    settings.regions.length === 1 && settings.regions[0] !== 'ყველა'
      ? settings.regions[0]
      : 'ყველა';

  const handleMakeChange = (makeVal: string) => {
    if (makeVal === 'ყველა') {
      onSettingsChange({
        ...settings,
        makes: ['ყველა'],
        target_models: [],
      });
    } else {
      onSettingsChange({
        ...settings,
        makes: [makeVal],
        target_models: [],
      });
    }
  };

  const handleModelChange = (modelVal: string) => {
    if (modelVal === 'ყველა') {
      onSettingsChange({ ...settings, target_models: [] });
    } else {
      const fullLabel = selectedMake !== 'ყველა' ? `${selectedMake} ${modelVal}` : modelVal;
      onSettingsChange({ ...settings, target_models: [fullLabel] });
    }
  };

  const handleFuelChange = (fuelVal: string) => {
    onSettingsChange({
      ...settings,
      fuel_types: fuelVal === 'ყველა' ? ['ყველა'] : [fuelVal],
    });
  };

  const handleRegionChange = (regionVal: string) => {
    onSettingsChange({
      ...settings,
      regions: regionVal === 'ყველა' ? ['ყველა'] : [regionVal],
    });
  };

  const tabs: { id: ViewTab; label: string; count: number }[] = [
    { id: 'all', label: 'ყველა', count: counts.all },
    { id: 'favorites', label: 'ფავორიტები', count: counts.favorites },
    { id: 'price_drops', label: 'ფასდაკლება', count: counts.price_drops },
    { id: 'ignored', label: 'დამალული', count: counts.ignored },
  ];

  const customsOptions: { id: SettingsCustomsFilter; label: string }[] = [
    { id: 'all', label: 'ყველა' },
    { id: 'cleared', label: 'განბაჟებული' },
    { id: 'not_cleared', label: 'განუბაჟებელი' },
  ];

  const locationOptions: { id: SettingsLocationFilter; label: string }[] = [
    { id: 'all', label: 'ყველა' },
    { id: 'georgia', label: 'საქართველოშია' },
    { id: 'abroad', label: 'გზაშია' },
  ];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4 shadow-xl backdrop-blur-md">
      {/* Row 1: Tabs + Search + Sort + Reset */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-950/75 p-1">
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {item.count}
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
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ძებნა (მარკა, მოდელი, ქალაქი, VIN, აღწერა)..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-emerald-500/60"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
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
              onClick={() => setShowAdvanced((v) => !v)}
              title="დეტალური ფილტრები"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:text-white"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
              {showAdvanced ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              title="ფილტრების გასუფთავება"
              className="rounded-xl border border-slate-800 bg-slate-950/80 p-2 text-slate-400 transition hover:border-slate-700 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2 & 3: MyAuto.ge Full Search Panel */}
      {showAdvanced && (
        <div className="space-y-3 border-t border-slate-800/80 pt-3.5">
          {/* Primary MyAuto Dropdowns */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {/* Make */}
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">მარკა</span>
              <select
                value={selectedMake}
                onChange={(e) => handleMakeChange(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70"
              >
                <option value="ყველა">ყველა მარკა</option>
                {MYAUTO_MAKES_CATALOG.map((item) => (
                  <option key={item.make} value={item.make}>
                    {item.make}
                  </option>
                ))}
              </select>
            </label>

            {/* Model */}
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">მოდელი</span>
              <select
                value={
                  selectedModel !== 'ყველა' && selectedMake !== 'ყველა'
                    ? selectedModel.replace(`${selectedMake} `, '')
                    : 'ყველა'
                }
                disabled={selectedMake === 'ყველა'}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="ყველა">
                  {selectedMake === 'ყველა' ? 'ჯერ აირჩიეთ მარკა' : 'ყველა მოდელი'}
                </option>
                {availableModelsForMake.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            {/* Fuel Type */}
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">საწვავის ტიპი</span>
              <select
                value={selectedFuel}
                onChange={(e) => handleFuelChange(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70"
              >
                {FUEL_TYPE_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Transmission */}
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">გადაცემათა კოლოფი</span>
              <select
                value={settings.transmission_filter || 'all'}
                onChange={(e) =>
                  onSettingsChange({ ...settings, transmission_filter: e.target.value })
                }
                className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70"
              >
                {TRANSMISSION_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Price Min - Max */}
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">ფასი ($, განბაჟებით)</span>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={250000}
                  step={500}
                  value={settings.min_price_usd || ''}
                  placeholder="დან"
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      min_price_usd: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-white placeholder-slate-500 outline-none focus:border-emerald-500/70"
                />
                <input
                  type="number"
                  min={1000}
                  max={250000}
                  step={500}
                  value={settings.max_price_usd || ''}
                  placeholder="მდე"
                  onChange={(e) => {
                    const maxVal = Math.max(1000, Number(e.target.value) || 11000);
                    onSettingsChange({
                      ...settings,
                      max_price_usd: maxVal,
                      stretch_budget_usd: Math.max(maxVal, maxVal + 500),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-emerald-400 placeholder-slate-500 outline-none focus:border-emerald-500/70"
                />
              </div>
            </div>

            {/* Year Min - Max */}
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-slate-400">გამოშვების წელი</span>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="number"
                  min={1995}
                  max={2026}
                  value={settings.min_year}
                  placeholder="დან"
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      min_year: Math.max(1995, Number(e.target.value) || 2005),
                    })
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70"
                />
                <input
                  type="number"
                  min={1995}
                  max={2027}
                  value={settings.max_year}
                  placeholder="მდე"
                  onChange={(e) =>
                    onSettingsChange({
                      ...settings,
                      max_year: Math.min(2027, Number(e.target.value) || 2026),
                    })
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-2 text-xs font-semibold text-white outline-none focus:border-emerald-500/70"
                />
              </div>
            </div>
          </div>

          {/* Secondary Row: Mileage + Customs + Location + Region + AI Score + Save CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Max Mileage */}
              <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-xs">
                <span className="text-slate-400">გარბენი ≤</span>
                <select
                  value={settings.max_mileage_km}
                  onChange={(e) =>
                    onSettingsChange({ ...settings, max_mileage_km: Number(e.target.value) })
                  }
                  className="bg-transparent font-bold text-slate-100 outline-none"
                >
                  <option className="bg-slate-900" value={100000}>100,000 კმ</option>
                  <option className="bg-slate-900" value={150000}>150,000 კმ</option>
                  <option className="bg-slate-900" value={200000}>200,000 კმ</option>
                  <option className="bg-slate-900" value={250000}>250,000 კმ</option>
                  <option className="bg-slate-900" value={350000}>350,000 კმ</option>
                  <option className="bg-slate-900" value={999999}>ულიმიტო</option>
                </select>
              </label>

              {/* Customs toggle */}
              <div className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-950/80 p-0.5">
                {customsOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSettingsChange({ ...settings, customs_filter: opt.id })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      settings.customs_filter === opt.id
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Location toggle */}
              <div className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-slate-950/80 p-0.5">
                {locationOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSettingsChange({ ...settings, location_filter: opt.id })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      settings.location_filter === opt.id
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Region */}
              {settings.location_filter !== 'abroad' && (
                <select
                  value={selectedRegion}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-500/60"
                >
                  {AVAILABLE_REGIONS.map((r) => (
                    <option key={r} value={r}>
                      📍 {r === 'ყველა' ? 'ყველა ქალაქი' : r}
                    </option>
                  ))}
                </select>
              )}

              {/* Min AI Score (PRO) */}
              {isPro && (
                <label className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/80 px-2.5 py-1.5 text-xs">
                  <span className="text-slate-400">AI ≥</span>
                  <select
                    value={settings.min_ai_score}
                    onChange={(e) =>
                      onSettingsChange({ ...settings, min_ai_score: Number(e.target.value) })
                    }
                    className="bg-transparent font-bold text-emerald-400 outline-none"
                  >
                    <option className="bg-slate-900" value={5}>5.0+</option>
                    <option className="bg-slate-900" value={6}>6.0+</option>
                    <option className="bg-slate-900" value={7}>7.0+</option>
                    <option className="bg-slate-900" value={8}>8.0+</option>
                    <option className="bg-slate-900" value={8.5}>8.5+ (ტოპ)</option>
                  </select>
                </label>
              )}
            </div>

            {/* Save Search Filter for Telegram Bot */}
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSaveForTelegram()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>
                {isLoggedIn
                  ? 'შეინახე პარამეტრები (Telegram-ისთვის)'
                  : 'შეინახე ფილტრი Telegram-ისთვის'}
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
