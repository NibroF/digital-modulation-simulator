import { useCallback, useEffect, useRef, useState } from 'react';
import type { ModulationId } from '../lib/modulation';
import type {
  SingleSimResult,
  SweepPointResult,
  SweepSimResult,
} from '../workers/simWorker';

export interface SimProgress {
  progress: number;
  processedBits: number;
  totalBits: number;
  bitErrors: number;
  symbolErrors: number;
}

export function useModWorker() {
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<SimProgress | null>(null);

  const ensureWorker = useCallback(() => {
    if (!workerRef.current) {
      workerRef.current = new Worker(
        new URL('../workers/simWorker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return workerRef.current;
  }, []);

  const cancel = useCallback(() => {
    reqIdRef.current++;
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
    setRunning(false);
    setProgress(null);
  }, []);

  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const runSingle = useCallback(
    (
      modId: ModulationId,
      ebN0dB: number,
      numBits: number,
      maxScatter = 1800
    ): Promise<SingleSimResult | null> => {
      const worker = ensureWorker();
      const requestId = ++reqIdRef.current;
      setRunning(true);
      setProgress({
        progress: 0,
        processedBits: 0,
        totalBits: numBits,
        bitErrors: 0,
        symbolErrors: 0,
      });

      return new Promise((resolve) => {
        const handleMessage = (e: MessageEvent) => {
          const data = e.data;
          if (!data || data.requestId !== requestId) return;
          if (data.type === 'progress') {
            setProgress({
              progress: data.progress,
              processedBits: data.processedBits,
              totalBits: data.totalBits,
              bitErrors: data.bitErrors,
              symbolErrors: data.symbolErrors,
            });
          } else if (data.type === 'single-done') {
            worker.removeEventListener('message', handleMessage);
            setRunning(false);
            setProgress(null);
            resolve(data.result as SingleSimResult);
          }
        };
        worker.addEventListener('message', handleMessage);
        worker.postMessage({
          type: 'single',
          requestId,
          modId,
          ebN0dB,
          numBits,
          maxScatter,
          chunkSymbols: 30000,
        });
      });
    },
    [ensureWorker]
  );

  const runSweep = useCallback(
    (
      modId: ModulationId,
      mode: 'ebn0' | 'esn0',
      dbPoints: number[],
      bitsPerPoint: number,
      onPartial?: (points: SweepPointResult[]) => void,
      minErrorsEarlyStop = 120
    ): Promise<SweepSimResult | null> => {
      const worker = ensureWorker();
      const requestId = ++reqIdRef.current;
      setRunning(true);
      setProgress({
        progress: 0,
        processedBits: 0,
        totalBits: dbPoints.length * bitsPerPoint,
        bitErrors: 0,
        symbolErrors: 0,
      });

      return new Promise((resolve) => {
        const handleMessage = (e: MessageEvent) => {
          const data = e.data;
          if (!data || data.requestId !== requestId) return;
          if (data.type === 'sweep-progress') {
            setProgress({
              progress: data.progress,
              processedBits: Math.round(
                data.progress * dbPoints.length * bitsPerPoint
              ),
              totalBits: dbPoints.length * bitsPerPoint,
              bitErrors: 0,
              symbolErrors: 0,
            });
            onPartial?.(data.points as SweepPointResult[]);
          } else if (data.type === 'sweep-done') {
            worker.removeEventListener('message', handleMessage);
            setRunning(false);
            setProgress(null);
            resolve(data.result as SweepSimResult);
          }
        };
        worker.addEventListener('message', handleMessage);
        worker.postMessage({
          type: 'sweep',
          requestId,
          modId,
          mode,
          dbPoints,
          bitsPerPoint,
          minErrorsEarlyStop,
        });
      });
    },
    [ensureWorker]
  );

  return { runSingle, runSweep, cancel, running, progress };
}
