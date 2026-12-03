/**
 * The volume of every music track that is sounding, as time passes. One track is current; changing
 * it fades the old one out while the new one fades in (a cross-fade). Each fade follows an
 * equal-power curve, so the sum of two crossing tracks sounds as loud as one. A change of level on
 * the current track (turning down for the pause menu) glides instead of jumping.
 *
 * A track only starts fading in once `ready(key)` says it can play (its file is loaded), so a slow
 * download does not eat the fade.
 */
export class MusicMixer {
  constructor({ fadeSeconds = 2, levelSeconds = 0.6 } = {}) {
    this.fadeSeconds = fadeSeconds;
    this.levelSeconds = levelSeconds;
    /** @type {{key: string, fade: number, level: number, direction: 1|-1}[]} */
    this.voices = [];
    this.current = null;
  }

  /**
   * Moves time on by `dt` seconds toward `target` (null: silence) and returns every voice that sounds.
   * @param {number} dt
   * @param {{key: string, level: number}|null} target
   * @param {(key: string) => boolean} [ready]
   * @returns {{key: string, gain: number}[]}
   */
  update(dt, target, ready = () => true) {
    const key = target?.key ?? null;
    if (key !== this.current) this.#switchTo(key, target?.level ?? 0);
    const step = Math.max(0, Number.isFinite(dt) ? dt : 0);
    for (const voice of this.voices) {
      if (voice.direction > 0 && !ready(voice.key)) continue;
      voice.fade = clamp01(voice.fade + voice.direction * fadeStep(step, this.fadeSeconds));
      if (voice.key === key) voice.level = approach(voice.level, target.level, fadeStep(step, this.levelSeconds));
    }
    this.voices = this.voices.filter(voice => voice.direction > 0 || voice.fade > 0);
    return this.voices.map(voice => ({ key: voice.key, gain: voice.level * equalPower(voice.fade) }));
  }

  #switchTo(key, level) {
    for (const voice of this.voices) voice.direction = -1;
    this.current = key;
    if (key === null) return;
    const returning = this.voices.find(voice => voice.key === key);
    if (returning) {
      returning.direction = 1;
    } else {
      this.voices.push({ key, fade: 0, level, direction: 1 });
    }
  }
}

/** Gain for fade position 0..1 on a quarter sine: two opposite fades always add up to the same power. */
export function equalPower(fade) {
  return Math.sin(clamp01(fade) * Math.PI / 2);
}

function fadeStep(dt, seconds) {
  return seconds > 0 ? dt / seconds : Infinity;
}

function approach(value, target, step) {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}
