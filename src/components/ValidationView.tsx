import { useState } from 'react';
import { Play, Square, CheckCircle2 } from 'lucide-react';
import {
  VALIDATION_CASES,
  formatBerWithBound,
  formatCount,
  formatRate,
  theoreticalErrorRates,
} from '../lib/modulation';
import { useModWorker } from '../hooks/useModSim';

interface SimValidationEntry {
  measured: number;
  isZero: boolean;
  upperBound: number;
  errors: number;
  total: number;
  durationMs: number;
}

export function ValidationView() {
  const [bitsPerTest, setBitsPerTest] = useState<number>(1_000_000);
  const [results, setResults] = useState<Record<string, SimValidationEntry>>(
    {}
  );
  const [activeCaseLabel, setActiveCaseLabel] = useState<string | null>(null);
  const worker = useModWorker();

  const runAllValidations = async () => {
    setResults({});
    for (const vc of VALIDATION_CASES) {
      setActiveCaseLabel(vc.label);
      const res = await worker.runSingle(vc.modId, vc.ebN0dB, bitsPerTest, 200);
      if (!res) {
        setActiveCaseLabel(null);
        return;
      }
      const errors =
        vc.metric === 'BER' ? res.bitErrors : res.symbolErrors;
      const total =
        vc.metric === 'BER' ? res.totalBits : res.totalSymbols;
      const info = formatBerWithBound(errors, total);

      setResults((prev) => ({
        ...prev,
        [vc.id]: {
          measured: info.measured,
          isZero: info.isZero,
          upperBound: info.upperBound,
          errors,
          total,
          durationMs: res.durationMs,
        },
      }));
    }
    setActiveCaseLabel(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Analytical & Monte Carlo Validation
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Compares hand-calculated benchmarks, exact theoretical equations, and
            live Web Worker simulation results for three reference points.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="val-bits"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Bits per test:
            </label>
            <select
              id="val-bits"
              value={bitsPerTest}
              onChange={(e) => setBitsPerTest(parseInt(e.target.value, 10))}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md bg-slate-50 text-slate-900"
            >
              <option value={200_000}>200,000</option>
              <option value={500_000}>500,000</option>
              <option value={1_000_000}>1,000,000</option>
              <option value={2_000_000}>2,000,000</option>
              <option value={5_000_000}>5,000,000</option>
            </select>
          </div>

          {worker.running ? (
            <button
              type="button"
              onClick={() => {
                worker.cancel();
                setActiveCaseLabel(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              Cancel ({activeCaseLabel ?? 'running'}{' '}
              {Math.round((worker.progress?.progress ?? 0) * 100)}%)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void runAllValidations()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              Run Validation Suite
            </button>
          )}
        </div>
      </section>

      {/* Main Validation Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-medium">Check Case</th>
                <th className="py-3 px-4 font-medium text-right">Hand Value</th>
                <th className="py-3 px-4 font-medium text-right">Theory</th>
                <th className="py-3 px-4 font-medium text-right">
                  Simulation (Web Worker)
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  % Diff (Sim vs Theory)
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  Errors / Trials
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {VALIDATION_CASES.map((vc) => {
                const thObj = theoreticalErrorRates(vc.modId, vc.ebN0dB);
                const theoryVal = vc.metric === 'BER' ? thObj.ber : thObj.ser;
                const sim = results[vc.id];
                const pctDiff =
                  sim && !sim.isZero
                    ? ((sim.measured - theoryVal) / theoryVal) * 100
                    : null;

                return (
                  <tr key={vc.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-sans font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        {sim && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {vc.label}
                      </div>
                      <div className="text-[11px] font-mono font-normal text-slate-500 mt-0.5">
                        {vc.modId} · {vc.metric} · {vc.ebN0dB} dB Eb/N0
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-700">
                      {vc.handValue.toFixed(5)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-900 font-medium">
                      {theoryVal.toFixed(6)}
                    </td>
                    <td className="py-3.5 px-4 text-right text-blue-700 font-semibold">
                      {sim
                        ? sim.isZero
                          ? `no errors observed (< ${formatRate(sim.upperBound)})`
                          : sim.measured.toFixed(6)
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {pctDiff !== null ? (
                        <span
                          className={
                            Math.abs(pctDiff) <= 5
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {pctDiff >= 0 ? '+' : ''}
                          {pctDiff.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-500">
                      {sim
                        ? `${formatCount(sim.errors)} / ${formatCount(sim.total)}`
                        : 'Pending'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Step-by-Step Hand Calculation Derivations */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {VALIDATION_CASES.map((vc) => (
          <div
            key={vc.id}
            className="bg-white border border-slate-200 rounded-lg p-4 space-y-2"
          >
            <h3 className="text-sm font-semibold text-slate-900">{vc.label}</h3>
            <div className="space-y-1.5 text-[11px] font-mono text-slate-600 leading-relaxed pt-1 border-t border-slate-100">
              {vc.derivation.map((step, i) => (
                <div key={i}>{step}</div>
              ))}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
