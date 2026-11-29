import { useCallback, useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Crown,
  Users,
  Send,
  RefreshCw,
  Loader2,
  AlertCircle,
  CreditCard,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { BillingRequest, UserProfile, isProActive } from '../types/car';
import {
  fetchAllBillingRequestsAdmin,
  fetchAllProfilesAdmin,
  reviewBillingRequestAdmin,
  setUserPlanAdmin,
} from '../lib/supabase';

interface AdminPanelModalProps {
  currentUserId: string;
  onClose: () => void;
}

export function AdminPanelModal({ currentUserId, onClose }: AdminPanelModalProps) {
  const [tab, setTab] = useState<'users' | 'billing'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [billing, setBilling] = useState<BillingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, bList] = await Promise.all([
        fetchAllProfilesAdmin(),
        fetchAllBillingRequestsAdmin(),
      ]);
      setUsers(uList);
      setBilling(bList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'მონაცემების ჩატვირთვა ვერ მოხერხდა');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSetPlan = async (target: UserProfile, plan: 'free' | 'pro') => {
    setBusyKey(`u-${target.id}`);
    setError(null);
    try {
      await setUserPlanAdmin(target.id, plan, 30);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'განახლება ვერ მოხერხდა');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewBilling = async (req: BillingRequest, approve: boolean) => {
    setBusyKey(`b-${req.id}`);
    setError(null);
    try {
      await reviewBillingRequestAdmin(req.id, approve);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'მოთხოვნის დამუშავება ვერ მოხერხდა');
    } finally {
      setBusyKey(null);
    }
  };

  const proCount = users.filter((u) => isProActive(u)).length;
  const tgCount = users.filter((u) => Boolean(u.telegram_chat_id)).length;
  const pendingBillingCount = billing.filter((b) => b.status === 'pending').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-amber-500/30 bg-[#0b1220] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">ადმინ პანელი</h2>
              <p className="text-xs text-slate-400">
                მომხმარებლების, ბილინგის მოთხოვნების და PRO სტატუსების მართვა
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
              title="განახლება"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-800/80 bg-slate-950/40 px-5 py-3.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-cyan-400" /> მომხმარებლები
            </div>
            <div className="mt-1 text-xl font-extrabold text-white">{users.length}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Crown className="h-3.5 w-3.5 text-amber-400" /> აქტიური PRO
            </div>
            <div className="mt-1 text-xl font-extrabold text-emerald-400">{proCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Send className="h-3.5 w-3.5 text-emerald-400" /> მიბმული Telegram
            </div>
            <div className="mt-1 text-xl font-extrabold text-cyan-300">{tgCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <CreditCard className="h-3.5 w-3.5 text-amber-400" /> ახალი გადახდა
            </div>
            <div className="mt-1 text-xl font-extrabold text-amber-300">{pendingBillingCount}</div>
          </div>
        </div>

        {/* Admin Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('users')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              tab === 'users'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            👥 მომხმარებლები ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('billing')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              tab === 'billing'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span>💳 ბილინგის მოთხოვნები</span>
            {pendingBillingCount > 0 && (
              <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {pendingBillingCount}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : tab === 'users' ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">მომხმარებელი</th>
                    <th className="px-3 py-2.5 font-semibold">პაკეტი</th>
                    <th className="px-3 py-2.5 font-semibold">Telegram</th>
                    <th className="px-3 py-2.5 font-semibold">ვადა</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">მოქმედება</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => {
                    const pro = isProActive(u);
                    const isSelf = u.id === currentUserId;
                    const busy = busyKey === `u-${u.id}`;
                    return (
                      <tr key={u.id} className="hover:bg-slate-900/50">
                        <td className="py-3 pr-3">
                          <div className="font-bold text-white">
                            {u.full_name || u.email.split('@')[0]}{' '}
                            {u.role === 'admin' && (
                              <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{u.email}</div>
                        </td>
                        <td className="px-3 py-3">
                          {pro ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-bold text-emerald-300">
                              <Crown className="h-3 w-3" /> PRO
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-semibold text-slate-300">
                              უფასო
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-[11px]">
                          {u.telegram_chat_id ? (
                            <span className="text-emerald-400">✅ დაკავშირებული</span>
                          ) : (
                            <span className="text-slate-500">არ არის</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-400">
                          {u.role === 'admin'
                            ? 'უვადო'
                            : u.pro_expires_at
                              ? new Date(u.pro_expires_at).toLocaleDateString('ka-GE')
                              : '—'}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          {isSelf || u.role === 'admin' ? (
                            <span className="text-[11px] text-slate-500">ადმინი</span>
                          ) : pro ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSetPlan(u, 'free')}
                              className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                            >
                              {busy ? '...' : 'უფასოზე გადაყვანა'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSetPlan(u, 'pro')}
                              className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                            >
                              {busy ? '...' : '👑 PRO ჩართვა (30 დღე)'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : billing.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              გადახდის მოთხოვნები ჯერ არ შემოსულა.
            </div>
          ) : (
            <div className="space-y-2.5">
              {billing.map((req) => {
                const busy = busyKey === `b-${req.id}`;
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">
                        {req.user_email} •{' '}
                        <span className="text-emerald-400">
                          {req.plan_type === 'pro_yearly' ? 'PRO წლიური (99 ₾)' : 'PRO თვიური (9.99 ₾)'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(req.created_at).toLocaleString('ka-GE')}
                        {req.payment_note ? ` • კომენტარი: ${req.payment_note}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {req.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewBilling(req, true)}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> დადასტურება
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReviewBilling(req, false)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> უარყოფა
                          </button>
                        </>
                      ) : req.status === 'approved' ? (
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                          ✅ დადასტურებულია
                        </span>
                      ) : (
                        <span className="rounded-full bg-rose-500/20 px-2.5 py-1 text-[11px] font-bold text-rose-300">
                          ❌ უარყოფილია
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
