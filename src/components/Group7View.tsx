import { useEffect, useMemo, useState } from 'react';
import { Play, TrendingUp } from 'lucide-react';
import {
  MODULATIONS,
  formatBerWithBound,
  formatCount,
  formatRate,
  noiseVarianceFromEbN0,
  noiseVarianceFromEsN0,
  theoreticalErrorRates,
  theoreticalErrorRatesFromEsN0,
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

export function Group7View() {
  const [snrMode, setSnrMode] = useState<'ebn0' | 'esn0'>('ebn0');
  const [snrDb, setSnrDb] = useState<number>(12);
  const [bitsPerMod, setBitsPerMod] = useState<number>(120_000);

  const [res8, setRes8] = useState<SingleSimResult | null>(null);
  const [res16, setRes16] = useState<SingleSimResult | null>(null);
  const [sweep8, setSweep8] = useState<SweepPointResult[]>([]);
  const [sweep16, setSweep16] = useState<SweepPointResult[]>([]);
  const [activePhase, setActivePhase] = useState<string | null>(null);

  const worker = useModWorker();

  const eb8 =
    snrMode === 'ebn0' ? snrDb : snrDb - 10 * Math.log10(MODULATIONS['8-PSK'].k);
  const eb16 =
    snrMode === 'ebn0'
      ? snrDb
      : snrDb - 10 * Math.log10(MODULATIONS['16-PSK'].k);

  const sigma2_8 =
    snrMode === 'ebn0'
      ? noiseVarianceFromEbN0('8-PSK', snrDb)
      : noiseVarianceFromEsN0(snrDb);
  const sigma2_16 =
    snrMode === 'ebn0'
      ? noiseVarianceFromEbN0('16-PSK', snrDb)
      : noiseVarianceFromEsN0(snrDb);

  const theory8 =
    snrMode === 'ebn0'
      ? theoreticalErrorRates('8-PSK', snrDb)
      : theoreticalErrorRatesFromEsN0('8-PSK', snrDb);
  const theory16 =
    snrMode === 'ebn0'
      ? theoreticalErrorRates('16-PSK', snrDb)
      : theoreticalErrorRatesFromEsN0('16-PSK', snrDb);

  const runSideBySide = async (
    targetMode = snrMode,
    targetDb = snrDb,
    targetBits = bitsPerMod
  ) => {
    const targetEb8 =
      targetMode === 'ebn0'
        ? targetDb
        : targetDb - 10 * Math.log10(MODULATIONS['8-PSK'].k);
    const targetEb16 =
      targetMode === 'ebn0'
        ? targetDb
        : targetDb - 10 * Math.log10(MODULATIONS['16-PSK'].k);

    setActivePhase('Simulating 8-PSK (1 of 2)…');
    const r8 = await worker.runSingle('8-PSK', targetEb8, targetBits, 1800);
    if (!r8) {
      setActivePhase(null);
      return;
    }
    setRes8(r8);

    setActivePhase('Simulating 16-PSK (2 of 2)…');
    const r16 = await worker.runSingle('16-PSK', targetEb16, targetBits, 1800);
    if (r16) setRes16(r16);
    setActivePhase(null);
  };

  const runDualSweep = async () => {
    const dbPts = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
    setSweep8([]);
    setSweep16([]);

    setActivePhase('Sweeping 8-PSK 0–20 dB (1 of 2)…');
    const s8 = await worker.runSweep(
      '8-PSK',
      snrMode,
      dbPts,
      200_000,
      (partial) => setSweep8(partial),
      100
    );
    if (!s8) {
      setActivePhase(null);
      return;
    }
    setSweep8(s8.points);

    setActivePhase('Sweeping 16-PSK 0–20 dB (2 of 2)…');
    const s16 = await worker.runSweep(
      '16-PSK',
      snrMode,
      dbPts,
      200_000,
      (partial) => setSweep16(partial),
      100
    );
    if (s16) setSweep16(s16.points);
    setActivePhase(null);
  };

  useEffect(() => {
    void runSideBySide('ebn0', 12, 120_000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeToggle = (next: 'ebn0' | 'esn0') => {
    setSnrMode(next);
    setSweep8([]);
    setSweep16([]);
    void runSideBySide(next, snrDb, bitsPerMod);
  };

  const overlays = useMemo<SimPointOverlay[]>(() => {
    return [
      ...convertSweepToOverlays('8-PSK', sweep8),
      ...convertSweepToOverlays('16-PSK', sweep16),
    ];
  }, [sweep8, sweep16]);

  const ber8 = res8 ? formatBerWithBound(res8.bitErrors, res8.totalBits) : null;
  const ser8 = res8
    ? formatBerWithBound(res8.symbolErrors, res8.totalSymbols)
    : null;
  const ber16 = res16
    ? formatBerWithBound(res16.bitErrors, res16.totalBits)
    : null;
  const ser16 = res16
    ? formatBerWithBound(res16.symbolErrors, res16.totalSymbols)
    : null;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Header & Controls Card */}
      <section className="dash-card p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">
              Group 7 Focus: 8-PSK vs 16-PSK Noise Sensitivity
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              Both schemes place all symbols on the unit circle (Es = 1). Doubling M
              from 8 to 16 halves the angular sector from 45° to 22.5° and shrinks
              minimum Euclidean distance d_min from 0.7654 to 0.3902.
            </p>
          </div>

          <div className="shrink-0">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleModeToggle('ebn0')}
                className={`flex-1 sm:flex-none px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                  snrMode === 'ebn0'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Equal Eb/N0
              </button>
              <button
                type="button"
                onClick={() => handleModeToggle('esn0')}
                className={`flex-1 sm:flex-none px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap min-h-[36px] cursor-pointer ${
                  snrMode === 'esn0'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Equal Es/N0
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 max-w-[260px]">
              Switch between equal energy per bit or equal energy per symbol.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-[1fr_200px_auto] gap-4 lg:gap-5 items-start">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="g7-snr-range"
                className="text-xs font-semibold text-slate-800"
              >
                Shared {snrMode === 'ebn0' ? 'Eb/N0' : 'Es/N0'} (0 to 20 dB)
              </label>
              <span className="text-xs font-mono font-semibold tabular-nums text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                {snrDb.toFixed(1)} dB
              </span>
            </div>
            <input
              id="g7-snr-range"
              type="range"
              min={0}
              max={20}
              step={0.5}
              value={snrDb}
              onChange={(e) => setSnrDb(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-slate-200 rounded-lg cursor-pointer"
            />
            <div className="flex flex-wrap justify-between gap-2 text-[10px] font-mono text-slate-500 mt-1.5">
              <span>0 dB</span>
              <span>
                8-PSK Eb/N0: {eb8.toFixed(2)} dB · 16-PSK Eb/N0:{' '}
                {eb16.toFixed(2)} dB
              </span>
              <span>20 dB</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Controls the SNR used for both noisy constellations and the chart
              marker.
            </p>
          </div>

          <div>
            <label
              htmlFor="g7-bits"
              className="block text-xs font-semibold text-slate-800 mb-1.5"
            >
              Bits per scheme
            </label>
            <input
              id="g7-bits"
              type="number"
              min={10_000}
              max={5_000_000}
              step={20_000}
              value={bitsPerMod}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (!Number.isNaN(v))
                  setBitsPerMod(Math.max(10_000, Math.min(5_000_000, v)));
              }}
              className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-slate-50 text-slate-900"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Number of random bits simulated for each PSK scheme (up to 5M).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:pt-6">
            {!worker.running && (
              <>
                <button
                  type="button"
                  onClick={() => void runSideBySide()}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap min-h-[40px] cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run Both
                </button>
                <button
                  type="button"
                  onClick={() => void runDualSweep()}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[40px] cursor-pointer"
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  Sweep 0–20 dB
                </button>
              </>
            )}
          </div>
        </div>

        {worker.running && (
          <SimProgressBar
            label={activePhase ?? 'Running Group 7 simulation…'}
            progress={worker.progress}
            onCancel={() => {
              worker.cancel();
              setActivePhase(null);
            }}
          />
        )}
      </section>

      {/* Side-by-side Constellations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5">
        <div className="space-y-3">
          <ConstellationCanvas
            modId="8-PSK"
            mode="noisy"
            scatterPoints={res8?.scatterPoints ?? []}
            showBoundaries
            showLabels
            range={1.7}
            title="8-PSK Noisy Constellation"
            subtitle={`Phase margin ±22.5° · d_min = 0.7654 · σ² = ${formatRate(
              sigma2_8,
              3
            )}`}
          />
          <div className="dash-card px-4 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Measured BER
              </div>
              <div className="font-semibold text-slate-900 mt-0.5 break-words">
                {ber8
                  ? ber8.isZero
                    ? `no err (<${formatRate(ber8.upperBound, 2)})`
                    : ber8.text
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                theory: {formatRate(theory8.ber)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Measured SER
              </div>
              <div className="font-semibold text-slate-900 mt-0.5 break-words">
                {ser8
                  ? ser8.isZero
                    ? `no err (<${formatRate(ser8.upperBound, 2)})`
                    : ser8.text
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                theory: {formatRate(theory8.ser)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Symbol Errors
              </div>
              <div className="font-semibold text-red-700 mt-0.5">
                {res8 ? formatCount(res8.symbolErrors) : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                of {res8 ? formatCount(res8.totalSymbols) : '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <ConstellationCanvas
            modId="16-PSK"
            mode="noisy"
            scatterPoints={res16?.scatterPoints ?? []}
            showBoundaries
            showLabels={false}
            range={1.7}
            title="16-PSK Noisy Constellation"
            subtitle={`Phase margin ±11.25° · d_min = 0.3902 · σ² = ${formatRate(
              sigma2_16,
              3
            )}`}
          />
          <div className="dash-card px-4 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Measured BER
              </div>
              <div className="font-semibold text-slate-900 mt-0.5 break-words">
                {ber16
                  ? ber16.isZero
                    ? `no err (<${formatRate(ber16.upperBound, 2)})`
                    : ber16.text
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                theory: {formatRate(theory16.ber)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Measured SER
              </div>
              <div className="font-semibold text-slate-900 mt-0.5 break-words">
                {ser16
                  ? ser16.isZero
                    ? `no err (<${formatRate(ser16.upperBound, 2)})`
                    : ser16.text
                  : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                theory: {formatRate(theory16.ser)}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">
                Symbol Errors
              </div>
              <div className="font-semibold text-red-700 mt-0.5">
                {res16 ? formatCount(res16.symbolErrors) : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                of {res16 ? formatCount(res16.totalSymbols) : '—'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Explanation Card */}
      <div className="dash-card px-5 py-3.5 text-xs text-slate-700 leading-relaxed bg-slate-50/70">
        {snrMode === 'ebn0' ? (
          <>
            <strong className="text-slate-900">Equal Eb/N0 mode:</strong> Both
            schemes receive the same energy per <em>bit</em>. Because 16-PSK packs
            4 bits/symbol vs 3 for 8-PSK, its noise variance σ² = 1/(2·k·Eb/N0) is
            smaller by a factor of 3/4 (−1.25 dB). Even with that 1.25 dB symbol
            energy advantage, 16-PSK still suffers much higher error rates because
            sin(π/16) is 49% smaller than sin(π/8).
          </>
        ) : (
          <>
            <strong className="text-slate-900">Equal Es/N0 mode:</strong> Both
            schemes receive identical energy per <em>symbol</em> (Es = 1) and
            identical Gaussian noise variance σ² = 1/(2·Es/N0) per axis. This
            isolates pure constellation geometry: you directly see the exact ~5.8 dB
            SNR penalty caused by halving the phase decision sectors from 45° to
            22.5°.
          </>
        )}
      </div>

      {/* 0 to 20 dB BER and SER Curves */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-4 lg:gap-5">
        <BerSerChart
          modIds={['8-PSK', '16-PSK']}
          mode={snrMode}
          xMin={0}
          xMax={20}
          yMinExp={-6}
          showBer
          showSer={false}
          activeXDb={snrDb}
          simPoints={overlays}
          title={`BER Curves (0–20 dB ${snrMode === 'ebn0' ? 'Eb/N0' : 'Es/N0'})`}
          subtitle="Solid theoretical curves with simulated sweep markers"
        />
        <BerSerChart
          modIds={['8-PSK', '16-PSK']}
          mode={snrMode}
          xMin={0}
          xMax={20}
          yMinExp={-6}
          showBer={false}
          showSer
          activeXDb={snrDb}
          simPoints={overlays}
          title={`SER Curves (0–20 dB ${snrMode === 'ebn0' ? 'Eb/N0' : 'Es/N0'})`}
          subtitle="SER ≈ 2Q(√(2k·Eb/N0)·sin(π/M)) over 0 to 20 dB"
        />
      </section>
    </div>
  );
}
