import { useMemo, useState } from 'react';
import {
  MODULATIONS,
  type ModulationId,
  formatRate,
  theoreticalErrorRates,
  theoreticalErrorRatesFromEsN0,
} from '../lib/modulation';
import type { SweepPointResult } from '../workers/simWorker';

export interface SimPointOverlay {
  modId: ModulationId;
  xDb: number;
  ber: number;
  ser: number;
  bitErrors: number;
  symbolErrors: number;
  totalBits: number;
  totalSymbols: number;
  isZeroBer: boolean;
  isZeroSer: boolean;
}

interface BerSerChartProps {
  modIds: ModulationId[];
  mode?: 'ebn0' | 'esn0';
  xMin?: number;
  xMax?: number;
  yMinExp?: number;
  showBer?: boolean;
  showSer?: boolean;
  activeXDb?: number;
  targetBer?: number;
  simPoints?: SimPointOverlay[];
  height?: number;
  title?: string;
  subtitle?: string;
}

const SUPERSCRIPTS: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

function formatPow10(exp: number): string {
  if (exp === 0) return '1';
  return (
    '10' +
    String(exp)
      .split('')
      .map((ch) => SUPERSCRIPTS[ch] ?? ch)
      .join('')
  );
}

export function convertSweepToOverlays(
  modId: ModulationId,
  points: SweepPointResult[]
): SimPointOverlay[] {
  return points.map((pt) => ({
    modId,
    xDb: pt.xDb,
    ber: pt.bitErrors === 0 ? 3 / pt.totalBits : pt.bitErrors / pt.totalBits,
    ser:
      pt.symbolErrors === 0
        ? 3 / pt.totalSymbols
        : pt.symbolErrors / pt.totalSymbols,
    bitErrors: pt.bitErrors,
    symbolErrors: pt.symbolErrors,
    totalBits: pt.totalBits,
    totalSymbols: pt.totalSymbols,
    isZeroBer: pt.bitErrors === 0,
    isZeroSer: pt.symbolErrors === 0,
  }));
}

