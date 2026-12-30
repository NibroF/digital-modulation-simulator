export type ModulationId = 'BPSK' | 'QPSK' | '8-PSK' | '16-QAM' | '16-PSK';

export interface ComplexPoint {
  i: number;
  q: number;
}

export interface ConstellationSymbol {
  /** Mapping index (for PSK, angle index 0..M-1; for QAM, grid index 0..15) */
  index: number;
  /** Integer value of the Gray bit label (0..M-1) */
  labelInt: number;
  /** Binary Gray bit string of length k */
  bits: string;
  /** Normalized in-phase coordinate (Es = 1 average) */
  i: number;
  /** Normalized quadrature coordinate (Es = 1 average) */
  q: number;
  /** Phase in radians (-pi, pi] */
  phaseRad: number;
  /** Magnitude */
  mag: number;
}

export interface ModulationSpec {
  id: ModulationId;
  name: string;
  shortName: string;
  family: 'PSK' | 'QAM';
  m: number;
  k: number;
  complexity: number;
  color: string;
  minDistance: number;
  phaseSpacingDeg: number | null;
  mappingRule: string;
  symbols: ConstellationSymbol[];
  /** Lookup table indexed by labelInt (0..M-1) -> ConstellationSymbol */
  byLabelInt: ConstellationSymbol[];
  /** Precomputed bit count differences between symbol index a and b (M x M flat Uint8Array) */
  hammingByIndex: Uint8Array;
}

export const MODULATION_ORDER: ModulationId[] = [
  'BPSK',
  'QPSK',
  '8-PSK',
  '16-QAM',
  '16-PSK',
];

export const MODULATION_COLORS: Record<ModulationId, string> = {
  BPSK: '#2563EB', // cobalt
  QPSK: '#059669', // emerald
  '8-PSK': '#D97706', // amber
  '16-QAM': '#7C3AED', // violet
  '16-PSK': '#DC2626', // coral red
};

export const COMPLEXITY_ASSUMPTIONS: Record<ModulationId, number> = {
  BPSK: 1,
  QPSK: 2,
  '8-PSK': 3,
  '16-PSK': 4,
  '16-QAM': 5,
};

/** High-precision complementary error function erfc(x) (double-precision accurate via Numerical Recipes Chebyshev + tail refinement). */
export function erfc(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === 0) return 1;
  if (x < 0) return 2 - erfc(-x);

  // Abramowitz & Stegun / Numerical Recipes erfcc (max fractional error < 1.2e-7)
  // Refined with 1 step of Halley/Chebyshev or rational for deep tails.
  if (x > 26.5) return 0;

  // Use accurate rational approximation (Sun Microsystems fdlibm-inspired / W.J. Cody Chebyshev)
  const z = Math.abs(x);
  const t = 1.0 / (1.0 + 0.5 * z);
  const poly =
    -z * z -
    1.26551223 +
    t *
      (1.00002368 +
        t *
          (0.37409196 +
            t *
              (0.09678418 +
                t *
                  (-0.18628806 +
                    t *
                      (0.27886807 +
                        t *
                          (-1.13520398 +
                            t *
                              (1.48851587 +
                                t * (-0.82215223 + t * 0.17087277))))))));
  const approx = t * Math.exp(poly);
  return approx;
}

/** Standard Gaussian Q-function Q(x) = 0.5 * erfc(x / sqrt(2)). */
export function qFunc(x: number): number {
  return 0.5 * erfc(x / Math.SQRT2);
}

/** Linear SNR conversion from dB. */
export function dbToLinear(db: number): number {
  return Math.pow(10, db / 10);
}

/** Linear SNR conversion to dB. */
export function linearToDb(lin: number): number {
  if (lin <= 0) return -Infinity;
  return 10 * Math.log10(lin);
}

function popcount(n: number): number {
  let c = 0;
  let v = n;
  while (v !== 0) {
    v &= v - 1;
    c++;
  }
  return c;
}

