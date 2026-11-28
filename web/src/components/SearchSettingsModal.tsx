import { useState } from 'react';
import {
  X,
  Save,
  Sliders,
  MapPin,
  Ship,
  ShieldCheck,
  Car,
  Sparkles,
  RotateCcw,
  Loader2,
  AlertCircle,
  Send,
  Crown,
} from 'lucide-react';
import {
  ALL_TARGET_MODELS,
  AVAILABLE_REGIONS,
  DEFAULT_SEARCH_SETTINGS,
  SearchSettings,
  SettingsCustomsFilter,
  SettingsLocationFilter,
} from '../types/car';

interface SearchSettingsModalProps {
  userId?: string | null;
  initialSettings: SearchSettings;
  initialTelegramChatId: string;
  initialTelegramEnabled: boolean;
  isPro: boolean;
  isDemoMode: boolean;
  onClose: () => void;
  onOpenPricing: () => void;
  onSave: (
    settings: SearchSettings,
    telegramChatId: string,
    telegramEnabled: boolean
  ) => Promise<void>;
}

const TELEGRAM_BOT_USERNAME = 'my_hybrid_radar_ge_bot';
const FREE_MAX_MODELS = 2;

export function SearchSettingsModal({
  userId,
  initialSettings,
  initialTelegramChatId,
  initialTelegramEnabled,
  isPro,
  isDemoMode,
  onClose,
  onOpenPricing,
  onSave,
}: SearchSettingsModalProps) {
  const [draft, setDraft] = useState<SearchSettings>({ ...initialSettings });
  const [telegramChatId, setTelegramChatId] = useState(initialTelegramChatId);
  const [telegramEnabled, setTelegramEnabled] = useState(initialTelegramEnabled);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleRegion = (region: string) => {
    setDraft((prev) => {
      if (region === 'ყველა') {
        return { ...prev, regions: ['ყველა'] };
      }
      const withoutAll = prev.regions.filter((r) => r !== 'ყველა');
      const exists = withoutAll.includes(region);
      const next = exists
        ? withoutAll.filter((r) => r !== region)
        : [...withoutAll, region];
      return { ...prev, regions: next.length > 0 ? next : ['ყველა'] };
    });
  };

  const toggleModel = (model: string) => {
    setDraft((prev) => {
      const exists = prev.target_models.includes(model);
      if (!exists && !isPro && prev.target_models.length >= FREE_MAX_MODELS) {
        setError(`უფასო პაკეტზე მაქსიმუმ ${FREE_MAX_MODELS} მოდელის არჩევაა შესაძლებელი. ულიმიტოსთვის გადადით PRO-ზე.`);
        return prev;
      }
      setError(null);
      const next = exists
        ? prev.target_models.filter((m) => m !== model)
        : [...prev.target_models, model];
      return { ...prev, target_models: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (draft.target_models.length === 0) {
      setError('აირჩიეთ მინიმუმ ერთი ჰიბრიდული მოდელი.');
      return;
    }
    if (draft.min_price_usd > draft.max_price_usd) {
      setError('მინიმალური ფასი არ შეიძლება აღემატებოდეს მაქსიმალურ ფასს.');
      return;
    }
    if (draft.min_year > draft.max_year) {
      setError('მინიმალური წელი არ შეიძლება აღემატებოდეს მაქსიმალურ წელს.');
      return;
    }

    const normalized: SearchSettings = {
      ...draft,
      stretch_budget_usd: Math.max(draft.max_price_usd, draft.stretch_budget_usd),
    };

    setSaving(true);
    try {
      await onSave(normalized, telegramChatId.trim(), telegramEnabled);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'შენახვისას მოხდა შეცდომა');
    } finally {
      setSaving(false);
    }
  };

  const customsOptions: { id: SettingsCustomsFilter; label: string }[] = [
    { id: 'all', label: 'ყველა' },
    { id: 'cleared', label: 'მხოლოდ განბაჟებული' },
    { id: 'not_cleared', label: 'განუბაჟებელი' },
  ];

  const locationOptions: { id: SettingsLocationFilter; label: string }[] = [
    { id: 'all', label: 'ყველა' },
    { id: 'georgia', label: 'საქართველოშია' },
    { id: 'abroad', label: 'გზაშია / საზღვარგარეთ' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-800 bg-[#0b1220] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">ძებნის პარამეტრები</h2>
              <p className="text-xs text-slate-400">
                {isDemoMode
                  ? 'დემო რეჟიმი — პარამეტრები ინახება ბრაუზერში'
                  : 'ინახება Supabase-ში — GitHub ბოტი ყოველ 30 წუთში ამ წესებით ეძებს'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Plan Banner + Personal Telegram Link */}
          <div className="space-y-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                <Send className="h-4 w-4" />
                <span>პერსონალური Telegram შეტყობინებები</span>
              </div>
              {isPro ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                  <Crown className="h-3 w-3" /> PRO — მყისიერი (10 წთ)
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30"
                >
                  <Crown className="h-3 w-3" /> უფასო (30 წთ დაყოვნება) → PRO
                </button>
              )}
            </div>

            {/* 1-Click Telegram Deep Link */}
            {userId && !isDemoMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-slate-950/70 p-3">
                <div className="text-xs text-slate-300">
                  {telegramChatId ? (
                    <span className="font-semibold text-emerald-300">
                      ✅ Telegram მიბმულია (ID: {telegramChatId})
                    </span>
                  ) : (
                    <span>დააჭირეთ ღილაკს და Telegram-ში მიაჭირეთ <b>Start</b>-ს — ავტომატურად მიებმება!</span>
                  )}
                </div>
                <a
                  href={`https://t.me/${TELEGRAM_BOT_USERNAME}?start=${encodeURIComponent(userId)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-cyan-300"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>🔗 მიაბი Telegram (1 კლიკით)</span>
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] text-slate-400">
                  ან ჩაწერეთ Telegram Chat ID ხელით (არასავალდებულო)
                </span>
                <input
                  type="text"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="ავტომატურად შეივსება Start-ზე დაჭერისას"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-sm text-white placeholder-slate-600 outline-none focus:border-cyan-500"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 sm:mt-5">
                <span className="text-xs font-semibold text-slate-300">ჩართულია</span>
                <input
                  type="checkbox"
                  checked={telegramEnabled}
                  onChange={(e) => setTelegramEnabled(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>
          </div>

          {/* Budget */}
          <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <div className="text-xs font-bold text-slate-200">💵 ბიუჯეტი (სრული ფასი განბაჟებით, $)</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">მინ. ფასი ($)</span>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  step={250}
                  value={draft.min_price_usd}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, min_price_usd: Math.max(0, Number(e.target.value)) }))
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-emerald-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">მაქს. ბიუჯეტი ($)</span>
                <input
                  type="number"
                  min={2000}
                  max={50000}
                  step={250}
                  value={draft.max_price_usd}
                  onChange={(e) => {
                    const val = Math.max(2000, Number(e.target.value));
                    setDraft((p) => ({
                      ...p,
                      max_price_usd: val,
                      stretch_budget_usd: Math.max(val, p.stretch_budget_usd),
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-emerald-400 outline-none focus:border-emerald-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Stretch (AI 8.5+ ტოპ)</span>
                <input
                  type="number"
                  min={2000}
                  max={55000}
                  step={250}
                  value={draft.stretch_budget_usd}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      stretch_budget_usd: Math.max(2000, Number(e.target.value)),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-cyan-400 outline-none focus:border-cyan-500"
                />
              </label>
            </div>
          </div>

          {/* Year & Mileage */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
              <div className="text-xs font-bold text-slate-200">📅 გამოშვების წელი</div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">დან</span>
                  <input
                    type="number"
                    min={2005}
                    max={2026}
                    value={draft.min_year}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, min_year: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">მდე</span>
                  <input
                    type="number"
                    min={2005}
                    max={2027}
                    value={draft.max_year}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, max_year: Number(e.target.value) }))
                    }
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-emerald-500"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span>🛣️ მაქს. გარბენი</span>
                <span className="text-emerald-400">
                  {draft.max_mileage_km.toLocaleString()} კმ
                </span>
              </div>
              <input
                type="range"
                min={50000}
                max={300000}
                step={10000}
                value={draft.max_mileage_km}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, max_mileage_km: Number(e.target.value) }))
                }
                className="w-full cursor-pointer accent-emerald-500"
              />
              <input
                type="number"
                min={10000}
                max={400000}
                step={5000}
                value={draft.max_mileage_km}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, max_mileage_km: Number(e.target.value) }))
                }
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-200 outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Customs & Location Toggles */}
          <div className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>განბაჟება</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950 p-1">
                {customsOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, customs_filter: opt.id }))}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                      draft.customs_filter === opt.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Ship className="h-4 w-4 text-cyan-400" />
                <span>მდებარეობა</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950 p-1">
                {locationOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, location_filter: opt.id }))}
                    className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                      draft.location_filter === opt.id
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Regions multi-select (when not strictly abroad) */}
            {draft.location_filter !== 'abroad' && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <MapPin className="h-4 w-4 text-emerald-400" />
                  <span>რეგიონი / ქალაქი (საქართველოში)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AVAILABLE_REGIONS.map((region) => {
                    const selected = draft.regions.includes(region);
                    return (
                      <button
                        key={region}
                        type="button"
                        onClick={() => toggleRegion(region)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        {region}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Target Models */}
          <div className="space-y-2.5 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Car className="h-4 w-4 text-cyan-400" />
                <span>სამიზნე ჰიბრიდული მოდელები</span>
              </div>
              <span className="text-[11px] text-slate-400">
                არჩეულია: {draft.target_models.length}/{ALL_TARGET_MODELS.length}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_TARGET_MODELS.map((model) => {
                const checked = draft.target_models.includes(model);
                return (
                  <label
                    key={model}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      checked
                        ? 'border-cyan-500/40 bg-cyan-500/10 text-white'
                        : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModel(model)}
                      className="h-4 w-4 rounded accent-emerald-500"
                    />
                    <span>{model}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Min AI Score */}
          <div className="space-y-2 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-slate-200">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-400" />
                მინიმალური AI შეფასება (Telegram შეტყობინებისთვის)
              </span>
              <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-sm font-extrabold text-emerald-300">
                {draft.min_ai_score.toFixed(1)} / 10
              </span>
            </div>
            <input
              type="range"
              min={5.0}
              max={9.5}
              step={0.5}
              value={draft.min_ai_score}
              onChange={(e) =>
                setDraft((p) => ({ ...p, min_ai_score: Number(e.target.value) }))
              }
              className="w-full cursor-pointer accent-emerald-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>5.0 (ბევრი შეტყობინება)</span>
              <span>7.0 (რეკომენდებული)</span>
              <span>9.0+ (მხოლოდ ტოპ)</span>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => setDraft({ ...DEFAULT_SEARCH_SETTINGS })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-400 transition hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              სტანდარტულზე დაბრუნება
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:text-white"
              >
                გაუქმება
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>💾 შენახვა</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
