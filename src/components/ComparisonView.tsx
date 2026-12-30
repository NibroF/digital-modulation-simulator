import { useMemo, useState } from 'react';
import {
  MODULATIONS,
  MODULATION_ORDER,
  type ModulationId,
  calcBandwidth,
  calcSpectralEfficiency,
  calcSymbolRate,
  dbToLinear,
  formatRate,
  solveRequiredEbN0dB,
  theoreticalErrorRates,
} from '../lib/modulation';
import { BerSerChart } from './BerSerChart';

type CompMode = 'same-ebn0' | 'same-bw' | 'same-ber';

const TARGET_BER_PRESETS = [
  { label: '10⁻²', value: 1e-2 },
  { label: '10⁻³', value: 1e-3 },
  { label: '10⁻⁴', value: 1e-4 },
  { label: '10⁻⁵', value: 1e-5 },
  { label: '10⁻⁶', value: 1e-6 },
];

export function ComparisonView() {
  const [selected, setSelected] = useState<ModulationId[]>([
    'BPSK',
    'QPSK',
    '8-PSK',
    '16-QAM',
    '16-PSK',
  ]);
  const [mode, setMode] = useState<CompMode>('same-ebn0');
  const [ebN0dB, setEbN0dB] = useState<number>(10);
  const [rbMbps, setRbMbps] = useState<number>(12);
  const [bandwidthMHz, setBandwidthMHz] = useState<number>(10);
  const [alpha, setAlpha] = useState<number>(0.25);
  const [targetBer, setTargetBer] = useState<number>(1e-3);

  const toggleMod = (id: ModulationId) => {
    setSelected((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== id);
      }
      return MODULATION_ORDER.filter((m) => prev.includes(m) || m === id);
    });
  };

  const rows = useMemo(() => {
    return selected.map((id) => {
      const spec = MODULATIONS[id];
      const specEff = calcSpectralEfficiency(spec.k, alpha);

      if (mode === 'same-ebn0') {
        const err = theoreticalErrorRates(id, ebN0dB);
        const bw = calcBandwidth(rbMbps, alpha, spec.k);
        return {
          id,
          spec,
          ebN0dB,
          ebN0Lin: dbToLinear(ebN0dB),
          ber: err.ber,
          ser: err.ser,
          rb: rbMbps,
          rs: rbMbps / spec.k,
          bw,
          specEff,
        };
      }

      if (mode === 'same-bw') {
        const rs = calcSymbolRate(bandwidthMHz, alpha);
        const rb = spec.k * rs;
        const err = theoreticalErrorRates(id, ebN0dB);
        return {
          id,
          spec,
          ebN0dB,
          ebN0Lin: dbToLinear(ebN0dB),
          ber: err.ber,
          ser: err.ser,
          rb,
          rs,
          bw: bandwidthMHz,
          specEff,
        };
      }

      // same-ber
      const reqEbDb = solveRequiredEbN0dB(id, targetBer);
      const err = theoreticalErrorRates(id, reqEbDb);
      const bw = calcBandwidth(rbMbps, alpha, spec.k);
      return {
        id,
        spec,
        ebN0dB: reqEbDb,
        ebN0Lin: dbToLinear(reqEbDb),
        ber: err.ber,
        ser: err.ser,
        rb: rbMbps,
        rs: rbMbps / spec.k,
        bw,
        specEff,
      };
    });
  }, [selected, mode, ebN0dB, rbMbps, bandwidthMHz, alpha, targetBer]);

  const maxRb = Math.max(...rows.map((r) => r.rb), 1);
  const maxReqEb = Math.max(...rows.map((r) => r.ebN0dB), 1);

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Control Header */}
      <section className="dash-card p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">
              Multi-Modulation Comparison
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Select any subset of modulations and compare under three equalized
              constraints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('same-ebn0')}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                mode === 'same-ebn0'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1. Same Eb/N0
            </button>
            <button
              type="button"
              onClick={() => setMode('same-bw')}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                mode === 'same-bw'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              2. Same Bandwidth B
            </button>
            <button
              type="button"
              onClick={() => setMode('same-ber')}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                mode === 'same-ber'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3. Same Target BER
            </button>
          </div>
        </div>

        {/* Modulation Picker */}
        <div className="pt-3.5 border-t border-slate-100 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700 mr-1">
              Modulations:
            </span>
            {MODULATION_ORDER.map((id) => {
              const on = selected.includes(id);
              const color = MODULATIONS[id].color;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleMod(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-medium rounded-lg border transition-colors min-h-[36px] cursor-pointer ${
                    on
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: on ? '#fff' : color }}
                  />
                  {id}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">
            Click to toggle schemes in or out of the table and curves (at least
            one must remain active).
          </p>
        </div>

        {/* Mode-specific Parameters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3.5 border-t border-slate-100">
          {mode !== 'same-ber' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Fixed Eb/N0:{' '}
                <span className="font-mono text-blue-700">{ebN0dB} dB</span>
              </label>
              <input
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={ebN0dB}
                onChange={(e) => setEbN0dB(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Held identical across all selected schemes.
              </p>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Target BER
              </label>
              <div className="flex flex-wrap gap-1">
                {TARGET_BER_PRESETS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setTargetBer(p.value)}
                    className={`px-2.5 py-1.5 text-[11px] font-mono rounded-md border min-h-[34px] cursor-pointer ${
                      targetBer === p.value
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Solves the minimum Eb/N0 needed to reach this BER.
              </p>
            </div>
          )}

          {mode === 'same-bw' ? (
            <div>
              <label
                htmlFor="comp-bw"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Fixed Bandwidth B (MHz)
              </label>
              <input
                id="comp-bw"
                type="number"
                min={0.5}
                max={200}
                step={1}
                value={bandwidthMHz}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v))
                    setBandwidthMHz(Math.max(0.5, Math.min(200, v)));
                }}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Sets symbol rate Rs = B/(1+α); higher k boosts Rb.
              </p>
            </div>
          ) : (
            <div>
              <label
                htmlFor="comp-rb"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                Fixed Bit Rate Rb (Mbps)
              </label>
              <input
                id="comp-rb"
                type="number"
                min={0.5}
                max={500}
                step={1}
                value={rbMbps}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v))
                    setRbMbps(Math.max(0.5, Math.min(500, v)));
                }}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Used to compute required channel bandwidth B = (1+α)·Rb/k.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              Roll-off α:{' '}
              <span className="font-mono text-slate-900">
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
              Filter excess bandwidth shared by all compared schemes.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-[11px] text-slate-600 leading-relaxed flex items-center">
            {mode === 'same-ebn0' && (
              <span>
                <strong className="text-slate-900">Fixed:</strong> Eb/N0, Rb, α.{' '}
                <strong className="text-slate-900">Changes:</strong> BER, SER,
                required B, η.
              </span>
            )}
            {mode === 'same-bw' && (
              <span>
                <strong className="text-slate-900">Fixed:</strong> B, α, Eb/N0.
                Rs = B/(1+α).{' '}
                <strong className="text-slate-900">Changes:</strong> Rb = k·Rs,
                η, BER, SER.
              </span>
            )}
            {mode === 'same-ber' && (
              <span>
                <strong className="text-slate-900">Fixed:</strong> Target BER,
                Rb, α.{' '}
                <strong className="text-slate-900">Changes:</strong> Required
                Eb/N0, SER, B, η.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Comparison Table */}
      <section className="dash-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">
            {mode === 'same-ebn0'
              ? `Comparison at Fixed Eb/N0 = ${ebN0dB.toFixed(1)} dB & Rb = ${rbMbps} Mbps`
              : mode === 'same-bw'
              ? `Comparison at Fixed Bandwidth B = ${bandwidthMHz} MHz (Rs = ${calcSymbolRate(
                  bandwidthMHz,
                  alpha
                ).toFixed(2)} MBaud)`
              : `Required Eb/N0 to Achieve Target BER = ${formatRate(targetBer, 2)}`}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {mode === 'same-ebn0'
              ? 'With equal energy per bit and equal bit rate, higher-order schemes save bandwidth but suffer higher error probability.'
              : mode === 'same-bw'
              ? 'With equal channel bandwidth B, symbol rate Rs = B/(1+α) is constant so bit rate Rb scales linearly with bits per symbol k.'
              : 'Solving the exact theoretical BER equation numerically via bisection to find the minimum Eb/N0 needed per modulation.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Modulation</th>
                <th className="py-2.5 px-4 font-semibold text-right">k (bits/sym)</th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  {mode === 'same-ber' ? 'Required Eb/N0' : 'Eb/N0 (dB)'}
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">BER</th>
                <th className="py-2.5 px-4 font-semibold text-right">SER</th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Symbol Rate Rs
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Bit Rate Rb
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  Bandwidth B
                </th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  η (bit/s/Hz)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                        style={{ backgroundColor: r.spec.color }}
                      />
                      {r.id}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600">
                    {r.spec.k}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right ${
                      mode === 'same-ber'
                        ? 'font-semibold text-blue-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {r.ebN0dB.toFixed(2)} dB
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-800">
                    {formatRate(r.ber)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600">
                    {formatRate(r.ser)}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600">
                    {r.rs.toFixed(2)} MBd
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right ${
                      mode === 'same-bw'
                        ? 'font-semibold text-emerald-700'
                        : 'text-slate-700'
                    }`}
                  >
                    {r.rb.toFixed(2)} Mbps
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right ${
                      mode === 'same-ebn0'
                        ? 'font-semibold text-slate-900'
                        : 'text-slate-600'
                    }`}
                  >
                    {r.bw.toFixed(2)} MHz
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600">
                    {r.specEff.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Mode-specific Bar Charts */}
      {mode === 'same-bw' && (
        <section className="dash-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Achievable Bit Rate Rb in {bandwidthMHz} MHz Channel (α = {alpha.toFixed(2)})
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Symbol rate Rs = {calcSymbolRate(bandwidthMHz, alpha).toFixed(2)} MBaud
            is fixed across all schemes; Rb = k · Rs.
          </p>
          <div className="space-y-3">
            {rows.map((r) => (
              <div
                key={r.id}
                className="grid grid-cols-[68px_1fr_84px] sm:grid-cols-[76px_1fr_100px] items-center gap-3"
              >
                <span className="text-xs font-mono font-semibold text-slate-800">
                  {r.id}
                </span>
                <div className="h-6 bg-slate-100 rounded-md overflow-hidden">
                  <div
                    className="h-full rounded-md transition-all duration-200"
                    style={{
                      width: `${Math.max(4, (r.rb / maxRb) * 100)}%`,
                      backgroundColor: r.spec.color,
                    }}
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-right text-slate-800">
                  {r.rb.toFixed(2)} Mbps
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {mode === 'same-ber' && (
        <section className="dash-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Required Eb/N0 (dB) at Target BER = {formatRate(targetBer, 2)}
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Lower Eb/N0 means better power efficiency. 16-QAM saves significant
            power compared to 16-PSK at the same 4 bits/symbol.
          </p>
          <div className="space-y-3">
            {rows.map((r) => (
              <div
                key={r.id}
                className="grid grid-cols-[68px_1fr_92px] sm:grid-cols-[76px_1fr_120px] items-center gap-3"
              >
                <span className="text-xs font-mono font-semibold text-slate-800">
                  {r.id}
                </span>
                <div className="h-6 bg-slate-100 rounded-md overflow-hidden">
                  <div
                    className="h-full rounded-md transition-all duration-200"
                    style={{
                      width: `${Math.max(4, (r.ebN0dB / maxReqEb) * 100)}%`,
                      backgroundColor: r.spec.color,
                    }}
                  />
                </div>
                <span className="text-xs font-mono tabular-nums text-right text-slate-800">
                  {r.ebN0dB.toFixed(2)} dB
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <BerSerChart
        modIds={selected}
        mode="ebn0"
        xMin={0}
        xMax={20}
        yMinExp={-6}
        showBer
        showSer={false}
        activeXDb={mode !== 'same-ber' ? ebN0dB : undefined}
        targetBer={mode === 'same-ber' ? targetBer : undefined}
        title="Theoretical BER Comparison Curves (0–20 dB Eb/N0)"
        subtitle="Hover or tap across the plot to read exact theoretical BER values."
      />
    </div>
  );
}