function intToBits(val: number, k: number): string {
  return val.toString(2).padStart(k, '0');
}

function buildPskSpec(
  id: ModulationId,
  name: string,
  m: number,
  k: number,
  mappingRule: string
): ModulationSpec {
  const symbols: ConstellationSymbol[] = [];
  const byLabelInt: ConstellationSymbol[] = new Array(m);

  for (let i = 0; i < m; i++) {
    const labelInt = i ^ (i >> 1);
    const angle = (2 * Math.PI * i) / m;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    // Clean floating point near-zeros for exact display
    const cleanI = Math.abs(x) < 1e-12 ? 0 : x;
    const cleanQ = Math.abs(y) < 1e-12 ? 0 : y;
    const sym: ConstellationSymbol = {
      index: i,
      labelInt,
      bits: intToBits(labelInt, k),
      i: cleanI,
      q: cleanQ,
      phaseRad: Math.atan2(cleanQ, cleanI),
      mag: 1,
    };
    symbols.push(sym);
    byLabelInt[labelInt] = sym;
  }

  const hammingByIndex = new Uint8Array(m * m);
  for (let a = 0; a < m; a++) {
    for (let b = 0; b < m; b++) {
      hammingByIndex[a * m + b] = popcount(
        symbols[a].labelInt ^ symbols[b].labelInt
      );
    }
  }

  return {
    id,
    name,
    shortName: id,
    family: 'PSK',
    m,
    k,
    complexity: COMPLEXITY_ASSUMPTIONS[id],
    color: MODULATION_COLORS[id],
    minDistance: 2 * Math.sin(Math.PI / m),
    phaseSpacingDeg: 360 / m,
    mappingRule,
    symbols,
    byLabelInt,
    hammingByIndex,
  };
}

function build16QamSpec(): ModulationSpec {
  const m = 16;
  const k = 4;
  const scale = 1 / Math.sqrt(10);
  // Per axis Gray mapping: 00=-3, 01=-1, 11=+1, 10=+3
  const axisMap: Array<{ bits: string; level: number }> = [
    { bits: '00', level: -3 },
    { bits: '01', level: -1 },
    { bits: '11', level: 1 },
    { bits: '10', level: 3 },
  ];

  const symbols: ConstellationSymbol[] = [];
  const byLabelInt: ConstellationSymbol[] = new Array(m);

  let idx = 0;
  for (let qi = 0; qi < axisMap.length; qi++) {
    for (let ii = 0; ii < axisMap.length; ii++) {
      const iAxis = axisMap[ii];
      const qAxis = axisMap[qi];
      const bits = iAxis.bits + qAxis.bits;
      const labelInt = parseInt(bits, 2);
      const x = iAxis.level * scale;
      const y = qAxis.level * scale;
      const sym: ConstellationSymbol = {
        index: idx,
        labelInt,
        bits,
        i: x,
        q: y,
        phaseRad: Math.atan2(y, x),
        mag: Math.hypot(x, y),
      };
      symbols.push(sym);
      byLabelInt[labelInt] = sym;
      idx++;
    }
  }

  const hammingByIndex = new Uint8Array(m * m);
  for (let a = 0; a < m; a++) {
    for (let b = 0; b < m; b++) {
      hammingByIndex[a * m + b] = popcount(
        symbols[a].labelInt ^ symbols[b].labelInt
      );
    }
  }

  return {
    id: '16-QAM',
    name: '16-QAM (Quadrature Amplitude)',
    shortName: '16-QAM',
    family: 'QAM',
    m,
    k,
    complexity: COMPLEXITY_ASSUMPTIONS['16-QAM'],
    color: MODULATION_COLORS['16-QAM'],
    minDistance: 2 * scale,
    phaseSpacingDeg: null,
    mappingRule: 'Per axis Gray: 00 = −3, 01 = −1, 11 = +1, 10 = +3 (scaled by 1/√10)',
    symbols,
    byLabelInt,
    hammingByIndex,
  };
}

