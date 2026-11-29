export function summarizeFrameTimes(samples) {
  const sorted = samples.filter(ms => Number.isFinite(ms) && ms > 0).sort((a, b) => a - b);
  const frameCount = sorted.length;
  if (!frameCount) {
    return { averageMs: null, p95Ms: null, p99Ms: null, low1Fps: null, frameCount };
  }

  const mean = times => times.reduce((sum, ms) => sum + ms, 0) / times.length;
  const percentile = fraction => sorted[Math.ceil(frameCount * fraction) - 1];
  const slowest = sorted.slice(-Math.ceil(frameCount * 0.01));
  return {
    averageMs: mean(sorted),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    low1Fps: 1000 / mean(slowest),
    frameCount,
  };
}
