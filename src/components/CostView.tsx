import { useMemo, useState } from 'react';
import {
  COMPLEXITY_ASSUMPTIONS,
  MODULATIONS,
  MODULATION_ORDER,
  calcBandwidth,
  dbToLinear,
  formatRate,
  solveRequiredEbN0dB,
} from '../lib/modulation';

const BER_OPTIONS = [
  { label: '10⁻²', value: 1e-2 },
  { label: '10⁻³', value: 1e-3 },
  { label: '10⁻⁴', value: 1e-4 },
  { label: '10⁻⁵', value: 1e-5 },
  { label: '10⁻⁶', value: 1e-6 },
];

export function CostView() {
  const [targetBer, setTargetBer] = useState<number>(1e-4);
  const [rbMbps, setRbMbps] = useState<number>(20);
  const [alpha, setAlpha] = useState<number>(0.25);

  const [w1, setW1] = useState<number>(1.0); // power (linear Eb/N0)
  const [w2, setW2] = useState<number>(0.8); // bandwidth (MHz)
  const [w3, setW3] = useState<number>(2.5); // complexity assumption

  const rows = useMemo(() => {
    const computed = MODULATION_ORDER.map((id) => {
      const spec = MODULATIONS[id];
      const reqEbDb = solveRequiredEbN0dB(id, targetBer);
      const reqEbLin = dbToLinear(reqEbDb);
      const bwMHz = calcBandwidth(rbMbps, alpha, spec.k);
      const complexity = COMPLEXITY_ASSUMPTIONS[id];

      const powerTerm = w1 * reqEbLin;
      const bwTerm = w2 * bwMHz;
      const compTerm = w3 * complexity;
      const score = powerTerm + bwTerm + compTerm;

      return {
        id,
        spec,
        reqEbDb,
        reqEbLin,
        bwMHz,
        complexity,
        powerTerm,
        bwTerm,
        compTerm,
        score,
      };
    });
    const minScore = Math.min(...computed.map((r) => r.score));
    return computed.map((r) => ({ ...r, isLowest: r.score === minScore }));
  }, [targetBer, rbMbps, alpha, w1, w2, w3]);

  const maxScore = Math.max(...rows.map((r) => r.score), 1);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Assumption Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3.5 text-xs text-amber-950 leading-relaxed">
        <strong>Assumptions, not simulation results:</strong> The composite score
        and hardware complexity ratings (BPSK = 1, QPSK = 2, 8-PSK = 3, 16-PSK =
        4, 16-QAM = 5) are illustrative engineering assumptions for trade-off
        discussion. Required Eb/N0 values are solved from the theoretical BER
        equations, and bandwidth follows B = (1+α)·Rb/k.
      </div>

      {/* Controls */}
      <section className="dash-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-3.5 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Cost & Trade-Off Analysis (Illustrative Score)
            </h2>
            <p className="text-xs font-mono text-slate-600 mt-1">
              score = w₁·(linear required Eb/N0) + w₂·(bandwidth in MHz) +
              w₃·(complexity)
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setW1(1.0);
              setW2(0.8);
              setW3(2.5);
              setTargetBer(1e-4);
              setRbMbps(20);
              setAlpha(0.25);
            }}
            className="text-xs font-semibold text-blue-600 hover:text-blue-800 whitespace-nowrap cursor-pointer"
          >
            Reset defaults
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Weights */}
          <div className="space-y-4">
            <div className="text-xs font-semibold text-slate-800">
              Editable Cost Weights (Assumptions)
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">
                  w₁ — Power (linear Eb/N0)
                </label>
                <span className="font-mono font-semibold tabular-nums text-blue-700">
                  {w1.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={w1}
                onChange={(e) => setW1(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 mt-0.5">
                Higher values penalize power-hungry schemes.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">
                  w₂ — Spectrum (MHz)
                </label>
                <span className="font-mono font-semibold tabular-nums text-emerald-700">
                  {w2.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={w2}
                onChange={(e) => setW2(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 mt-0.5">
                Higher values penalize wide bandwidth usage.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label className="font-medium text-slate-700">
                  w₃ — Complexity (1–5)
                </label>
                <span className="font-mono font-semibold tabular-nums text-amber-700">
                  {w3.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={0.5}
                value={w3}
                onChange={(e) => setW3(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 mt-0.5">
                Higher values favor simpler transceiver hardware.
              </p>
            </div>
          </div>

          {/* Link Parameters */}
          <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 content-start">
            <div className="sm:col-span-3 text-xs font-semibold text-slate-800">
              Link Requirements
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Target BER
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BER_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setTargetBer(o.value)}
                    className={`px-2.5 py-1.5 text-[11px] font-mono rounded-md border min-h-[34px] cursor-pointer ${
                      targetBer === o.value
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Sets the required Eb/N0 solved for each scheme.
              </p>
            </div>

            <div>
              <label
                htmlFor="cost-rb"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Bit rate Rb (Mbps)
              </label>
              <input
                id="cost-rb"
                type="number"
                min={1}
                max={500}
                step={1}
                value={rbMbps}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v))
                    setRbMbps(Math.max(1, Math.min(500, v)));
                }}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Determines occupied channel bandwidth in MHz.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Roll-off α:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {alpha.toFixed(2)}
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={alpha}
                onChange={(e) => setAlpha(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer mt-2"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Excess pulse-shaping bandwidth factor (0 to 1).
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Stacked Breakdown Chart */}
      <section className="dash-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Illustrative Score Breakdown (Lower is Better)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Stacked contributions from power, spectrum, and complexity
              assumptions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
              w₁·Eb/N0 (lin)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
              w₂·B (MHz)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
              w₃·Complexity
            </span>
          </div>
        </div>

        <div className="space-y-3.5">
          {rows.map((r) => {
            const pW = (r.powerTerm / maxScore) * 100;
            const bW = (r.bwTerm / maxScore) * 100;
            const cW = (r.compTerm / maxScore) * 100;
            return (
              <div
                key={r.id}
                className="grid grid-cols-[64px_1fr_68px] sm:grid-cols-[80px_1fr_92px] items-center gap-3"
              >
                <div className="text-xs font-mono font-semibold text-slate-900">
                  {r.id}
                  {r.isLowest && (
                    <span className="block text-[10px] font-sans font-medium text-emerald-700">
                      Lowest
                    </span>
                  )}
                </div>
                <div className="h-7 bg-slate-100 rounded-md overflow-hidden flex">
                  {pW > 0 && (
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${pW}%` }}
                      title={`Power term: ${r.powerTerm.toFixed(2)}`}
                    />
                  )}
                  {bW > 0 && (
                    <div
                      className="h-full bg-emerald-600 transition-all duration-200"
                      style={{ width: `${bW}%` }}
                      title={`Bandwidth term: ${r.bwTerm.toFixed(2)}`}
                    />
                  )}
                  {cW > 0 && (
                    <div
                      className="h-full bg-amber-500 transition-all duration-200"
                      style={{ width: `${cW}%` }}
                      title={`Complexity term: ${r.compTerm.toFixed(2)}`}
                    />
                  )}
                </div>
                <div className="text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
                  {r.score.toFixed(2)}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Breakdown Table */}
      <section className="dash-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            Detailed Cost Table (Target BER = {formatRate(targetBer, 2)}, Rb ={' '}
            {rbMbps} Mbps, α = {alpha.toFixed(2)})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Modulation</th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Req Eb/N0 (dB)
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Req Eb/N0 (lin)
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Bandwidth (MHz)
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Complexity (assumed)
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  w₁ Power
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  w₂ Spectrum
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  w₃ Complex.
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Total Score
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className={
                    r.isLowest ? 'bg-emerald-50/60' : 'hover:bg-slate-50/70'
                  }
                >
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    {r.id}
                    {r.isLowest && (
                      <span className="ml-2 font-sans text-[10px] font-semibold text-emerald-700">
                        Best
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {r.reqEbDb.toFixed(2)} dB
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {r.reqEbLin.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-700">
                    {r.bwMHz.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600">
                    {r.complexity}
                  </td>
                  <td className="py-2.5 px-4 text-right text-blue-700">
                    {r.powerTerm.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-emerald-700">
                    {r.bwTerm.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-amber-700">
                    {r.compTerm.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-semibold text-slate-900">
                    {r.score.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
