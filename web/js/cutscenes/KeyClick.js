/**
 * The short electronic tick for each typed character, made with WebAudio
 * so it needs no sound file. Silent until `unlock()` is called from a click,
 * and silent whenever the audio context is not actually running, so ticks
 * are never queued up and burst out together when the browser lets sound start.
 */
export class KeyClick {
  /**
   * @param {{ volume?: number, audioContext?: (new () => AudioContext) | null }} options
   *   `audioContext` is the AudioContext class to use (a fake in tests); by default the browser's.
   */
  constructor({ volume = 0.05, audioContext = undefined } = {}) {
    this.volume = Number.isFinite(volume) ? Math.max(0, volume) : 0;
    this.AudioContextClass = audioContext === undefined
      ? globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null
      : audioContext;
    this.ctx = null;
  }

  /**
   * Browsers only allow sound after the user clicks. Call this synchronously
   * inside the click handler (not after an await), so the context may start.
   */
  unlock() {
    if (!this.AudioContextClass) return;
    this.ctx ??= new this.AudioContextClass();
    if (this.ctx.state === 'suspended') this.ctx.resume?.()?.catch?.(() => {});
  }

  play() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !(this.volume > 0)) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1500 + Math.random() * 400, now);
    gain.gain.setValueAtTime(this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.04);
  }

  close() {
    this.ctx?.close?.()?.catch?.(() => {});
    this.ctx = null;
  }
}
