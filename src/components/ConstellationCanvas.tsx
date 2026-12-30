import { useEffect, useRef, useState } from 'react';
import { MODULATIONS, type ModulationId } from '../lib/modulation';
import type { ScatterPoint } from '../workers/simWorker';

interface ConstellationCanvasProps {
  modId: ModulationId;
  mode: 'clean' | 'noisy';
  scatterPoints?: ScatterPoint[];
  showBoundaries?: boolean;
  showLabels?: boolean;
  size?: number;
  range?: number;
  title?: string;
  subtitle?: string;
}

export function ConstellationCanvas({
  modId,
  mode,
  scatterPoints = [],
  showBoundaries = true,
  showLabels = true,
  range = 1.65,
  title,
  subtitle,
}: ConstellationCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverCoord, setHoverCoord] = useState<{ i: number; q: number } | null>(
    null
  );
  const [dim, setDim] = useState(360);

  const spec = MODULATIONS[modId];

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 360;
      const clamped = Math.max(240, Math.min(520, Math.floor(w)));
      setDim(clamped);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = dim * dpr;
    canvas.height = dim * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, dim, dim);

    const pad = 34;
    const plotW = dim - pad * 2;
    const plotH = dim - pad * 2;
    const cx = pad + plotW / 2;
    const cy = pad + plotH / 2;
    const scale = plotW / (2 * range);

    const toX = (i: number) => cx + i * scale;
    const toY = (q: number) => cy - q * scale;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dim, dim);

    // Subtle grid
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1;
    const ticks = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];
    for (const t of ticks) {
      if (Math.abs(t) > range) continue;
      const gx = toX(t);
      const gy = toY(t);
      ctx.beginPath();
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, dim - pad);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pad, gy);
      ctx.lineTo(dim - pad, gy);
      ctx.stroke();
    }

    // Clip to plot area for boundaries and scatter
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, plotW, plotH);
    ctx.clip();

    // Unit circle guide for PSK
    if (spec.family === 'PSK') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Decision boundaries
    if (showBoundaries) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);

      if (modId === 'BPSK') {
        ctx.beginPath();
        ctx.moveTo(toX(0), pad);
        ctx.lineTo(toX(0), dim - pad);
        ctx.stroke();
      } else if (spec.family === 'PSK') {
        const m = spec.m;
        const rLine = range * 2;
        for (let idx = 0; idx < m; idx++) {
          const angle = ((2 * idx + 1) * Math.PI) / m;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(toX(rLine * Math.cos(angle)), toY(rLine * Math.sin(angle)));
          ctx.stroke();
        }
      } else if (modId === '16-QAM') {
        const th = 2 / Math.sqrt(10);
        for (const v of [-th, 0, th]) {
          ctx.beginPath();
          ctx.moveTo(toX(v), pad);
          ctx.lineTo(toX(v), dim - pad);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pad, toY(v));
          ctx.lineTo(dim - pad, toY(v));
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    // Primary axes
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(pad, cy);
    ctx.lineTo(dim - pad, cy);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx, pad);
    ctx.lineTo(cx, dim - pad);
    ctx.stroke();

    // Noisy scatter points (correct first, then errors on top so errors stand out clearly)
    if (mode === 'noisy' && scatterPoints.length > 0) {
      // Correct received symbols
      ctx.fillStyle = 'rgba(37, 99, 235, 0.34)';
      for (let idx = 0; idx < scatterPoints.length; idx++) {
        const pt = scatterPoints[idx];
        if (pt.isError) continue;
        const x = toX(pt.rxI);
        const y = toY(pt.rxQ);
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Error symbols as crisp coral-red "x" marks (shape + hue encoding)
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.92)';
      ctx.lineWidth = 1.5;
      const rCross = 3.1;
      for (let idx = 0; idx < scatterPoints.length; idx++) {
        const pt = scatterPoints[idx];
        if (!pt.isError) continue;
        const x = toX(pt.rxI);
        const y = toY(pt.rxQ);
        ctx.beginPath();
        ctx.moveTo(x - rCross, y - rCross);
        ctx.lineTo(x + rCross, y + rCross);
        ctx.moveTo(x + rCross, y - rCross);
        ctx.lineTo(x - rCross, y + rCross);
        ctx.stroke();
      }
    }

    ctx.restore();

    // Plot border
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(pad, pad, plotW, plotH);

    // Axis ticks & labels
    ctx.fillStyle = '#64748b';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const t of [-1, 0, 1]) {
      if (Math.abs(t) > range) continue;
      ctx.fillText(t === 0 ? '0' : t.toFixed(1), toX(t), dim - pad + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const t of [-1, 0, 1]) {
      if (Math.abs(t) > range) continue;
      ctx.fillText(t === 0 ? '0' : t.toFixed(1), pad - 6, toY(t));
    }

    // Axis titles
    ctx.fillStyle = '#334155';
    ctx.font = '500 11px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('I (In-Phase)', cx, dim - 2);
    ctx.save();
    ctx.translate(11, cy);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('Q (Quadrature)', 0, 0);
    ctx.restore();

    // Ideal constellation points & Gray labels
    for (const sym of spec.symbols) {
      const x = toX(sym.i);
      const y = toY(sym.q);

      if (mode === 'clean') {
        ctx.fillStyle = spec.color;
        ctx.beginPath();
        ctx.arc(x, y, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // High-contrast ideal target marker over scatter
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (showLabels) {
        ctx.font = `${spec.m === 16 ? 9.5 : 10.5}px "IBM Plex Mono", monospace`;
        const label = sym.bits;

        let lx = x;
        let ly = y;
        if (spec.family === 'PSK') {
          const offsetR = spec.m === 16 ? 0.24 : 0.21;
          const ang = sym.phaseRad;
          lx = toX(sym.i + offsetR * Math.cos(ang));
          ly = toY(sym.q + offsetR * Math.sin(ang));
          // Ensure BPSK labels stay clearly above axis
          if (modId === 'BPSK') {
            lx = x;
            ly = y - 16;
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
        } else {
          lx = x;
          ly = y - 12;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
        }

        const metrics = ctx.measureText(label);
        const tw = metrics.width + 5;
        const th = 12;
        const bx = lx - tw / 2;
        const by =
          spec.family === 'PSK' && modId !== 'BPSK' ? ly - th / 2 : ly - th + 1;

        // Clean legible backing behind labels when noisy
        ctx.fillStyle =
          mode === 'clean'
            ? 'rgba(255, 255, 255, 0.88)'
            : 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(bx, by, tw, th);

        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx, by + th / 2);
      }
    }
  }, [dim, modId, mode, scatterPoints, showBoundaries, showLabels, range, spec]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pad = 34;
    const plotW = dim - pad * 2;
    const cx = pad + plotW / 2;
    const cy = pad + plotW / 2;
    const scale = plotW / (2 * range);
    if (x < pad || x > dim - pad || y < pad || y > dim - pad) {
      setHoverCoord(null);
      return;
    }
    setHoverCoord({
      i: (x - cx) / scale,
      q: (cy - y) / scale,
    });
  };

  const errCount = scatterPoints.filter((p) => p.isError).length;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col">
      {(title || subtitle) && (
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            {title && (
              <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          {hoverCoord ? (
            <span className="text-[11px] font-mono tabular-nums text-slate-600 shrink-0">
              I={hoverCoord.i >= 0 ? '+' : ''}
              {hoverCoord.i.toFixed(2)}, Q={hoverCoord.q >= 0 ? '+' : ''}
              {hoverCoord.q.toFixed(2)}
            </span>
          ) : (
            <span className="text-[11px] font-mono text-slate-400 shrink-0">
              Es = 1
            </span>
          )}
        </div>
      )}

      <div ref={containerRef} className="w-full flex justify-center">
        <canvas
          ref={canvasRef}
          style={{ width: dim, height: dim }}
          className="cursor-crosshair block"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverCoord(null)}
        />
      </div>

      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-500">
        {mode === 'clean' ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: spec.color }}
              />
              Ideal symbol (Gray label)
            </span>
            {showBoundaries && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t border-dashed border-slate-400 inline-block" />
                Decision boundary
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-900 inline-block" />
              Ideal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600/50 inline-block" />
              Correct Rx
            </span>
            <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
              <span className="font-mono leading-none font-bold">×</span>
              Symbol error ({errCount} plotted)
            </span>
          </div>
        )}
        <span className="font-mono tabular-nums text-slate-400">
          M={spec.m} · k={spec.k}
        </span>
      </div>
    </div>
  );
}
