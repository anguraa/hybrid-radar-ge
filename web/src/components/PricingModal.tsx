import { X, Crown, Check, Lock, Zap, Sparkles } from 'lucide-react';
import { UserProfile, isProActive } from '../types/car';

interface PricingModalProps {
  profile: UserProfile | null;
  onClose: () => void;
  onOpenAuth: () => void;
}

export function PricingModal({ profile, onClose, onOpenAuth }: PricingModalProps) {
  const alreadyPro = isProActive(profile);

  const freeFeatures = [
    'მანქანების ნახვა ვებ-პანელზე',
    'განბაჟების ავტომატური კალკულატორი',
    'მაქსიმუმ 2 ჰიბრიდული მოდელი',
    'Telegram შეტყობინება 30 წუთის დაყოვნებით',
    'დღეში მაქს. 5 შეტყობინება',
  ];

  const proFeatures = [
    '⚡ მყისიერი Telegram შეტყობინება (დამატებისთანავე)',
    '🤖 სრული Gemini AI შეფასება (1–10 ქულა, პლუსები, წითელი ალმები)',
    '📉 ფასის დაწევის (Price Drop) მყისიერი ალერტები',
    '🚗 ულიმიტო მოდელები და პერსონალური ფილტრები',
    '🔍 1-კლიკით VIN აუქციონის შემოწმების ბმულები',
    '❤️ ულიმიტო ფავორიტები და შედარება',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-800 bg-[#0b1220] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
              <Crown className="h-3.5 w-3.5" />
              HybridRadar PRO
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-white">
              იპოვე საუკეთესო ჰიბრიდი გადამყიდველებზე ადრე
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              აირჩიე შენთვის სასურველი პაკეტი — გაუქმება შესაძლებელია ნებისმიერ დროს
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Free Tier */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="text-sm font-bold text-slate-300">🆓 უფასო</div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">0 ₾</span>
              <span className="text-xs text-slate-400">/ სამუდამოდ</span>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              იდეალურია ბაზრის დასათვალიერებლად და ფასების შესასწავლად.
            </p>

            <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-300">
              {freeFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <span>{feat}</span>
                </li>
              ))}
              <li className="flex items-start gap-2 text-slate-500">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>AI ექსპერტის შეფასება და წითელი ალმები დაფარულია</span>
              </li>
            </ul>

            <button
              type="button"
              onClick={profile ? onClose : onOpenAuth}
              className="mt-6 w-full rounded-xl border border-slate-700 bg-slate-800/80 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-800"
            >
              {profile ? 'მიმდინარე პაკეტი' : 'უფასოდ დაწყება'}
            </button>
          </div>

          {/* PRO Tier */}
          <div className="relative flex flex-col rounded-2xl border border-emerald-500/60 bg-gradient-to-b from-emerald-500/15 via-slate-900/80 to-slate-900/80 p-5 shadow-glow">
            <div className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950">
              <Sparkles className="h-3 w-3" /> პოპულარული
            </div>

            <div className="text-sm font-bold text-emerald-300">👑 PRO წევრობა</div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">9.99 ₾</span>
              <span className="text-xs text-slate-300">/ თვეში</span>
            </div>
            <p className="mt-2 text-xs text-slate-300">
              მაქსიმალური სისწრაფე, სრული AI ანალიზი და 0 გამოტოვებული შეთავაზება.
            </p>

            <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-100">
              {proFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            {alreadyPro ? (
              <div className="mt-6 rounded-xl border border-emerald-500/40 bg-emerald-500/20 py-2.5 text-center text-xs font-extrabold text-emerald-300">
                ✅ თქვენ უკვე ხართ PRO წევრი
              </div>
            ) : !profile ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-6 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
              >
                ჯერ გაიარეთ რეგისტრაცია
              </button>
            ) : (
              <div className="mt-6 space-y-2 rounded-xl border border-emerald-500/30 bg-slate-950/70 p-3 text-xs text-slate-200">
                <div className="font-bold text-emerald-300">⚡ PRO-ს აქტივაცია (2 წუთში):</div>
                <p className="leading-relaxed text-slate-300">
                  მიწერეთ ადმინისტრატორს თქვენი ელფოსტა (
                  <code className="rounded bg-slate-800 px-1 text-emerald-300">
                    {profile.email}
                  </code>
                  ) — გადახდისთანავე PRO გააქტიურდება 30 დღით.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
