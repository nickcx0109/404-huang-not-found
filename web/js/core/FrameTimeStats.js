/** Collects complete frame intervals in milliseconds and draw calls for those frames. */
export class FrameTimeStats {
  constructor() {
    this.frameTimes = [];
    this.elapsedMs = 0;
    this.drawCalls = 0;
  }

  record(frameMs, drawCalls) {
    this.frameTimes.push(frameMs);
    this.elapsedMs += frameMs;
    this.drawCalls += drawCalls;
  }

  summary() {
    const frames = this.frameTimes.length;
    if (frames === 0) return null;
    const sorted = [...this.frameTimes].sort((a, b) => a - b);
    return {
      frames,
      elapsedMs: this.elapsedMs,
      averageMs: this.elapsedMs / frames,
      p95Ms: sorted[Math.ceil(frames * 0.95) - 1],
      worstMs: sorted[frames - 1],
      averageDrawCalls: this.drawCalls / frames,
    };
  }
}
