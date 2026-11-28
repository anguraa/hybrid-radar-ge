import { useState } from 'react';
import {
  Heart,
  EyeOff,
  Eye,
  ExternalLink,
  Scale,
  Gauge,
  Calendar,
  MapPin,
  Fuel,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  TrendingDown,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Crown,
} from 'lucide-react';
import { AIVerdict, CarListing } from '../types/car';

interface CarCardProps {
  car: CarListing;
  isCompared: boolean;
  canViewAi: boolean;
  onOpenPricing: () => void;
  onToggleFavorite: (myautoId: number) => void;
  onToggleIgnore: (myautoId: number) => void;
  onToggleCompare: (myautoId: number) => void;
}

const VERDICT_META: Record<
  AIVerdict,
  { label: string; badgeClass: string; scoreClass: string }
> = {
  MUST_BUY: {
    label: 'აუცილებლად სანახავი',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    scoreClass: 'from-emerald-400 to-cyan-400 text-slate-950',
  },
  GOOD_DEAL: {
    label: 'კარგი შეთავაზება',
    badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    scoreClass: 'from-cyan-400 to-blue-400 text-slate-950',
  },
  FAIR: {
    label: 'საშუალო',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    scoreClass: 'from-amber-400 to-orange-400 text-slate-950',
  },
  AVOID: {
    label: 'სარისკო',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    scoreClass: 'from-rose-400 to-red-500 text-white',
  },
};

