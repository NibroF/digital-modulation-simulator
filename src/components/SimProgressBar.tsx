import { Square } from 'lucide-react';
import { formatCount } from '../lib/modulation';
import type { SimProgress } from '../hooks/useModSim';

interface SimProgressBarProps {
  label: string;
  progress: SimProgress | null;
  onCancel: () => void;
  compact?: boolean;
}

export function SimProgressBar({
  label,
  progress,
  onCancel,
  compact = false,
}: SimProgressBarProps) {
  const ratio = Math.max(0, Math.min(1, progress?.progress ?? 0));
  const pct = Math.round(ratio * 100);

  return (
    <div
      className={`rounded-lg border border-blue-200 bg-blue-50/70 ${
        compact ? 'p-3' : 'p-4'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-blue-950 truncate">
            {label}
          </div>
          {progress && (
            <div className="text-[11px] font-mono tabular-nums text-blue-800/80 mt-0.5">
              {formatCount(progress.processedBits)} /{' '}
              {formatCount(progress.totalBits)} bits
              {progress.symbolErrors > 0
                ? ` · ${formatCount(progress.symbolErrors)} sym err`
                : ''}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-semibold tabular-nums text-blue-900">
            {pct}%
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap"
          >
            <Square className="w-3 h-3" />
            Cancel
          </button>
        </div>
      </div>

      <div
        className="w-full h-2 bg-blue-100 rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="h-full bg-blue-600 rounded-full transition-[width] duration-150 ease-out"
          style={{ width: `${Math.max(2, pct)}%` }}
        />
      </div>
    </div>
  );
}
