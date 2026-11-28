import { X, ExternalLink, Trophy, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { CarListing } from '../types/car';

interface CompareModalProps {
  cars: CarListing[];
  onClose: () => void;
  onRemove: (myautoId: number) => void;
}

export function CompareModal({ cars, onClose, onRemove }: CompareModalProps) {
  if (cars.length === 0) return null;

  const bestScore = Math.max(...cars.map((c) => c.ai_score));
  const lowestPrice = Math.min(...cars.map((c) => c.total_landed_price_usd));
  const lowestMileage = Math.min(...cars.map((c) => c.mileage_km));
  const newestYear = Math.max(...cars.map((c) => c.year));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-slate-800 bg-[#0b1220] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-lg font-extrabold text-white">მანქანების შედარება</h2>
            <p className="text-xs text-slate-400">
              მწვანედ მონიშნულია საუკეთესო მაჩვენებელი თითოეულ კატეგორიაში
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="w-40 py-3 pr-4 text-xs font-semibold text-slate-400">პარამეტრი</th>
                {cars.map((car) => (
                  <th key={car.myauto_id} className="px-3 py-3 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{car.title}</div>
                        <div className="text-xs font-normal text-slate-400">{car.location}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemove(car.myauto_id)}
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                        title="შედარებიდან ამოღება"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">AI შეფასება</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 font-extrabold ${
                        car.ai_score === bestScore
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      {car.ai_score === bestScore && <Trophy className="h-3.5 w-3.5" />}
                      {car.ai_score.toFixed(1)} / 10
                    </span>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">სრული ფასი (განბაჟებით)</td>
                {cars.map((car) => (
                  <td
                    key={car.myauto_id}
                    className={`px-3 py-3 text-base font-extrabold ${
                      car.total_landed_price_usd === lowestPrice
                        ? 'text-emerald-400'
                        : 'text-white'
                    }`}
                  >
                    ${car.total_landed_price_usd.toLocaleString()}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">განბაჟება</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3 text-slate-300">
                    {car.customs_cleared ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> განბაჟებულია
                      </span>
                    ) : (
                      <span className="text-amber-300">
                        +${car.estimated_customs_usd.toLocaleString()} (სავარაუდო)
                      </span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">წელი</td>
                {cars.map((car) => (
                  <td
                    key={car.myauto_id}
                    className={`px-3 py-3 font-semibold ${
                      car.year === newestYear ? 'text-emerald-400' : 'text-slate-200'
                    }`}
                  >
                    {car.year}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">გარბენი</td>
                {cars.map((car) => (
                  <td
                    key={car.myauto_id}
                    className={`px-3 py-3 font-semibold ${
                      car.mileage_km === lowestMileage ? 'text-emerald-400' : 'text-slate-200'
                    }`}
                  >
                    {car.mileage_km.toLocaleString()} კმ
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">ძრავი / საწვავი</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3 text-slate-300">
                    {(car.engine_volume_cc / 1000).toFixed(1)}L {car.fuel_type}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">VIN კოდი</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3 font-mono text-[11px] text-slate-300">
                    {car.vin || <span className="text-slate-500">არ არის</span>}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 align-top font-medium text-slate-400">AI პლუსები</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3 align-top text-slate-300">
                    <ul className="space-y-1">
                      {car.ai_pros_ka.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 align-top font-medium text-slate-400">რისკები / ალმები</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3 align-top">
                    {car.ai_red_flags_ka.length > 0 ? (
                      <ul className="space-y-1 text-rose-300">
                        {car.ai_red_flags_ka.map((f, i) => (
                          <li key={i} className="flex items-start gap-1">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-emerald-400">წითელი ალმები არ არის</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3 pr-4 font-medium text-slate-400">ბმული</td>
                {cars.map((car) => (
                  <td key={car.myauto_id} className="px-3 py-3">
                    <a
                      href={car.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      MyAuto.ge <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
