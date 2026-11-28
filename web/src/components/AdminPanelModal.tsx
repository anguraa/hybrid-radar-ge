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
} from 'lucide-react';
import { UserProfile, isProActive } from '../types/car';
import { fetchAllProfilesAdmin, setUserPlanAdmin } from '../lib/supabase';

interface AdminPanelModalProps {
  currentUserId: string;
  onClose: () => void;
}

export function AdminPanelModal({ currentUserId, onClose }: AdminPanelModalProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllProfilesAdmin();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'მომხმარებლების ჩატვირთვა ვერ მოხერხდა');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSetPlan = async (target: UserProfile, plan: 'free' | 'pro') => {
    setBusyId(target.id);
    setError(null);
    try {
      await setUserPlanAdmin(target.id, plan, 30);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'განახლება ვერ მოხერხდა');
    } finally {
      setBusyId(null);
    }
  };

  const proCount = users.filter((u) => isProActive(u)).length;
  const tgCount = users.filter((u) => Boolean(u.telegram_chat_id)).length;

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
                ხელმისაწვდომია მხოლოდ ადმინისტრატორისთვის — მართეთ PRO წევრობები 1 კლიკით
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadUsers()}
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
        <div className="grid grid-cols-3 gap-3 border-b border-slate-800/80 bg-slate-950/40 px-5 py-3.5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Users className="h-3.5 w-3.5 text-cyan-400" /> სულ მომხმარებელი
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
        </div>

        {/* Users Table */}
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
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2.5 pr-3 font-semibold">მომხმარებელი</th>
                    <th className="px-3 py-2.5 font-semibold">პაკეტი</th>
                    <th className="px-3 py-2.5 font-semibold">Telegram ID</th>
                    <th className="px-3 py-2.5 font-semibold">ვადა</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">მოქმედება</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {users.map((u) => {
                    const pro = isProActive(u);
                    const isSelf = u.id === currentUserId;
                    const busy = busyId === u.id;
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
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-300">
                          {u.telegram_chat_id || <span className="text-slate-500">არ არის</span>}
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
          )}
        </div>
      </div>
    </div>
  );
}
