import {
  Car,
  Flame,
  TrendingDown,
  DollarSign,
  Heart,
  Clock,
} from 'lucide-react';
import { CarListing, ScrapeRunInfo } from '../types/car';

interface StatsBentoProps {
  cars: CarListing[];
  latestRun: ScrapeRunInfo | null;
  isDemoMode: boolean;
}

function formatRelativeTimeKa(iso?: string): string {
  if (!iso) return 'ახლახან';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 2) return 'ახლახან';
  if (diffMin < 60) return `${diffMin} წუთის წინ`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} საათის წინ`;
  return `${Math.round(diffHr / 24)} დღის წინ`;
}

export function StatsBento({ cars, latestRun, isDemoMode }: StatsBentoProps) {
  const activeCars = cars.filter((c) => !c.is_ignored);
  const topDeals = activeCars.filter((c) => c.ai_score >= 8.5);
  const priceDrops = activeCars.filter((c) => c.price_dropped);
  const favorites = activeCars.filter((c) => c.is_favorite);
  const avgLanded =
    activeCars.length > 0
      ? Math.round(
          activeCars.reduce((acc, c) => acc + c.total_landed_price_usd, 0) / activeCars.length
        )
      : 0;

  const cards = [
    {
      label: 'აქტიური შეთავაზებები',
      value: String(activeCars.length),
      sub: 'გაფილტრული ჰიბრიდები',
      icon: Car,
      accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
    },
    {
      label: 'ტოპ ვარიანტები (8.5+)',
      value: String(topDeals.length),
      sub: 'AI რეკომენდაცია',
      icon: Flame,
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      label: 'ფასდაკლებები',
      value: String(priceDrops.length),
      sub: 'ფასი დაეცა ბოლოს',
      icon: TrendingDown,
      accent: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    },
    {
      label: 'საშუალო სრული ფასი',
      value: avgLanded ? `$${avgLanded.toLocaleString()}` : '—',
      sub: 'განბაჟების ჩათვლით',
      icon: DollarSign,
      accent: 'text-violet-400 bg-violet-500/10 border-violet-500/20',
    },
    {
      label: 'ფავორიტები',
      value: String(favorites.length),
      sub: 'შენახული სიაში',
      icon: Heart,
      accent: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    },
    {
      label: 'ბოლო სკანირება',
      value: isDemoMode ? 'დემო' : formatRelativeTimeKa(latestRun?.finished_at),
      sub: isDemoMode ? 'ყოველ 30 წუთში (ავტო)' : `შემოწმდა ${latestRun?.total_scanned ?? 0} მანქანა`,
      icon: Clock,
      accent: 'text-slate-300 bg-slate-500/10 border-slate-500/20',
    },
  ];

  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <div
            key={item.label}
            className="group relative overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/60 p-4 backdrop-blur-md transition hover:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-400">{item.label}</span>
              <span className={`rounded-xl border p-1.5 ${item.accent}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-2xl font-extrabold tracking-tight text-white">
              {item.value}
            </div>
            <div className="mt-1 truncate text-[11px] text-slate-400">{item.sub}</div>
          </div>
        );
      })}
    </section>
  );
}