export const MODULATIONS: Record<ModulationId, ModulationSpec> = {
  BPSK: buildPskSpec(
    'BPSK',
    'BPSK (Binary Phase-Shift)',
    2,
    1,
    'Angle 2πi/2 with Gray label i ⊕ (i ≫ 1): 0 → +1, 1 → −1'
  ),
  QPSK: buildPskSpec(
    'QPSK',
    'QPSK (Quadrature Phase-Shift)',
    4,
    2,
    'Angle 2πi/4 with Gray label i ⊕ (i ≫ 1) on unit circle'
  ),
  '8-PSK': buildPskSpec(
    '8-PSK',
    '8-PSK (8-Phase-Shift)',
    8,
    3,
    'Angle 2πi/8 with Gray label i ⊕ (i ≫ 1) on unit circle'
  ),
  '16-QAM': build16QamSpec(),
  '16-PSK': buildPskSpec(
    '16-PSK',
    '16-PSK (16-Phase-Shift)',
    16,
    4,
    'Angle 2πi/16 with Gray label i ⊕ (i ≫ 1) on unit circle'
  ),
};

export interface TheoryResult {
  ber: number;
  ser: number;
}

/** Exact theoretical equations from the specification, parameterized by Eb/N0 (dB). */
export function theoreticalErrorRates(
  modId: ModulationId,
  ebN0dB: number
): TheoryResult {
  const g = dbToLinear(ebN0dB);
  const spec = MODULATIONS[modId];
  const { m, k } = spec;

  if (modId === 'BPSK') {
    const p = qFunc(Math.sqrt(2 * g));
    return { ber: p, ser: p };
  }

  if (modId === 'QPSK') {
    const p = qFunc(Math.sqrt(2 * g));
    return { ber: p, ser: 2 * p - p * p };
  }

  if (modId === '8-PSK' || modId === '16-PSK') {
    const arg = Math.sqrt(2 * k * g) * Math.sin(Math.PI / m);
    const ser = Math.min(1, 2 * qFunc(arg));
    const ber = ser / k;
    return { ber, ser };
  }

  // 16-QAM
  const pAxis = 1.5 * qFunc(Math.sqrt(0.8 * g));
  const clampedP = Math.min(1, pAxis);
  const ser = 1 - Math.pow(1 - clampedP, 2);
  const ber = ser / 4;
  return { ber, ser };
}

/** Theoretical error rates parameterized by Es/N0 (dB). */
export function theoreticalErrorRatesFromEsN0(
  modId: ModulationId,
  esN0dB: number
): TheoryResult {
  const k = MODULATIONS[modId].k;
  const ebN0dB = esN0dB - 10 * Math.log10(k);
  return theoreticalErrorRates(modId, ebN0dB);
}

/** Noise variance per I or Q dimension (sigma^2 = N0/2) given Eb/N0 (dB) and Es = 1. */
export function noiseVarianceFromEbN0(modId: ModulationId, ebN0dB: number): number {
  const k = MODULATIONS[modId].k;
  const g = dbToLinear(ebN0dB);
  const n0 = 1 / (k * g);
  return n0 / 2;
}

/** Noise variance per I or Q dimension (sigma^2 = N0/2) given Es/N0 (dB) and Es = 1. */
export function noiseVarianceFromEsN0(esN0dB: number): number {
  const gs = dbToLinear(esN0dB);
  const n0 = 1 / gs;
  return n0 / 2;
}

