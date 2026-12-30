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
  height = 330,
  title,
  subtitle,
}: BerSerChartProps) {
  const [hoverXDb, setHoverXDb] = useState<number | null>(null);

  const width = 720;
  const padL = 62;
  const padR = 24;
  const padT = 20;
  const padB = 46;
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
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      {(title || subtitle) && (
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            {title && (
              <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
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

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block cursor-crosshair select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverXDb(null)}
        >
          {/* Plot background */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="#fcfdff"
            stroke="#e2e8f0"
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
                  stroke={exp === yMinExp || exp === 0 ? '#e2e8f0' : '#f1f5f9'}
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono"
                  fontSize={10.5}
                >
                  {exp === 0 ? '1' : `10^${exp}`}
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
                  stroke="#f1f5f9"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={padT + plotH + 17}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono"
                  fontSize={10.5}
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
                  strokeWidth={1.25}
                  strokeDasharray="6 4"
                />
                <text
                  x={width - padR - 4}
                  y={toY(targetBer) - 5}
                  textAnchor="end"
                  className="fill-red-700 font-mono"
                  fontSize={10}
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
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  opacity={0.55}
                />
                <text
                  x={Math.min(width - padR - 4, Math.max(padL + 4, toX(activeXDb) + 4))}
                  y={padT + 12}
                  textAnchor={activeXDb > xMax - 3 ? 'end' : 'start'}
                  className="fill-slate-700 font-mono"
                  fontSize={9.5}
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
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  opacity={0.8}
                />
              )}
              {showBer && c.berPath && (
                <path
                  d={c.berPath}
                  fill="none"
                  stroke={c.color}
                  strokeWidth={2.2}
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
                      points={`${x},${toY(pt.ber) + 4.5} ${x - 4.5},${toY(pt.ber) - 3.5} ${x + 4.5},${toY(pt.ber) - 3.5}`}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.8}
                    />
                  ) : (
                    <circle
                      cx={x}
                      cy={toY(pt.ber)}
                      r={3.8}
                      fill={color}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    />
                  )
                )}
                {showSer && pt.ser >= Math.pow(10, yMinExp - 0.1) && (
                  pt.isZeroSer ? (
                    <polygon
                      points={`${x},${toY(pt.ser) + 4} ${x - 4},${toY(pt.ser) - 3} ${x + 4},${toY(pt.ser) - 3}`}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.5}
                      strokeDasharray="2 1"
                    />
                  ) : (
                    <rect
                      x={x - 3.2}
                      y={toY(pt.ser) - 3.2}
                      width={6.4}
                      height={6.4}
                      fill="#ffffff"
                      stroke={color}
                      strokeWidth={1.7}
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
              stroke="#64748b"
              strokeWidth={1}
              strokeDasharray="2 2"
            />
          )}

          {/* Axis labels */}
          <text
            x={padL + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            className="fill-slate-700 font-medium"
            fontSize={12}
          >
            {xLabel}
          </text>
          <text
            x={16}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${padT + plotH / 2})`}
            className="fill-slate-700 font-medium"
            fontSize={12}
          >
            Error Probability (log scale)
          </text>
        </svg>

        {/* Crosshair tooltip readout */}
        {hoverXDb !== null && (
          <div
            className="absolute top-2 pointer-events-none bg-white/95 border border-slate-200 rounded-md px-2.5 py-2 shadow-sm text-[11px] font-mono tabular-nums z-10"
            style={{
              left:
                hoverXDb > (xMin + xMax) / 2
                  ? '12%'
                  : undefined,
              right:
                hoverXDb <= (xMin + xMax) / 2
                  ? '6%'
                  : undefined,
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
                <div key={id} className="flex items-center gap-2 text-slate-700">
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: MODULATIONS[id].color }}
                  />
                  <span className="w-12">{id}</span>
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
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-700">
        {modIds.map((id) => (
          <span key={id} className="inline-flex items-center gap-1.5 font-medium">
            <span
              className="w-3 h-0.5 inline-block"
              style={{ backgroundColor: MODULATIONS[id].color }}
            />
            {id}
          </span>
        ))}
        <span className="ml-auto text-[11px] text-slate-400">
          {showBer && showSer
            ? 'Solid = BER · Dashed = SER · Circles = Sim BER · Squares = Sim SER'
            : showBer
            ? 'Solid = Theory BER · Circles = Simulated BER'
            : 'Dashed = Theory SER · Squares = Simulated SER'}
        </span>
      </div>
    </div>
  );
}
