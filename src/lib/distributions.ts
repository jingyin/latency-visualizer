// Statistical distribution utilities for latency simulation

/**
 * Box-Muller transform to generate standard normal random numbers
 */
function boxMuller(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Generate a log-normal distributed random number
 * @param mu - Mean of the underlying normal distribution
 * @param sigma - Standard deviation of the underlying normal distribution
 */
export function logNormal(mu: number, sigma: number): number {
  const normal = boxMuller();
  return Math.exp(mu + sigma * normal);
}

/**
 * Generate a Pareto distributed random number (Type I)
 * @param xm - Scale parameter (minimum value)
 * @param alpha - Shape parameter (controls tail heaviness, lower = heavier tail)
 */
export function pareto(xm: number, alpha: number): number {
  const u = Math.random();
  return xm / Math.pow(u, 1 / alpha);
}

/**
 * Generate a shifted/generalized Pareto random number
 * This allows the distribution to start from a location parameter
 * @param location - Shift/location parameter
 * @param scale - Scale parameter
 * @param shape - Shape parameter (xi), positive = heavy tail
 */
export function generalizedPareto(location: number, scale: number, shape: number): number {
  const u = Math.random();
  if (Math.abs(shape) < 1e-10) {
    // Exponential case when shape approaches 0
    return location + scale * (-Math.log(u));
  }
  return location + (scale / shape) * (Math.pow(u, -shape) - 1);
}

/**
 * Sample latency from a bi-modal distribution with smooth blending
 * Fast path: log-normal distribution (majority of requests)
 * Slow path: Log-normal with heavier tail, smoothly blended from fast path
 *
 * The key insight is that both distributions are log-normal, but the slow path
 * has a higher mean and larger sigma, creating a natural smooth transition.
 */
export function sampleLatency(config: LatencyConfig): number {
  const isFastPath = Math.random() < config.fastPathProportion;

  if (isFastPath) {
    // Fast path: log-normal with configurable mean/sigma
    const latency = logNormal(config.fastPathMu, config.fastPathSigma);
    return Math.max(1, latency);
  } else {
    // Slow path: Use a heavier-tailed log-normal that naturally extends from fast path
    // The slow path mu is derived from slowPathXm (which represents the median of slow path)
    // The sigma is larger to create heavier tails
    const slowMu = Math.log(config.slowPathXm);
    // Alpha controls how heavy the tail is - lower alpha = heavier tail
    // We map alpha (1-4) to sigma (1.2 - 0.5)
    const slowSigma = 0.3 + (4 - config.slowPathAlpha) * 0.35;

    const latency = logNormal(slowMu, slowSigma);
    return Math.min(Math.max(1, latency), config.maxLatency);
  }
}

/**
 * Alternative: Sample with true Pareto tail but with overlap region
 * This creates a more realistic heavy tail while still having some smoothness
 */
export function sampleLatencyWithParetoTail(config: LatencyConfig): number {
  const isFastPath = Math.random() < config.fastPathProportion;

  if (isFastPath) {
    const latency = logNormal(config.fastPathMu, config.fastPathSigma);
    return Math.max(1, latency);
  } else {
    // For slow path, we use a mixture:
    // - 50% chance: extended log-normal (bridges the gap)
    // - 50% chance: true Pareto (creates the heavy tail)
    const useBridge = Math.random() < 0.5;

    if (useBridge) {
      // Bridge distribution: log-normal with mean between fast and slow
      const fastMedian = Math.exp(config.fastPathMu);
      const bridgeMu = Math.log(fastMedian * 2 + config.slowPathXm * 0.3);
      const latency = logNormal(bridgeMu, config.fastPathSigma * 1.5);
      return Math.min(Math.max(1, latency), config.maxLatency);
    } else {
      // True Pareto tail
      const latency = pareto(config.slowPathXm, config.slowPathAlpha);
      return Math.min(latency, config.maxLatency);
    }
  }
}

/**
 * Sample multiple latencies
 */
export function sampleBatch(config: LatencyConfig, count: number): number[] {
  const samples: number[] = new Array(count);
  for (let i = 0; i < count; i++) {
    samples[i] = sampleLatency(config);
  }
  return samples;
}

/**
 * Calculate percentile from sorted array
 */
export function percentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  const index = Math.ceil((p / 100) * sortedValues.length) - 1;
  return sortedValues[Math.max(0, Math.min(index, sortedValues.length - 1))];
}

/**
 * Calculate multiple percentiles from samples
 */
export function calculatePercentiles(samples: number[]): LatencyPercentiles {
  const sorted = [...samples].sort((a, b) => a - b);
  return {
    p50: percentile(sorted, 50),
    p75: percentile(sorted, 75),
    p90: percentile(sorted, 90),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
  };
}

/**
 * Bucket samples into histogram bins for heat map
 * Returns counts per bucket (logarithmic buckets)
 */
export function bucketSamples(
  samples: number[],
  minLatency: number,
  maxLatency: number,
  bucketCount: number
): number[] {
  const buckets = new Array(bucketCount).fill(0);
  const logMin = Math.log10(Math.max(1, minLatency));
  const logMax = Math.log10(maxLatency);
  const logRange = logMax - logMin;

  for (const sample of samples) {
    const logSample = Math.log10(Math.max(1, sample));
    const normalized = (logSample - logMin) / logRange;
    const bucketIndex = Math.min(
      bucketCount - 1,
      Math.max(0, Math.floor(normalized * bucketCount))
    );
    buckets[bucketIndex]++;
  }

  return buckets;
}

/**
 * Get the latency value for a given bucket index (logarithmic scale)
 */
export function getBucketLatency(
  bucketIndex: number,
  minLatency: number,
  maxLatency: number,
  bucketCount: number
): number {
  const logMin = Math.log10(Math.max(1, minLatency));
  const logMax = Math.log10(maxLatency);
  const logRange = logMax - logMin;
  const logValue = logMin + (bucketIndex / bucketCount) * logRange;
  return Math.pow(10, logValue);
}

export interface LatencyConfig {
  // Fast path parameters (log-normal)
  fastPathProportion: number; // 0.5 to 0.95
  fastPathMu: number; // log-space mean (e.g., log(50) ≈ 3.9 for 50ms median)
  fastPathSigma: number; // log-space std dev (e.g., 0.5 for moderate spread)

  // Slow path parameters
  slowPathXm: number; // Median slow path latency
  slowPathAlpha: number; // Shape parameter (lower = heavier tail, typically 1-4)

  // Bounds
  maxLatency: number; // Maximum latency cap
}

export interface LatencyPercentiles {
  p50: number;
  p75: number;
  p90: number;
  p95: number;
  p99: number;
  min: number;
  max: number;
}

/**
 * Create default configuration with sensible defaults
 */
export function createDefaultConfig(): LatencyConfig {
  return {
    fastPathProportion: 0.85,
    fastPathMu: Math.log(30), // ~30ms median for fast path
    fastPathSigma: 0.4,
    slowPathXm: 150, // Slow path median at 150ms
    slowPathAlpha: 2.0, // Moderate tail heaviness
    maxLatency: 5000, // 5 second cap
  };
}