export function BerSerChart({
  modIds,
  mode = 'ebn0',
  xMin = 0,
  xMax = 20,
  yMinExp = -6,
  showBer = true,
  showSer = true,
  activeXDb,
  targetBer,
  simPoints = [],
  height = 340,
  title,
  subtitle,
}: BerSerChartProps) {
  const [hoverXDb, setHoverXDb] = useState<number | null>(null);

  const width = 760;
  const padL = 68;
  const padR = 26;
  const padT = 22;
  const padB = 50;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMaxExp = 0; // 10^0 = 1
  const toX = (db: number) => padL + ((db - xMin) / (xMax - xMin)) * plotW;
  const toY = (val: number) => {
    const safe = Math.max(Math.pow(10, yMinExp - 1), Math.min(1, val));
    const logVal = Math.log10(safe);
    const clamped = Math.max(yMinExp, Math.min(yMaxExp, logVal));
    return padT + ((yMaxExp - clamped) / (yMaxExp - yMinExp)) * plotH;
  };

  const curves = useMemo(() => {
    const steps = 160;
    return modIds.map((modId) => {
      const berPts: string[] = [];
      const serPts: string[] = [];
      for (let i = 0; i <= steps; i++) {
        const db = xMin + (i / steps) * (xMax - xMin);
        const res =
          mode === 'ebn0'
            ? theoreticalErrorRates(modId, db)
            : theoreticalErrorRatesFromEsN0(modId, db);
        if (res.ber >= Math.pow(10, yMinExp - 0.15)) {
          berPts.push(`${toX(db).toFixed(1)},${toY(res.ber).toFixed(1)}`);
        }
        if (res.ser >= Math.pow(10, yMinExp - 0.15)) {
          serPts.push(`${toX(db).toFixed(1)},${toY(res.ser).toFixed(1)}`);
        }
      }
      return {
        modId,
        color: MODULATIONS[modId].color,
        berPath: berPts.length > 1 ? `M ${berPts.join(' L ')}` : '',
        serPath: serPts.length > 1 ? `M ${serPts.join(' L ')}` : '',
      };
    });
  }, [modIds, mode, xMin, xMax, yMinExp, plotW, plotH]);

  const xTicks: number[] = [];
  const xStep = xMax - xMin <= 14 ? 2 : 4;
  for (let x = xMin; x <= xMax; x += xStep) xTicks.push(x);

  const yTicks: number[] = [];
  for (let exp = yMinExp; exp <= 0; exp++) yTicks.push(exp);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padL || relX > width - padR) {
      setHoverXDb(null);
      return;
    }
    const db = xMin + ((relX - padL) / plotW) * (xMax - xMin);
    setHoverXDb(Math.round(db * 2) / 2);
  };

  const xLabel = mode === 'ebn0' ? 'Eb/N0 (dB)' : 'Es/N0 (dB)';

  return (
    <div className="dash-card p-4 sm:p-5">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            {title && (
              <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            {showBer && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-slate-700 inline-block" />
                BER theory
              </span>
            )}
            {showSer && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-slate-500 inline-block" />
                SER theory
              </span>
            )}
            {simPoints.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-800 inline-block" />
                Simulated (▽ = 95% bound)
              </span>
            )}
          </div>
        </div>
      )}

      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverXDb(null)}
          role="img"
          aria-label={title ?? `BER and SER curve vs ${xLabel}`}
        >
          {/* Plot background */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="#f8fafc"
            stroke="#cbd5e1"
            strokeWidth={1}
          />

          {/* Horizontal log grid lines */}
          {yTicks.map((exp) => {
            const y = toY(Math.pow(10, exp));
            return (
              <g key={exp}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke={exp === yMinExp || exp === 0 ? '#cbd5e1' : '#e2e8f0'}
                  strokeWidth={1}
                />
                <text
                  x={padL - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-600 font-mono"
                  fontSize={12}
                >
                  {formatPow10(exp)}
                </text>
              </g>
            );
          })}

          {/* Vertical grid lines */}
          {xTicks.map((db) => {
            const x = toX(db);
            return (
              <g key={db}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={padT + plotH + 20}
                  textAnchor="middle"
                  className="fill-slate-600 font-mono"
                  fontSize={12}
                >
                  {db}
                </text>
              </g>
            );
          })}

          {/* Optional target BER line */}
          {typeof targetBer === 'number' &&
            targetBer >= Math.pow(10, yMinExp) &&
            targetBer <= 1 && (
              <g>
                <line
                  x1={padL}
                  y1={toY(targetBer)}
                  x2={width - padR}
                  y2={toY(targetBer)}
                  stroke="#dc2626"
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                />
                <text
                  x={width - padR - 6}
                  y={toY(targetBer) - 6}
                  textAnchor="end"
                  className="fill-red-700 font-mono"
                  fontSize={11}
                  fontWeight={600}
                >
                  Target BER = {formatRate(targetBer)}
                </text>
              </g>
            )}

          {/* Optional active operating point vertical line */}
          {typeof activeXDb === 'number' &&
            activeXDb >= xMin &&
            activeXDb <= xMax && (
              <g>
                <line
                  x1={toX(activeXDb)}
                  y1={padT}
                  x2={toX(activeXDb)}
                  y2={padT + plotH}
                  stroke="#0f172a"
                  strokeWidth={1.25}
                  strokeDasharray="4 3"
                  opacity={0.65}
                />
                <rect
                  x={
                    activeXDb > xMax - 3
                      ? toX(activeXDb) - 56
                      : toX(activeXDb) + 4
                  }
                  y={padT + 5}
                  width={52}
                  height={18}
                  rx={4}
                  fill="#0f172a"
                />
                <text
                  x={
                    activeXDb > xMax - 3
                      ? toX(activeXDb) - 30
                      : toX(activeXDb) + 30
                  }
                  y={padT + 17.5}
                  textAnchor="middle"
                  className="fill-white font-mono"
                  fontSize={10}
                  fontWeight={600}
                >
                  {activeXDb.toFixed(1)} dB
                </text>
              </g>
            )}

          {/* Theoretical curves */}
          {curves.map((c) => (
            <g key={c.modId}>
              {showSer && c.serPath && (
                <path
                  d={c.serPath}
                  fill="none"
                  stroke={c.color}
                  strokeWidth={1.9}
                  strokeDasharray="6 4"
                  opacity={0.85}
                />
              )}
              {showBer && c.berPath && (
                <path
                  d={c.berPath}
                  fill="none"
                  stroke={c.color}
                  strokeWidth={2.4}
                />
              )}
            </g>
          ))}

          {/* Simulated point overlays */}
          {simPoints.map((pt, idx) => {
            if (pt.xDb < xMin || pt.xDb > xMax) return null;
            const color = MODULATIONS[pt.modId].color;
            const x = toX(pt.xDb);
            return (
              <g key={`${pt.modId}-${pt.xDb}-${idx}`}>
                {showBer && pt.ber >= Math.pow(10, yMinExp - 0.1) && (
                  pt.isZeroBer ? (
                    <polygon
                      points={`${x},${toY(pt.ber) + 5} ${x - 5},${toY(pt.ber) - 4} ${x + 5},${toY(pt.ber) - 4}`}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={2}
                    />
                  ) : (
                    <circle
                      cx={x}
                      cy={toY(pt.ber)}
                      r={4.2}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth={1.4}
                    />
                  )
                )}
                {showSer && pt.ser >= Math.pow(10, yMinExp - 0.1) && (
                  pt.isZeroSer ? (
                    <polygon
                      points={`${x},${toY(pt.ser) + 4.5} ${x - 4.5},${toY(pt.ser) - 3.5} ${x + 4.5},${toY(pt.ser) - 3.5}`}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.7}
                      strokeDasharray="2 1"
                    />
                  ) : (
                    <rect
                      x={x - 3.5}
                      y={toY(pt.ser) - 3.5}
                      width={7}
                      height={7}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.8}
                    />
                  )
                )}
              </g>
            );
          })}

          {/* Hover crosshair */}
          {hoverXDb !== null && (
            <line
              x1={toX(hoverXDb)}
              y1={padT}
              x2={toX(hoverXDb)}
              y2={padT + plotH}
              stroke="#475569"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          )}

          {/* Axis labels */}
          <text
            x={padL + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            className="fill-slate-800 font-semibold"
            fontSize={13}
          >
            {xLabel}
          </text>
          <text
            x={18}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 18 ${padT + plotH / 2})`}
            className="fill-slate-800 font-semibold"
            fontSize={13}
          >
            Error Probability (log scale)
          </text>
        </svg>

        {/* Smart-clamped hover readout (never overflows container on phone/laptop) */}
        {hoverXDb !== null && (
          <div
            className="mt-2 sm:mt-0 sm:absolute sm:top-3 sm:pointer-events-none bg-white/95 border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-[11px] font-mono tabular-nums z-10"
            style={{
              left: hoverXDb > (xMin + xMax) / 2 ? '11%' : undefined,
              right: hoverXDb <= (xMin + xMax) / 2 ? '5%' : undefined,
            }}
          >
            <div className="font-semibold text-slate-900 mb-1">
              {mode === 'ebn0' ? 'Eb/N0' : 'Es/N0'} = {hoverXDb.toFixed(1)} dB
            </div>
            {modIds.map((id) => {
              const r =
                mode === 'ebn0'
                  ? theoreticalErrorRates(id, hoverXDb)
                  : theoreticalErrorRatesFromEsN0(id, hoverXDb);
              return (
                <div
                  key={id}
                  className="flex items-center gap-2.5 text-slate-700"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: MODULATIONS[id].color }}
                  />
                  <span className="w-12 font-semibold">{id}</span>
                  {showBer && <span>BER {formatRate(r.ber, 2)}</span>}
                  {showSer && (
                    <span className="text-slate-500">
                      SER {formatRate(r.ser, 2)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Legend row */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-700">
        {modIds.map((id) => (
          <span key={id} className="inline-flex items-center gap-1.5 font-medium">
            <span
              className="w-3.5 h-0.5 rounded inline-block"
              style={{ backgroundColor: MODULATIONS[id].color }}
            />
            {id}
          </span>
        ))}
        <span className="sm:ml-auto text-[11px] text-slate-500">
          {showBer && showSer
            ? 'Solid = BER · Dashed = SER · ● = Sim BER · □ = Sim SER'
            : showBer
            ? 'Solid = Theory BER · ● = Simulated BER'
            : 'Dashed = Theory SER · □ = Simulated SER'}
        </span>
      </div>
    </div>
  );
}