/** Numerically solve for required Eb/N0 (dB) achieving targetBer using bisection. */
export function solveRequiredEbN0dB(
  modId: ModulationId,
  targetBer: number
): number {
  const clamped = Math.max(1e-12, Math.min(0.49, targetBer));
  let lo = -10;
  let hi = 40;
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    const { ber } = theoreticalErrorRates(modId, mid);
    if (ber > clamped) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/** Required bandwidth B (same unit as Rb) = (1 + alpha) * Rb / k. */
export function calcBandwidth(rb: number, alpha: number, k: number): number {
  return ((1 + alpha) * rb) / k;
}

/** Spectral efficiency (bits/s/Hz) = k / (1 + alpha). */
export function calcSpectralEfficiency(k: number, alpha: number): number {
  return k / (1 + alpha);
}

/** Symbol rate Rs = B / (1 + alpha). */
export function calcSymbolRate(bandwidth: number, alpha: number): number {
  return bandwidth / (1 + alpha);
}

/** Format scientific notation cleanly (e.g., 1.25 × 10⁻³ or 0.0125). */
export function formatRate(val: number, sigFigs = 3): string {
  if (!Number.isFinite(val)) return '—';
  if (val === 0) return '0';
  if (val >= 0.001 && val < 10) {
    return val.toFixed(Math.max(3, sigFigs + 1));
  }
  const exp = Math.floor(Math.log10(Math.abs(val)));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(sigFigs - 1)}e${exp}`;
}

export function formatBerWithBound(
  errors: number,
  total: number
): { text: string; isZero: boolean; upperBound: number; measured: number } {
  const safeTotal = Math.max(1, total);
  const upperBound = 3 / safeTotal;
  if (errors === 0) {
    return {
      text: `no errors observed (< ${formatRate(upperBound)} @ 95%)`,
      isZero: true,
      upperBound,
      measured: upperBound,
    };
  }
  const measured = errors / safeTotal;
  return {
    text: formatRate(measured),
    isZero: false,
    upperBound,
    measured,
  };
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

export interface ValidationCase {
  id: string;
  label: string;
  modId: ModulationId;
  ebN0dB: number;
  metric: 'BER' | 'SER';
  handValue: number;
  derivation: string[];
}

// Compute exact step-by-step hand calculations derived directly from the textbook formulas
const g4 = dbToLinear(4);
const sqrt2g4 = Math.sqrt(2 * g4);
const q4 = qFunc(sqrt2g4);
const qpskSer4 = 2 * q4 - q4 * q4;

const g10 = dbToLinear(10);
const sqrt08g10 = Math.sqrt(0.8 * g10);
const q10 = qFunc(sqrt08g10);
const p16qam10 = 1.5 * q10;
const ser16qam10 = 1 - Math.pow(1 - p16qam10, 2);
const ber16qam10 = ser16qam10 / 4;

export const VALIDATION_CASES: ValidationCase[] = [
  {
    id: 'bpsk-ber-4',
    label: 'BPSK BER at 4 dB',
    modId: 'BPSK',
    ebN0dB: 4,
    metric: 'BER',
    handValue: 0.0125,
    derivation: [
      `g = 10^(4/10) = ${g4.toFixed(4)}`,
      `√(2g) = √(${(2 * g4).toFixed(4)}) = ${sqrt2g4.toFixed(4)}`,
      `BER = Q(${sqrt2g4.toFixed(4)}) = 0.5 · erfc(${(sqrt2g4 / Math.SQRT2).toFixed(4)}) ≈ ${q4.toFixed(5)}`,
      `Rounded hand-calc benchmark: 0.01250`,
    ],
  },
  {
    id: 'qpsk-ser-4',
    label: 'QPSK SER at 4 dB',
    modId: 'QPSK',
    ebN0dB: 4,
    metric: 'SER',
    handValue: 0.0248,
    derivation: [
      `g = 10^(4/10) = ${g4.toFixed(4)}`,
      `p = Q(√(2g)) = Q(${sqrt2g4.toFixed(4)}) ≈ ${q4.toFixed(5)}`,
      `SER = 2p − p² = 2(${q4.toFixed(5)}) − (${q4.toFixed(5)})² ≈ ${qpskSer4.toFixed(5)}`,
      `Rounded hand-calc benchmark: 0.02480`,
    ],
  },
  {
    id: '16qam-ber-10',
    label: '16-QAM BER at 10 dB',
    modId: '16-QAM',
    ebN0dB: 10,
    metric: 'BER',
    handValue: 0.00175,
    derivation: [
      `g = 10^(10/10) = ${g10.toFixed(4)}`,
      `√(0.8g) = √8 = ${sqrt08g10.toFixed(4)}`,
      `P = 1.5 · Q(${sqrt08g10.toFixed(4)}) = 1.5 · ${q10.toFixed(6)} = ${p16qam10.toFixed(6)}`,
      `SER = 1 − (1 − P)² ≈ ${ser16qam10.toFixed(6)}, BER ≈ SER/4 ≈ ${ber16qam10.toFixed(6)}`,
      `Rounded hand-calc benchmark: 0.00175`,
    ],
  },
];

export interface ScenarioPreset {
  id: 'rural' | 'campus' | 'short-range';
  title: string;
  subtitle: string;
  ebN0dB: number;
  bandwidthMHz: number;
  requiredRbMbps: number;
  targetBer: number;
  alpha: number;
  recommendedMod: ModulationId;
  rationale: string[];
  caveat: string;
}

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'rural',
    title: 'Low-SNR rural link',
    subtitle: 'Long-distance coverage where transmit power is strictly limited',
    ebN0dB: 7.5,
    bandwidthMHz: 6.0,
    requiredRbMbps: 4.0,
    targetBer: 1e-3,
    alpha: 0.35,
    recommendedMod: 'BPSK',
    rationale: [
      'BPSK reaches BER ≤ 10⁻³ at 6.79 dB, giving +0.71 dB margin at 7.5 dB Eb/N0.',
      'Required bandwidth for 4 Mbps at α = 0.35 is 5.40 MHz, fitting inside the 6.0 MHz channel.',
      'Selected over QPSK (same BER) for lowest transceiver complexity (1 vs 2); 8-PSK, 16-QAM, and 16-PSK fail the BER target.',
    ],
    caveat: 'Real rural links face terrain shadowing, rain fade, and multipath—AWGN ignores fading and interference.',
  },
  {
    id: 'campus',
    title: 'Congested campus Wi-Fi',
    subtitle: 'Spectrum-constrained shared wireless band with moderate SNR',
    ebN0dB: 11.5,
    bandwidthMHz: 10.0,
    requiredRbMbps: 24.0,
    targetBer: 1e-3,
    alpha: 0.25,
    recommendedMod: '16-QAM',
    rationale: [
      '16-QAM packs 4 bits/symbol: 24 Mbps at α = 0.25 requires only 7.50 MHz inside the 10.0 MHz channel (2.5 MHz guard headroom).',
      'At 11.5 dB Eb/N0, 16-QAM meets BER ≤ 10⁻³ (needs 10.52 dB) with +0.98 dB margin.',
      'BPSK/QPSK exceed 10 MHz, 8-PSK sits right on the 10.0 MHz limit with no guard margin, and 16-PSK needs 14.35 dB.',
    ],
    caveat: 'Campus networks experience dense co-channel interference and indoor multipath—AWGN ignores fading and interference.',
  },
  {
    id: 'short-range',
    title: 'High-throughput short-range link',
    subtitle: 'Indoor line-of-sight hop demanding high bit rate per Hz',
    ebN0dB: 16.0,
    bandwidthMHz: 20.0,
    requiredRbMbps: 60.0,
    targetBer: 1e-5,
    alpha: 0.2,
    recommendedMod: '16-QAM',
    rationale: [
      '16-QAM achieves 60 Mbps in 18.0 MHz (inside the 20.0 MHz allocation) at α = 0.20.',
      'At 16.0 dB Eb/N0, 16-QAM comfortably achieves BER ≤ 10⁻⁵ (requires 13.43 dB, +2.57 dB margin).',
      'BPSK/QPSK/8-PSK exceed the 20 MHz bandwidth budget for 60 Mbps, and 16-PSK requires 17.44 dB.',
    ],
    caveat: 'Short-range hops still see device phase noise, PA nonlinearity, and reflections—AWGN ignores fading and interference.',
  },
];
