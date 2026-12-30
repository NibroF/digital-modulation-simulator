import {
  MODULATIONS,
  type ModulationId,
  dbToLinear,
} from '../lib/modulation';

export interface SymbolSampleRow {
  idx: number;
  txBits: string;
  txIndex: number;
  txI: number;
  txQ: number;
  rxI: number;
  rxQ: number;
  rxBits: string;
  rxIndex: number;
  bitErrors: number;
  isSymbolError: boolean;
}

export interface ScatterPoint {
  rxI: number;
  rxQ: number;
  txIndex: number;
  rxIndex: number;
  isError: boolean;
}

export interface SingleSimResult {
  modId: ModulationId;
  ebN0dB: number;
  esN0dB: number;
  sigma: number;
  n0: number;
  totalBits: number;
  totalSymbols: number;
  bitErrors: number;
  symbolErrors: number;
  first20: SymbolSampleRow[];
  scatterPoints: ScatterPoint[];
  durationMs: number;
}

export interface SweepPointResult {
  xDb: number;
  ebN0dB: number;
  totalBits: number;
  totalSymbols: number;
  bitErrors: number;
  symbolErrors: number;
}

export interface SweepSimResult {
  modId: ModulationId;
  mode: 'ebn0' | 'esn0';
  points: SweepPointResult[];
  durationMs: number;
}

type WorkerRequest =
  | {
      type: 'single';
      requestId: number;
      modId: ModulationId;
      ebN0dB: number;
      numBits: number;
      maxScatter?: number;
      chunkSymbols?: number;
    }
  | {
      type: 'sweep';
      requestId: number;
      modId: ModulationId;
      mode: 'ebn0' | 'esn0';
      dbPoints: number[];
      bitsPerPoint: number;
      minErrorsEarlyStop?: number;
    };

// Fast Gaussian PRNG using Box-Muller with cached spare sample
let hasSpare = false;
let spare = 0;

function randNormal(): number {
  if (hasSpare) {
    hasSpare = false;
    return spare;
  }
  let u1 = 0;
  let u2 = 0;
  // Avoid log(0)
  while (u1 <= 1e-12) u1 = Math.random();
  u2 = Math.random();
  const mag = Math.sqrt(-2.0 * Math.log(u1));
  const angle = 2.0 * Math.PI * u2;
  spare = mag * Math.sin(angle);
  hasSpare = true;
  return mag * Math.cos(angle);
}

// Track active request ID so canceled/superseded runs stop quickly between chunks
let activeRequestId = 0;

interface WorkerContextLike {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: unknown) => void;
}

const ctx = self as unknown as WorkerContextLike;

ctx.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  activeRequestId = msg.requestId;

  if (msg.type === 'single') {
    runSingle(msg);
  } else if (msg.type === 'sweep') {
    runSweep(msg);
  }
};

