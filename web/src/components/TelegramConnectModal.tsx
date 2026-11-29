import { useState } from 'react';
import { X, Send, CheckCircle2, Clock, Zap, Crown, Bell, BellOff, Loader2 } from 'lucide-react';
import { UserProfile, isProActive } from '../types/car';

interface TelegramConnectModalProps {
  profile: UserProfile;
  onClose: () => void;
  onOpenBilling: () => void;
  onToggleEnabled: (enabled: boolean) => Promise<void>;
}

const TELEGRAM_BOT_USERNAME = 'my_hybrid_radar_ge_bot';

export function TelegramConnectModal({
  profile,
  onClose,
  onOpenBilling,
  onToggleEnabled,
}: TelegramConnectModalProps) {
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(profile.telegram_enabled);
  const pro = isProActive(profile);
  const connected = Boolean(profile.telegram_chat_id);

  const deepLinkUrl = `https://t.me/${TELEGRAM_BOT_USERNAME}?start=${encodeURIComponent(profile.id)}`;

  const handleToggle = async () => {
    setBusy(true);
    const next = !enabled;
    try {
      await onToggleEnabled(next);
      setEnabled(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-sky-500/30 bg-[#0b1220] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#229ED9]/20 text-[#29B6F6] ring-1 ring-[#229ED9]/40">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Telegram ბოტთან კავშირი</h2>
              <p className="text-[11px] text-slate-400">@{TELEGRAM_BOT_USERNAME}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Status Card */}
          <div
            className={`rounded-2xl border p-4 ${
              connected
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-sky-500/30 bg-sky-500/10'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">სტატუსი</span>
              {connected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> დაკავშირებულია
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  <Clock className="h-3.5 w-3.5" /> დასაკავშირებელია
                </span>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {connected
                ? 'თქვენი Telegram ოფიციალურად დაკავშირებულია. შენახული ფილტრების მიხედვით ახალი განცხადებები ავტომატურად მოგივათ.'
                : 'დააჭირეთ ქვემოთ ღილაკს და Telegram-ში მიაჭირეთ Start-ს — კავშირი ავტომატურად დამყარდება ყოველგვარი კოდების კოპირების გარეშე.'}
            </p>
          </div>

          {/* Delivery Speed */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
            <div className="flex items-center gap-2">
              {pro ? (
                <Zap className="h-4 w-4 text-emerald-400" />
              ) : (
                <Clock className="h-4 w-4 text-amber-400" />
              )}
              <div>
                <div className="font-bold text-white">
                  {pro ? 'PRO მყისიერი რეჟიმი' : 'უფასო რეჟიმი (30 წთ დაყოვნება)'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {pro
                    ? 'სრული AI შეფასება + ფასდაკლებები + ულიმიტო'
                    : 'დღეში მაქს. 5 შეტყობინება • AI ანალიზის გარეშე'}
                </div>
              </div>
            </div>
            {!pro && (
              <button
                type="button"
                onClick={onOpenBilling}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-300 hover:bg-amber-500/30"
              >
                <Crown className="h-3 w-3" /> PRO
              </button>
            )}
          </div>

          {/* Official Telegram Connect CTA */}
          <a
            href={deepLinkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#229ED9] py-3 text-sm font-extrabold text-white shadow-lg transition hover:bg-[#1d8ec4]"
          >
            <Send className="h-4 w-4" />
            <span>
              {connected ? 'გახსენი Telegram ბოტი' : 'დააკავშირე Telegram (1 კლიკით)'}
            </span>
          </a>

          {/* Pause / Resume Alerts */}
          {connected && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggle()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900 py-2.5 text-xs font-bold text-slate-300 transition hover:border-slate-700 hover:text-white disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : enabled ? (
                <BellOff className="h-4 w-4 text-amber-400" />
              ) : (
                <Bell className="h-4 w-4 text-emerald-400" />
              )}
              <span>{enabled ? 'შეტყობინებების დროებით გამორთვა' : 'შეტყობინებების ჩართვა'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