export function CarCard({
  car,
  isCompared,
  canViewAi,
  onOpenPricing,
  onToggleFavorite,
  onToggleIgnore,
  onToggleCompare,
}: CarCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [copiedVin, setCopiedVin] = useState(false);
  const [imgError, setImgError] = useState(false);

  const verdict = VERDICT_META[car.ai_verdict] || VERDICT_META.FAIR;
  const priceDropAmount =
    car.price_dropped && car.previous_price_usd
      ? car.previous_price_usd - car.price_usd
      : 0;

  const handleCopyVin = () => {
    if (!car.vin) return;
    navigator.clipboard.writeText(car.vin).then(() => {
      setCopiedVin(true);
      setTimeout(() => setCopiedVin(false), 1800);
    });
  };

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border bg-slate-900/70 backdrop-blur-md transition duration-200 ${
        isCompared
          ? 'border-cyan-400/70 shadow-glow'
          : 'border-slate-800/90 hover:border-slate-700'
      }`}
    >
      {/* Image Header */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950">
        {car.image_url && !imgError ? (
          <img
            src={car.image_url}
            alt={car.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 text-slate-600">
            <span className="text-sm font-medium">{car.make} {car.model}</span>
          </div>
        )}

        {/* Dark gradient overlay */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/20 to-transparent" />

        {/* Top-left badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-md ${verdict.badgeClass}`}
          >
            <Sparkles className="h-3 w-3" />
            {verdict.label}
          </span>

          {priceDropAmount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 backdrop-blur-md">
              <TrendingDown className="h-3 w-3" />
              -${priceDropAmount.toLocaleString()}
            </span>
          )}
        </div>

        {/* Top-right AI score pill */}
        {canViewAi ? (
          <div
            className={`absolute right-3 top-3 flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-gradient-to-br font-extrabold shadow-lg ${verdict.scoreClass}`}
            title="Gemini AI შეფასება (10-ბალიანი სისტემა)"
          >
            <span className="text-sm leading-none">{car.ai_score.toFixed(1)}</span>
            <span className="text-[9px] font-bold opacity-80">AI</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenPricing}
            title="AI შეფასება ხელმისაწვდომია PRO-ზე"
            className="absolute right-3 top-3 flex h-11 w-11 flex-col items-center justify-center rounded-xl border border-amber-400/50 bg-slate-950/90 text-amber-300 shadow-lg backdrop-blur-md transition hover:bg-amber-500/20"
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="text-[9px] font-bold">PRO</span>
          </button>
        )}

        {/* Bottom-left customs & location badges */}
        <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
          {car.customs_cleared ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5" />
              განბაჟებული
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/80 px-2 py-0.5 text-[11px] font-semibold text-amber-200 backdrop-blur-md">
              განუბაჟებელი (+~${car.estimated_customs_usd.toLocaleString()})
            </span>
          )}

          {car.in_georgia === false ? (
            <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-indigo-950/85 px-2 py-0.5 text-[11px] font-semibold text-indigo-200 backdrop-blur-md">
              🚢 {car.location_name || 'გზაშია'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-600/50 bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md">
              📍 {car.location_name || car.location || 'თბილისი'}
            </span>
          )}
        </div>
      </div>

      {/* Content Body */}
      <div className="flex flex-1 flex-col p-4">
        {/* Title & Pricing */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold leading-snug text-white">{car.title}</h3>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-slate-500" />
              <span>{car.location_name || car.location || 'თბილისი'}</span>
              <span>•</span>
              <span>{car.transmission}</span>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-medium text-slate-400">სრული ფასი</div>
            <div className="text-xl font-extrabold tracking-tight text-emerald-400">
              ${car.total_landed_price_usd.toLocaleString()}
            </div>
            {!car.customs_cleared && (
              <div className="text-[11px] text-slate-400">
                განცხადება: ${car.price_usd.toLocaleString()}
              </div>
            )}
            {car.price_dropped && car.previous_price_usd && (
              <div className="text-[11px] text-slate-500 line-through">
                ${car.previous_price_usd.toLocaleString()}
              </div>
            )}
          </div>
        </div>

        {/* Specs Grid */}
        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 p-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-cyan-400" />
            <span className="font-semibold">{car.year} წ.</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Gauge className="h-3.5 w-3.5 text-cyan-400" />
            <span
              className={`font-semibold ${
                car.mileage_km > 160000 ? 'text-amber-300' : 'text-slate-200'
              }`}
            >
              {Math.round(car.mileage_km / 1000)}k კმ
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Fuel className="h-3.5 w-3.5 text-emerald-400" />
            <span className="truncate font-semibold">
              {(car.engine_volume_cc / 1000).toFixed(1)}L {car.fuel_type === 'Plug-in Hybrid' ? 'PHEV' : 'Hyb'}
            </span>
          </div>
        </div>

        {/* AI Summary (PRO gated) */}
        {canViewAi ? (
          <div className="mt-3 rounded-xl border border-slate-800/70 bg-slate-950/40 p-3">
            <p className="text-xs leading-relaxed text-slate-300">{car.ai_summary_ka}</p>

            {car.ai_red_flags_ka.length > 0 && (
              <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>{car.ai_red_flags_ka[0]}</span>
              </div>
            )}

            {/* Expandable details */}
            {expanded && (
              <div className="mt-3 space-y-2.5 border-t border-slate-800/80 pt-3 text-xs">
                {car.ai_pros_ka.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-bold text-emerald-400">პლუსები:</div>
                    <ul className="space-y-1 text-slate-300">
                      {car.ai_pros_ka.map((pro, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-emerald-400">•</span>
                          <span>{pro}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {car.ai_cons_ka.length > 0 && (
                  <div>
                    <div className="mb-1 text-[11px] font-bold text-amber-400">
                      მინუსები / შესამოწმებელი:
                    </div>
                    <ul className="space-y-1 text-slate-300">
                      {car.ai_cons_ka.map((con, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-amber-400">•</span>
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {car.ai_red_flags_ka.length > 1 && (
                  <div>
                    <div className="mb-1 text-[11px] font-bold text-rose-400">წითელი ალმები:</div>
                    <ul className="space-y-1 text-rose-200">
                      {car.ai_red_flags_ka.map((flag, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="text-rose-400">!</span>
                          <span>{flag}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {car.vin && (
                  <div className="space-y-1.5 rounded-lg bg-slate-900 px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-slate-300">VIN: {car.vin}</span>
                      <button
                        type="button"
                        onClick={handleCopyVin}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:text-cyan-300"
                      >
                        {copiedVin ? (
                          <>
                            <Check className="h-3 w-3" /> დაკოპირდა
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> კოპირება
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(car.vin)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-cyan-300 hover:bg-slate-700"
                      >
                        🔍 Google VIN
                      </a>
                      <a
                        href={`https://bidfax.info/?s=${encodeURIComponent(car.vin)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-slate-700"
                      >
                        🚗 Bidfax აუქციონი
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-400 transition hover:text-cyan-300"
            >
              {expanded ? (
                <>
                  აკეცვა <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  სრული AI ანალიზი და VIN <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="relative mt-3 overflow-hidden rounded-xl border border-amber-500/30 bg-slate-950/60 p-3">
            <p className="select-none text-xs leading-relaxed text-slate-400 blur-[4px]">
              AI ექსპერტის შეფასება, ფარული რისკები, აირბაგისა და აუქციონის შემოწმება, ჰიბრიდული
              ბატარეის რეკომენდაცია და VIN ისტორია.
            </p>
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/40 p-2">
              <button
                type="button"
                onClick={onOpenPricing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-200 backdrop-blur-md transition hover:bg-amber-500/30"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                <span>განბლოკე AI შეფასება (9.99 ₾/თვე)</span>
              </button>
            </div>
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-auto flex items-center justify-between gap-2 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(car.myauto_id)}
              title={car.is_favorite ? 'ფავორიტებიდან ამოშლა' : 'ფავორიტებში დამატება'}
              className={`rounded-xl border p-2 transition ${
                car.is_favorite
                  ? 'border-rose-500/50 bg-rose-500/20 text-rose-400'
                  : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-rose-300'
              }`}
            >
              <Heart className={`h-4 w-4 ${car.is_favorite ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onToggleCompare(car.myauto_id)}
              title="შედარებაში დამატება (მაქს. 3)"
              className={`rounded-xl border p-2 transition ${
                isCompared
                  ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-300'
                  : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700 hover:text-cyan-300'
              }`}
            >
              <Scale className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onToggleIgnore(car.myauto_id)}
              title={car.is_ignored ? 'აღდგენა' : 'დამალვა'}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-slate-400 transition hover:border-slate-700 hover:text-slate-200"
            >
              {car.is_ignored ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>

          <a
            href={car.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <span>MyAuto.ge-ზე ნახვა</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}