function runSingle(msg: Extract<WorkerRequest, { type: 'single' }>) {
  const start = performance.now();
  const spec = MODULATIONS[msg.modId];
  const { m, k, symbols, hammingByIndex } = spec;

  const totalSymbols = Math.max(1, Math.floor(msg.numBits / k));
  const totalBits = totalSymbols * k;

  const g = dbToLinear(msg.ebN0dB);
  const n0 = 1 / (k * g);
  const sigma = Math.sqrt(n0 / 2);
  const esN0dB = msg.ebN0dB + 10 * Math.log10(k);

  // Flat typed arrays for inner-loop speed
  const symI = new Float64Array(m);
  const symQ = new Float64Array(m);
  for (let s = 0; s < m; s++) {
    symI[s] = symbols[s].i;
    symQ[s] = symbols[s].q;
  }

  const maxScatter = msg.maxScatter ?? 1800;
  const maxScatterErrors = 400;
  const scatterPoints: ScatterPoint[] = [];
  let scatterCorrectCount = 0;
  let scatterErrorCount = 0;
  const scatterStride = Math.max(1, Math.floor(totalSymbols / maxScatter));

  const first20: SymbolSampleRow[] = [];

  let bitErrors = 0;
  let symbolErrors = 0;
  let processed = 0;
  const chunkSymbols = msg.chunkSymbols ?? 25000;

  const isBpsk = msg.modId === 'BPSK';
  const isQpsk = msg.modId === 'QPSK';
  const is16Qam = msg.modId === '16-QAM';
  const qamScale = 1 / Math.sqrt(10);
  const qamThresh = 2 * qamScale;

  // Map QAM grid index directly from axis levels (-3,-1,+1,+3 => 0,1,2,3)
  // Remember in build16QamSpec: outer loop qi (0..3), inner loop ii (0..3)
  // axisMap order: 00(-3)->0, 01(-1)->1, 11(+1)->2, 10(+3)->3

  const stepChunk = () => {
    if (activeRequestId !== msg.requestId) return;

    const end = Math.min(totalSymbols, processed + chunkSymbols);

    for (let n = processed; n < end; n++) {
      // Pick random symbol index uniformly (equivalent to k independent random bits)
      const txIdx = (Math.random() * m) | 0;
      const txX = symI[txIdx];
      const txY = symQ[txIdx];

      const rxX = txX + sigma * randNormal();
      const rxY = txY + sigma * randNormal();

      // Minimum-distance detection (exact Euclidean distance to constellation points)
      let rxIdx = 0;
      if (isBpsk) {
        // BPSK: index 0 is (+1,0), index 1 is (-1,0)
        rxIdx = rxX >= 0 ? 0 : 1;
      } else if (isQpsk) {
        // QPSK: index 0:(1,0), 1:(0,1), 2:(-1,0), 3:(0,-1)
        const absX = rxX >= 0 ? rxX : -rxX;
        const absY = rxY >= 0 ? rxY : -rxY;
        if (absX >= absY) {
          rxIdx = rxX >= 0 ? 0 : 2;
        } else {
          rxIdx = rxY >= 0 ? 1 : 3;
        }
      } else if (is16Qam) {
        let ii = 0;
        if (rxX < -qamThresh) ii = 0;
        else if (rxX < 0) ii = 1;
        else if (rxX < qamThresh) ii = 2;
        else ii = 3;

        let qi = 0;
        if (rxY < -qamThresh) qi = 0;
        else if (rxY < 0) qi = 1;
        else if (rxY < qamThresh) qi = 2;
        else qi = 3;

        rxIdx = qi * 4 + ii;
      } else {
        // General minimum Euclidean distance for 8-PSK / 16-PSK
        let bestDist = Infinity;
        for (let c = 0; c < m; c++) {
          const dx = rxX - symI[c];
          const dy = rxY - symQ[c];
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDist) {
            bestDist = d2;
            rxIdx = c;
          }
        }
      }

      const isErr = rxIdx !== txIdx;
      const bErr = isErr ? hammingByIndex[txIdx * m + rxIdx] : 0;
      if (isErr) {
        symbolErrors++;
        bitErrors += bErr;
      }

      if (n < 20) {
        first20.push({
          idx: n + 1,
          txBits: symbols[txIdx].bits,
          txIndex: txIdx,
          txI: txX,
          txQ: txY,
          rxI: rxX,
          rxQ: rxY,
          rxBits: symbols[rxIdx].bits,
          rxIndex: rxIdx,
          bitErrors: bErr,
          isSymbolError: isErr,
        });
      }

      // Collect scatter points: sample regular points plus guarantee visibility of errors
      if (isErr && scatterErrorCount < maxScatterErrors) {
        scatterPoints.push({
          rxI: rxX,
          rxQ: rxY,
          txIndex: txIdx,
          rxIndex: rxIdx,
          isError: true,
        });
        scatterErrorCount++;
      } else if (
        !isErr &&
        scatterCorrectCount < maxScatter - maxScatterErrors &&
        n % scatterStride === 0
      ) {
        scatterPoints.push({
          rxI: rxX,
          rxQ: rxY,
          txIndex: txIdx,
          rxIndex: rxIdx,
          isError: false,
        });
        scatterCorrectCount++;
      }
    }

    processed = end;

    if (processed < totalSymbols) {
      ctx.postMessage({
        type: 'progress',
        requestId: msg.requestId,
        progress: processed / totalSymbols,
        processedBits: processed * k,
        totalBits,
        bitErrors,
        symbolErrors,
      });
      setTimeout(stepChunk, 0);
    } else {
      const result: SingleSimResult = {
        modId: msg.modId,
        ebN0dB: msg.ebN0dB,
        esN0dB,
        sigma,
        n0,
        totalBits,
        totalSymbols,
        bitErrors,
        symbolErrors,
        first20,
        scatterPoints,
        durationMs: performance.now() - start,
      };
      ctx.postMessage({
        type: 'single-done',
        requestId: msg.requestId,
        result,
      });
    }
  };

  stepChunk();
}

