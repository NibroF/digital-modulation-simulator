import { useEffect, useMemo, useState } from 'react';
import { Play, TrendingUp, RotateCcw } from 'lucide-react';
import {
  MODULATIONS,
  MODULATION_ORDER,
  type ModulationId,
  calcBandwidth,
  calcSpectralEfficiency,
  formatBerWithBound,
  formatCount,
  formatRate,
  noiseVarianceFromEbN0,
  theoreticalErrorRates,
} from '../lib/modulation';
import { useModWorker } from '../hooks/useModSim';
import type { SingleSimResult, SweepPointResult } from '../workers/simWorker';
import { ConstellationCanvas } from './ConstellationCanvas';
import {
  BerSerChart,
  convertSweepToOverlays,
  type SimPointOverlay,
} from './BerSerChart';
import { SimProgressBar } from './SimProgressBar';

const BIT_PRESETS = [
  { label: '50k', value: 50_000 },
  { label: '200k', value: 200_000 },
  { label: '1M', value: 1_000_000 },
  { label: '5M', value: 5_000_000 },
];

export function SimulatorView() {
  const [modId, setModId] = useState<ModulationId>('16-QAM');
  const [ebN0dB, setEbN0dB] = useState<number>(8);
  const [numBits, setNumBits] = useState<number>(100_000);
  const [rbMbps, setRbMbps] = useState<number>(10);
  const [alpha, setAlpha] = useState<number>(0.25);

  const [singleResult, setSingleResult] = useState<SingleSimResult | null>(null);
  const [sweepPoints, setSweepPoints] = useState<SweepPointResult[]>([]);
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [activeSubAction, setActiveSubAction] = useState<'single' | 'sweep' | null>(
    null
  );

  const worker = useModWorker();
  const spec = MODULATIONS[modId];

  const bandwidthMHz = calcBandwidth(rbMbps, alpha, spec.k);
  const spectralEff = calcSpectralEfficiency(spec.k, alpha);
  const theoryAtPoint = theoreticalErrorRates(modId, ebN0dB);
  const sigma2 = noiseVarianceFromEbN0(modId, ebN0dB);

  const runSimulation = async (
    targetMod = modId,
    targetDb = ebN0dB,
    targetBits = numBits
  ) => {
    setActiveSubAction('single');
    const res = await worker.runSingle(targetMod, targetDb, targetBits, 1800);
    if (res) {
      setSingleResult(res);
    }
    setActiveSubAction(null);
  };

  const runCurveSweep = async () => {
    setActiveSubAction('sweep');
    setSweepPoints([]);
    const dbPts = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
    const perPointBits = Math.min(400_000, Math.max(80_000, numBits));
    const res = await worker.runSweep(
      modId,
      'ebn0',
      dbPts,
      perPointBits,
      (partial) => setSweepPoints(partial),
      100
    );
    if (res) {
      setSweepPoints(res.points);
    }
    setActiveSubAction(null);
  };

  // Run an initial fast simulation once on mount so the canvas is live immediately
  useEffect(() => {
    void runSimulation('16-QAM', 8, 100_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectMod = (next: ModulationId) => {
    setModId(next);
    setSweepPoints([]);
    void runSimulation(next, ebN0dB, Math.min(numBits, 200_000));
  };

  const overlays = useMemo<SimPointOverlay[]>(() => {
    const arr = convertSweepToOverlays(modId, sweepPoints);
    if (singleResult && singleResult.modId === modId) {
      const berInfo = formatBerWithBound(
        singleResult.bitErrors,
        singleResult.totalBits
      );
      const serInfo = formatBerWithBound(
        singleResult.symbolErrors,
        singleResult.totalSymbols
      );
      arr.push({
        modId,
        xDb: singleResult.ebN0dB,
        ber: berInfo.measured,
        ser: serInfo.measured,
        bitErrors: singleResult.bitErrors,
        symbolErrors: singleResult.symbolErrors,
        totalBits: singleResult.totalBits,
        totalSymbols: singleResult.totalSymbols,
        isZeroBer: berInfo.isZero,
        isZeroSer: serInfo.isZero,
      });
    }
    return arr;
  }, [modId, sweepPoints, singleResult]);

  const currentResMatches = singleResult?.modId === modId;
  const berStat = currentResMatches
    ? formatBerWithBound(singleResult.bitErrors, singleResult.totalBits)
    : null;
  const serStat = currentResMatches
    ? formatBerWithBound(singleResult.symbolErrors, singleResult.totalSymbols)
    : null;

  const avgEnergyCheck = useMemo(() => {
    const sum = spec.symbols.reduce((acc, s) => acc + s.i * s.i + s.q * s.q, 0);
    return sum / spec.symbols.length;
  }, [spec]);

  const progressLabel =
    activeSubAction === 'sweep'
      ? `Sweeping ${spec.shortName} (0–20 dB)…`
      : `Simulating ${spec.shortName} at ${ebN0dB.toFixed(1)} dB…`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] gap-5 lg:gap-6 items-start">
      {/* Left Control Column */}
      <aside className="dash-card p-5 space-y-5 lg:sticky lg:top-20">
        <div className="pb-3.5 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">
            Simulation Controls
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Adjust link parameters and run the browser Web Worker.
          </p>
        </div>

        {/* Modulation Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-800 mb-2">
            Modulation Scheme
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {MODULATION_ORDER.map((id) => {
              const active = id === modId;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectMod(id)}
                  className={`px-2 py-2 text-xs font-mono font-medium rounded-lg border transition-colors whitespace-nowrap min-h-[38px] cursor-pointer ${
                    active
                      ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {id}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
            Chooses constellation shape and bits per symbol (k = {spec.k}).{' '}
            {spec.mappingRule}
          </p>
        </div>

        {/* Eb/N0 Slider */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="ebn0-input"
              className="text-xs font-semibold text-slate-800"
            >
              Eb/N0 (dB)
            </label>
            <input
              id="ebn0-input"
              type="number"
              min={0}
              max={24}
              step={0.5}
              value={ebN0dB}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) setEbN0dB(Math.max(0, Math.min(24, v)));
              }}
              className="w-20 px-2.5 py-1.5 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md bg-slate-50 text-slate-900"
            />
          </div>
          <input
            type="range"
            min={0}
            max={20}
            step={0.5}
            value={Math.min(20, Math.max(0, ebN0dB))}
            onChange={(e) => setEbN0dB(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
            <span>0 dB</span>
            <span>10 dB</span>
            <span>20 dB</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            Signal-to-noise ratio per bit. Higher dB lowers AWGN variance and
            error rates.
          </p>
        </div>

        {/* Number of Bits */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="bits-input"
              className="text-xs font-semibold text-slate-800"
            >
              Number of bits
            </label>
            <input
              id="bits-input"
              type="number"
              min={1000}
              max={5_000_000}
              step={10000}
              value={numBits}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v))
                  setNumBits(Math.max(1000, Math.min(5_000_000, v)));
              }}
              className="w-28 px-2.5 py-1.5 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md bg-slate-50 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-1.5">
            {BIT_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setNumBits(p.value)}
                className={`py-1.5 text-[11px] font-mono rounded-md border transition-colors min-h-[34px] cursor-pointer ${
                  numBits === p.value
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
            Up to 5 million bits. More bits yield smoother BER estimates and
            tighter 95% upper bounds.
          </p>
        </div>

        {/* Bit Rate Rb */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="rb-input"
              className="text-xs font-semibold text-slate-800"
            >
              Bit rate Rb (Mbps)
            </label>
            <input
              id="rb-input"
              type="number"
              min={0.1}
              max={1000}
              step={0.5}
              value={rbMbps}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) setRbMbps(Math.max(0.1, Math.min(1000, v)));
              }}
              className="w-24 px-2.5 py-1.5 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md bg-slate-50 text-slate-900"
            />
          </div>
          <input
            type="range"
            min={1}
            max={100}
            step={1}
            value={Math.min(100, Math.max(1, rbMbps))}
            onChange={(e) => setRbMbps(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
          />
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            Target data rate used to compute occupied bandwidth B = (1+α)·Rb/k.
          </p>
        </div>

        {/* Roll-off factor alpha */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="alpha-input"
              className="text-xs font-semibold text-slate-800"
            >
              Roll-off factor α
            </label>
            <input
              id="alpha-input"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={alpha}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) setAlpha(Math.max(0, Math.min(1, v)));
              }}
              className="w-20 px-2.5 py-1.5 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md bg-slate-50 text-slate-900"
            />
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={alpha}
            onChange={(e) => setAlpha(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
          />
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            Pulse-shaping excess bandwidth (0 = ideal Nyquist, 1 = double
            bandwidth).
          </p>
        </div>

        {/* Boundary toggle */}
        <div className="pt-1 border-t border-slate-100">
          <label className="flex items-center justify-between gap-3 text-xs font-medium text-slate-800 cursor-pointer pt-2">
            <span>Show decision boundaries</span>
            <input
              type="checkbox"
              checked={showBoundaries}
              onChange={(e) => setShowBoundaries(e.target.checked)}
              className="h-4 w-4 accent-blue-600 rounded shrink-0"
            />
          </label>
          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
            Draws minimum-distance region lines on both constellations.
          </p>
        </div>

        {/* Actions & Progress Bar */}
        <div className="pt-3 space-y-2.5 border-t border-slate-100">
          {worker.running ? (
            <SimProgressBar
              label={progressLabel}
              progress={worker.progress}
              onCancel={() => {
                worker.cancel();
                setActiveSubAction(null);
              }}
              compact
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => void runSimulation()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors min-h-[40px] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Run Simulation
              </button>
              <button
                type="button"
                onClick={() => void runCurveSweep()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors min-h-[40px] cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Sweep 0–20 dB Points
              </button>
              <button
                type="button"
                onClick={() => {
                  setEbN0dB(8);
                  setNumBits(100_000);
                  setRbMbps(10);
                  setAlpha(0.25);
                  setSweepPoints([]);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset parameters
              </button>
            </>
          )}
        </div>

        {/* Formula Reference */}
        <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1 font-mono bg-slate-50 -mx-5 -mb-5 px-5 py-3.5 rounded-b-xl">
          <div>N0 = 1 / (k · 10^(EbN0/10))</div>
          <div>σ² = N0/2 = {formatRate(sigma2, 3)} / axis</div>
          <div>B = (1 + α) · Rb / k</div>
          <div>η = k / (1 + α) bit/s/Hz</div>
        </div>
      </aside>

      {/* Main Stage */}
      <div className="space-y-5 lg:space-y-6 min-w-0">
        {/* Top Progress Banner for phone/scroll visibility */}
        {worker.running && (
          <SimProgressBar
            label={progressLabel}
            progress={worker.progress}
            onCancel={() => {
              worker.cancel();
              setActiveSubAction(null);
            }}
          />
        )}

        {/* Primary Metrics Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="dash-card p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Measured BER
            </div>
            <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-900 leading-tight break-words">
              {berStat
                ? berStat.isZero
                  ? 'no errors observed'
                  : berStat.text
                : '—'}
            </div>
            <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              {berStat?.isZero
                ? `95% bound: < ${formatRate(berStat.upperBound)}`
                : `Theory: ${formatRate(theoryAtPoint.ber)}`}
            </div>
          </div>

          <div className="dash-card p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Measured SER
            </div>
            <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-900 leading-tight break-words">
              {serStat
                ? serStat.isZero
                  ? 'no errors observed'
                  : serStat.text
                : '—'}
            </div>
            <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              {serStat?.isZero
                ? `95% bound: < ${formatRate(serStat.upperBound)}`
                : `Theory: ${formatRate(theoryAtPoint.ser)}`}
            </div>
          </div>

          <div className="dash-card p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Bandwidth & Efficiency
            </div>
            <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-900 leading-tight">
              {bandwidthMHz.toFixed(2)}{' '}
              <span className="text-xs font-normal text-slate-500">MHz</span>
            </div>
            <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              η = {spectralEff.toFixed(2)} bit/s/Hz
            </div>
          </div>

          <div className="dash-card p-4 sm:p-5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Bits & Errors Counted
            </div>
            <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums text-slate-900 leading-tight">
              {currentResMatches
                ? formatCount(singleResult.totalBits)
                : formatCount(numBits)}
              <span className="text-xs font-normal text-slate-500 ml-1">bits</span>
            </div>
            <div className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              {currentResMatches
                ? `${formatCount(singleResult.bitErrors)} bit · ${formatCount(
                    singleResult.symbolErrors
                  )} sym err`
                : 'Run to measure'}
            </div>
          </div>
        </section>

        {/* Clean and Noisy Constellations */}
        <section className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-5">
          <ConstellationCanvas
            modId={modId}
            mode="clean"
            showBoundaries={showBoundaries}
            showLabels
            title={`Clean ${spec.shortName} Constellation (Gray Mapping)`}
            subtitle={`Average symbol energy Es = ${avgEnergyCheck.toFixed(
              4
            )} · k = ${spec.k} bits/symbol`}
          />
          <ConstellationCanvas
            modId={modId}
            mode="noisy"
            scatterPoints={currentResMatches ? singleResult.scatterPoints : []}
            showBoundaries={showBoundaries}
            showLabels={spec.m <= 8}
            range={1.75}
            title={`Noisy Received Symbols (${(currentResMatches
              ? singleResult.ebN0dB
              : ebN0dB
            ).toFixed(1)} dB Eb/N0)`}
            subtitle={`Minimum-distance detection · σ = ${Math.sqrt(
              currentResMatches ? singleResult.n0 / 2 : sigma2
            ).toFixed(4)} per axis`}
          />
        </section>

        {/* Theory vs Simulated Curves */}
        <section>
          <BerSerChart
            modIds={[modId]}
            mode="ebn0"
            xMin={0}
            xMax={20}
            yMinExp={-6}
            activeXDb={ebN0dB}
            simPoints={overlays}
            title={`${spec.shortName} Theoretical BER & SER Curves with Simulated Points`}
            subtitle="Use Sweep 0–20 dB Points to overlay live Web Worker simulations across the entire SNR range."
          />
        </section>

        {/* Gray Bit-to-Symbol Table */}
        <section className="dash-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {spec.shortName} Gray Bit-to-Symbol Mapping Table
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Gray mapping ensures adjacent symbols differ by 1 bit · Average
                energy Es = {avgEnergyCheck.toFixed(4)}
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              d_min = {spec.minDistance.toFixed(4)}
              {spec.phaseSpacingDeg !== null
                ? ` · Δθ = ${spec.phaseSpacingDeg}°`
                : ''}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Index</th>
                  <th className="py-2.5 px-4 font-semibold">Gray Bits</th>
                  <th className="py-2.5 px-4 font-semibold text-right">I (real)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Q (imag)</th>
                  <th className="py-2.5 px-4 font-semibold text-right">
                    Phase (deg)
                  </th>
                  <th className="py-2.5 px-4 font-semibold text-right">|s|²</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {spec.symbols.map((sym) => (
                  <tr key={sym.index} className="hover:bg-slate-50/80">
                    <td className="py-2 px-4 text-slate-500">{sym.index}</td>
                    <td className="py-2 px-4 font-semibold text-slate-900">
                      {sym.bits}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-700">
                      {sym.i >= 0 ? '+' : ''}
                      {sym.i.toFixed(4)}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-700">
                      {sym.q >= 0 ? '+' : ''}
                      {sym.q.toFixed(4)}
                    </td>
                    <td className="py-2 px-4 text-right text-slate-600">
                      {((sym.phaseRad * 180) / Math.PI).toFixed(1)}°
                    </td>
                    <td className="py-2 px-4 text-right text-slate-500">
                      {(sym.i * sym.i + sym.q * sym.q).toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* First 20 Transmitted and Detected Symbols */}
        <section className="dash-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              First 20 Transmitted & Detected Symbols
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentResMatches
                ? `Symbols 1–20 from latest ${spec.shortName} run (${formatCount(
                    singleResult.totalSymbols
                  )} symbols computed in ${singleResult.durationMs.toFixed(0)} ms)`
                : 'Run the simulation to inspect transmitted and detected symbol records.'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3.5 font-semibold">#</th>
                  <th className="py-2.5 px-3.5 font-semibold">Tx Bits</th>
                  <th className="py-2.5 px-3.5 font-semibold text-right">
                    Tx (I, Q)
                  </th>
                  <th className="py-2.5 px-3.5 font-semibold text-right">
                    Rx (I, Q)
                  </th>
                  <th className="py-2.5 px-3.5 font-semibold">Rx Bits</th>
                  <th className="py-2.5 px-3.5 font-semibold text-right">
                    Bit Errs
                  </th>
                  <th className="py-2.5 px-3.5 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {currentResMatches && singleResult.first20.length > 0 ? (
                  singleResult.first20.map((row) => (
                    <tr
                      key={row.idx}
                      className={
                        row.isSymbolError
                          ? 'bg-red-50/70 text-red-950'
                          : 'hover:bg-slate-50/60'
                      }
                    >
                      <td className="py-2 px-3.5 text-slate-500">{row.idx}</td>
                      <td className="py-2 px-3.5 font-semibold text-slate-900">
                        {row.txBits}
                      </td>
                      <td className="py-2 px-3.5 text-right text-slate-600">
                        ({row.txI >= 0 ? '+' : ''}
                        {row.txI.toFixed(2)}, {row.txQ >= 0 ? '+' : ''}
                        {row.txQ.toFixed(2)})
                      </td>
                      <td className="py-2 px-3.5 text-right text-slate-700">
                        ({row.rxI >= 0 ? '+' : ''}
                        {row.rxI.toFixed(2)}, {row.rxQ >= 0 ? '+' : ''}
                        {row.rxQ.toFixed(2)})
                      </td>
                      <td
                        className={`py-2 px-3.5 font-semibold ${
                          row.isSymbolError ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {row.rxBits}
                      </td>
                      <td className="py-2 px-3.5 text-right">{row.bitErrors}</td>
                      <td className="py-2 px-3.5 font-sans">
                        {row.isSymbolError ? (
                          <span className="text-red-700 font-semibold">
                            × Error
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-medium">
                            ✓ Match
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-8 text-center text-slate-400 font-sans"
                    >
                      Click Run Simulation to view the first 20 symbols.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
