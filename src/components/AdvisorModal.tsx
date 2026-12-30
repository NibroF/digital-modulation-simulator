import { useMemo, useState } from 'react';
import { X, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import {
  MODULATIONS,
  MODULATION_ORDER,
  SCENARIO_PRESETS,
  calcBandwidth,
  formatRate,
  solveRequiredEbN0dB,
  theoreticalErrorRates,
} from '../lib/modulation';
import { BerSerChart } from './BerSerChart';

interface AdvisorModalProps {
  open: boolean;
  onClose: () => void;
}

export function AdvisorModal({ open, onClose }: AdvisorModalProps) {
  const [presetId, setPresetId] = useState<'rural' | 'campus' | 'short-range'>(
    'rural'
  );

  const preset =
    SCENARIO_PRESETS.find((p) => p.id === presetId) ?? SCENARIO_PRESETS[0];

  const evaluation = useMemo(() => {
    return MODULATION_ORDER.map((id) => {
      const spec = MODULATIONS[id];
      const reqBw = calcBandwidth(preset.requiredRbMbps, preset.alpha, spec.k);
      const berAtLink = theoreticalErrorRates(id, preset.ebN0dB).ber;
      const reqEb = solveRequiredEbN0dB(id, preset.targetBer);
      const snrMargin = preset.ebN0dB - reqEb;

      const meetsBer = berAtLink <= preset.targetBer;
      const meetsBw = reqBw <= preset.bandwidthMHz + 1e-9;
      const passesAll = meetsBer && meetsBw;

      return {
        id,
        spec,
        reqBw,
        berAtLink,
        reqEb,
        snrMargin,
        meetsBer,
        meetsBw,
        passesAll,
      };
    });
  }, [preset]);

  if (!open) return null;

  const winner = evaluation.find((e) => e.id === preset.recommendedMod);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="advisor-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="advisor-title"
              className="text-base sm:text-lg font-semibold text-slate-900"
            >
              Choose the right modulation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Pick a preset link scenario to check which modulation meets its SNR
              and bandwidth limits under AWGN.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {/* Preset Selector */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {SCENARIO_PRESETS.map((p) => {
              const active = p.id === presetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPresetId(p.id)}
                  className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-50/80 border-blue-600 shadow-2xs'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">
                    {p.title}
                  </div>
                  <div className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {p.subtitle}
                  </div>
                  <div className="mt-2.5 text-[11px] font-mono tabular-nums text-slate-700">
                    {p.ebN0dB} dB · {p.bandwidthMHz} MHz · {p.requiredRbMbps} Mbps
                  </div>
                </button>
              );
            })}
          </div>

          {/* Assumed Link Parameters + Recommended Winner */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-semibold text-slate-700 mb-3">
                Assumed Link Parameters ({preset.title})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-[11px] font-sans text-slate-500">
                    Available Eb/N0
                  </div>
                  <div className="text-base font-semibold text-slate-900">
                    {preset.ebN0dB.toFixed(1)} dB
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">
                    Channel Bandwidth
                  </div>
                  <div className="text-base font-semibold text-slate-900">
                    {preset.bandwidthMHz.toFixed(1)} MHz
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">
                    Required Bit Rate
                  </div>
                  <div className="text-base font-semibold text-slate-900">
                    {preset.requiredRbMbps.toFixed(1)} Mbps
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">
                    Target BER
                  </div>
                  <div className="text-base font-semibold text-slate-900">
                    {formatRate(preset.targetBer, 1)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-sans text-slate-500">
                    Roll-off α
                  </div>
                  <div className="text-base font-semibold text-slate-900">
                    {preset.alpha.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-emerald-50/75 border border-emerald-200 rounded-xl p-4">
              <div className="text-xs font-semibold text-emerald-800">
                Recommended Modulation
              </div>
              <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                <span className="text-2xl font-mono font-bold text-slate-900">
                  {preset.recommendedMod}
                </span>
                {winner && (
                  <span className="text-xs font-mono font-medium text-emerald-700">
                    ({winner.snrMargin >= 0 ? '+' : ''}
                    {winner.snrMargin.toFixed(2)} dB margin ·{' '}
                    {winner.reqBw.toFixed(2)} MHz used)
                  </span>
                )}
              </div>
              <ul className="mt-2.5 space-y-1 text-xs text-slate-700 list-disc pl-4 leading-relaxed">
                {preset.rationale.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* AWGN Caveat */}
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-950 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Model limitation — AWGN ignores fading and interference:</strong>{' '}
              {preset.caveat}
            </div>
          </div>

          {/* Curves */}
          <BerSerChart
            modIds={MODULATION_ORDER}
            mode="ebn0"
            xMin={0}
            xMax={20}
            yMinExp={-6}
            showBer
            showSer={false}
            activeXDb={preset.ebN0dB}
            targetBer={preset.targetBer}
            height={300}
            title={`BER Curves for ${preset.title}`}
            subtitle="Vertical line = assumed Eb/N0 · Red dashed line = target BER requirement"
          />

          {/* Constraint Pass/Fail Matrix */}
          <div className="dash-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Modulation</th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      BER at {preset.ebN0dB} dB
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Required Eb/N0
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right">
                      Required B (MHz)
                    </th>
                    <th className="py-2.5 px-4 font-semibold">BER Check</th>
                    <th className="py-2.5 px-4 font-semibold">BW Check</th>
                    <th className="py-2.5 px-4 font-semibold">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {evaluation.map((e) => (
                    <tr
                      key={e.id}
                      className={
                        e.id === preset.recommendedMod
                          ? 'bg-emerald-50/60'
                          : 'hover:bg-slate-50/60'
                      }
                    >
                      <td className="py-2.5 px-4 font-semibold text-slate-900">
                        {e.id}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {formatRate(e.berAtLink)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {e.reqEb.toFixed(2)} dB
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">
                        {e.reqBw.toFixed(2)} MHz
                      </td>
                      <td className="py-2.5 px-4 font-sans">
                        {e.meetsBer ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700">
                            <XCircle className="w-3.5 h-3.5" /> Fail
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-sans">
                        {e.meetsBw ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700">
                            <XCircle className="w-3.5 h-3.5" /> Fail
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-sans font-medium">
                        {e.id === preset.recommendedMod ? (
                          <span className="text-emerald-800">Selected</span>
                        ) : e.passesAll ? (
                          <span className="text-slate-600">Meets criteria</span>
                        ) : (
                          <span className="text-red-700">Does not qualify</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