function runSweep(msg: Extract<WorkerRequest, { type: 'sweep' }>) {
  const start = performance.now();
  const spec = MODULATIONS[msg.modId];
  const { m, k, symbols, hammingByIndex } = spec;

  const symI = new Float64Array(m);
  const symQ = new Float64Array(m);
  for (let s = 0; s < m; s++) {
    symI[s] = symbols[s].i;
    symQ[s] = symbols[s].q;
  }

  const isBpsk = msg.modId === 'BPSK';
  const isQpsk = msg.modId === 'QPSK';
  const is16Qam = msg.modId === '16-QAM';
  const qamThresh = 2 / Math.sqrt(10);

  const results: SweepPointResult[] = [];
  let pointIdx = 0;
  const maxSymPerPoint = Math.max(1000, Math.floor(msg.bitsPerPoint / k));
  const minErrors = msg.minErrorsEarlyStop ?? 120;

  const stepPoint = () => {
    if (activeRequestId !== msg.requestId) return;

    const xDb = msg.dbPoints[pointIdx];
    const ebN0dB =
      msg.mode === 'ebn0' ? xDb : xDb - 10 * Math.log10(k);
    const n0 =
      msg.mode === 'ebn0'
        ? 1 / (k * dbToLinear(xDb))
        : 1 / dbToLinear(xDb);
    const sigma = Math.sqrt(n0 / 2);

    let bitErrors = 0;
    let symbolErrors = 0;
    let syms = 0;

    for (let n = 0; n < maxSymPerPoint; n++) {
      const txIdx = (Math.random() * m) | 0;
      const rxX = symI[txIdx] + sigma * randNormal();
      const rxY = symQ[txIdx] + sigma * randNormal();

      let rxIdx = 0;
      if (isBpsk) {
        rxIdx = rxX >= 0 ? 0 : 1;
      } else if (isQpsk) {
        const absX = rxX >= 0 ? rxX : -rxX;
        const absY = rxY >= 0 ? rxY : -rxY;
        if (absX >= absY) {
          rxIdx = rxX >= 0 ? 0 : 2;
        } else {
          rxIdx = rxY >= 0 ? 1 : 3;
        }
      } else if (is16Qam) {
        const ii =
          rxX < -qamThresh ? 0 : rxX < 0 ? 1 : rxX < qamThresh ? 2 : 3;
        const qi =
          rxY < -qamThresh ? 0 : rxY < 0 ? 1 : rxY < qamThresh ? 2 : 3;
        rxIdx = qi * 4 + ii;
      } else {
        let bestDist = Infinity;
        for (let c = 0; c < m; c++) {
          const dx = rxX - symI[c];
          const dy = rxY - symQ[c];
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDist) {
            bestDist = d2;
            rxIdx = c;
          }
        }
      }

      syms++;
      if (rxIdx !== txIdx) {
        symbolErrors++;
        bitErrors += hammingByIndex[txIdx * m + rxIdx];
        // Allow faster sweep completion once statistical confidence is high (min 20k symbols)
        if (symbolErrors >= minErrors && syms >= 20000) break;
      }
    }

    results.push({
      xDb,
      ebN0dB,
      totalBits: syms * k,
      totalSymbols: syms,
      bitErrors,
      symbolErrors,
    });

    pointIdx++;
    ctx.postMessage({
      type: 'sweep-progress',
      requestId: msg.requestId,
      progress: pointIdx / msg.dbPoints.length,
      points: results.slice(),
    });

    if (pointIdx < msg.dbPoints.length) {
      setTimeout(stepPoint, 0);
    } else {
      const result: SweepSimResult = {
        modId: msg.modId,
        mode: msg.mode,
        points: results,
        durationMs: performance.now() - start,
      };
      ctx.postMessage({
        type: 'sweep-done',
        requestId: msg.requestId,
        result,
      });
    }
  };

  stepPoint();
}
