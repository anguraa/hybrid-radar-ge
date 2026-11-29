import { useCallback, useEffect, useState } from 'react';
import {
  X,
  Crown,
  Check,
  Lock,
  Zap,
  Sparkles,
  CreditCard,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { BillingPlanType, BillingRequest, UserProfile, isProActive } from '../types/car';
import { createBillingRequest, fetchMyBillingRequests } from '../lib/supabase';

interface BillingModalProps {
  profile: UserProfile | null;
  onClose: () => void;
  onOpenAuth: () => void;
}

export function BillingModal({ profile, onClose, onOpenAuth }: BillingModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<BillingPlanType>('pro_monthly');
  const [paymentNote, setPaymentNote] = useState('');
  const [requests, setRequests] = useState<BillingRequest[]>([]);
  const [loadingReq, setLoadingReq] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const proActive = isProActive(profile);

  const loadHistory = useCallback(async () => {
    if (!profile) return;
    setLoadingReq(true);
    try {
      const list = await fetchMyBillingRequests(profile.id);
      setRequests(list);
    } finally {
      setLoadingReq(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleRequestPro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onOpenAuth();
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await createBillingRequest(profile.id, profile.email, selectedPlan, paymentNote);
      setPaymentNote('');
      setSuccess(
        'გადახდის მოთხოვნა გაიგზავნა! ადმინისტრატორი გადაამოწმებს და რამდენიმე წუთში გაგიაქტიურებთ PRO სტატუსს.'
      );
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'მოთხოვნის გაგზავნა ვერ მოხერხდა');
    } finally {
      setSubmitting(false);
    }
  };

  const freeFeatures = [
    'ყველა მანქანის დათვალიერება საიტზე',
    'განბაჟების ავტომატური კალკულატორი',
    'Telegram შეტყობინებები 30 წუთის დაყოვნებით',
    'დღეში მაქს. 5 შეტყობინება',
  ];

  const proFeatures = [
    '⚡ მყისიერი Telegram ალერტები (დამატებისთანავე)',
    '🤖 100+ წლიანი გამოცდილების AI ექსპერტის სრული ანალიზი (1–10)',
    '⚠️ ფარული რისკები და წითელი ალმები (აირბაგი, ძრავი, კოლოფი, აუქციონი)',
    '📉 ფასის კლების (Price Drop) მყისიერი შეტყობინებები',
    '🔍 1-კლიკით VIN აუქციონის ისტორია (Bidfax / Google VIN)',
    '🚗 ყველა ბრენდი, საწვავი და ულიმიტო პერსონალური ფილტრი',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-800 bg-[#0b1220] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
              <CreditCard className="h-3.5 w-3.5" />
              გამოწერა და ბილინგი
            </div>
            <h2 className="mt-2 text-2xl font-extrabold text-white">
              HybridRadar PRO — იპოვე საუკეთესო მანქანა ყველაზე ადრე
            </h2>
            {profile && (
              <p className="mt-1 text-xs text-slate-400">
                მიმდინარე პაკეტი:{' '}
                <strong className={proActive ? 'text-emerald-400' : 'text-slate-200'}>
                  {profile.role === 'admin'
                    ? '🛡️ ADMIN (უვადო PRO)'
                    : proActive
                      ? `👑 PRO (ვადა: ${
                          profile.pro_expires_at
                            ? new Date(profile.pro_expires_at).toLocaleDateString('ka-GE')
                            : 'უვადო'
                        })`
                      : '🆓 უფასო'}
                </strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Billing Cycle Toggle */}
        <div className="mb-5 flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-2xl border border-slate-800 bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setSelectedPlan('pro_monthly')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                selectedPlan === 'pro_monthly'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ყოველთვიური — 9.99 ₾
            </button>
            <button
              type="button"
              onClick={() => setSelectedPlan('pro_yearly')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                selectedPlan === 'pro_yearly'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>წლიური — 99 ₾</span>
              <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                -17%
              </span>
            </button>
          </div>
        </div>

        {/* Plans Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Free */}
          <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="text-sm font-bold text-slate-300">🆓 უფასო</div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">0 ₾</span>
              <span className="text-xs text-slate-400">/ სამუდამოდ</span>
            </div>
            <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-300">
              {freeFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <span>{f}</span>
                </li>
              ))}
              <li className="flex items-start gap-2 text-slate-500">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>AI ექსპერტის შეფასება და VIN ისტორია დაბლოკილია</span>
              </li>
            </ul>
          </div>

          {/* PRO */}
          <div className="relative flex flex-col rounded-2xl border border-emerald-500/60 bg-gradient-to-b from-emerald-500/15 via-slate-900/80 to-slate-900/80 p-5 shadow-glow">
            <div className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950">
              <Sparkles className="h-3 w-3" /> რეკომენდებული
            </div>
            <div className="text-sm font-bold text-emerald-300">👑 PRO წევრობა</div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">
                {selectedPlan === 'pro_yearly' ? '99 ₾' : '9.99 ₾'}
              </span>
              <span className="text-xs text-slate-300">
                {selectedPlan === 'pro_yearly' ? '/ წელიწადში (2 თვე უფასოდ)' : '/ თვეში'}
              </span>
            </div>

            <ul className="mt-5 flex-1 space-y-2.5 text-xs text-slate-100">
              {proFeatures.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {proActive ? (
              <div className="mt-5 rounded-xl border border-emerald-500/40 bg-emerald-500/20 py-2.5 text-center text-xs font-extrabold text-emerald-300">
                ✅ თქვენი PRO წევრობა აქტიურია
              </div>
            ) : !profile ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="mt-5 w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                ჯერ გაიარეთ რეგისტრაცია
              </button>
            ) : (
              <form onSubmit={handleRequestPro} className="mt-5 space-y-2.5">
                {error && (
                  <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}
                {success && (
                  <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{success}</span>
                  </div>
                )}

                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="გადამხდელის სახელი / კომენტარი (არასავალდებულო)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Crown className="h-4 w-4" />
                  )}
                  <span>
                    მოითხოვე PRO აქტივაცია ({selectedPlan === 'pro_yearly' ? '99 ₾' : '9.99 ₾'})
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Billing History */}
        {profile && (
          <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-200">🧾 გადახდებისა და მოთხოვნების ისტორია</h3>
              {loadingReq && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
            </div>

            {requests.length === 0 ? (
              <p className="text-xs text-slate-500">გადახდის მოთხოვნები ჯერ არ გაქვთ.</p>
            ) : (
              <div className="space-y-2">
                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-white">
                        {r.plan_type === 'pro_yearly' ? 'PRO წლიური' : 'PRO თვიური'} — {r.amount_gel} ₾
                      </span>
                      <span className="ml-2 text-[11px] text-slate-400">
                        {new Date(r.created_at).toLocaleDateString('ka-GE')}
                      </span>
                    </div>
                    {r.status === 'approved' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> დადასტურებულია
                      </span>
                    ) : r.status === 'rejected' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
                        <XCircle className="h-3 w-3" /> უარყოფილია
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                        <Clock className="h-3 w-3" /> განხილვაშია
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
