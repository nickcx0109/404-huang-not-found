/** Seconds the voice waits after a shot appears, so it starts once the fade-in is under way. */
export const DEFAULT_VOICE_DELAY = 0.3;
/** Seconds a voiced shot stays up after the voice has finished. */
export const DEFAULT_VOICE_TAIL = 0.5;
const DEFAULT_SFX_VOLUME = 0.8;

function fail(message) {
  throw new RangeError(message);
}

function fileName(value, label) {
  if (typeof value !== 'string' || !value.trim()) fail(`${label} needs a file path`);
  return value;
}

function unit(value, fallback, label) {
  if (value === undefined) return fallback;
  if (!(Number.isFinite(value) && value >= 0 && value <= 1)) fail(`${label} must be a number from 0 to 1`);
  return value;
}

function seconds(value, fallback, label) {
  if (value === undefined) return fallback;
  if (!(Number.isFinite(value) && value >= 0)) fail(`${label} must be a number of seconds >= 0`);
  return value;
}

/**
 * Checks the optional audio fields every shot may carry and returns them in one shape.
 *
 *   voice        a speech file; the shot lasts until it is finished (unless `duration` says otherwise)
 *   voiceVolume  0 to 1, default 1
 *   voiceDelay   seconds from the start of the shot until the voice begins (default 0.3)
 *   voiceTail    seconds the shot stays after the voice ends (default 0.5)
 *   sfx          `[{ src, at, volume? }]`: sound effects started `at` seconds into the shot
 *
 * @returns {{ voice: null | { src: string, volume: number, delay: number, tail: number },
 *             sfx: { src: string, at: number, volume: number }[] }}
 */
export function parseShotAudio(spec) {
  const voice = spec?.voice === undefined ? null : {
    src: fileName(spec.voice, 'voice'),
    volume: unit(spec.voiceVolume, 1, 'voiceVolume'),
    delay: seconds(spec.voiceDelay, DEFAULT_VOICE_DELAY, 'voiceDelay'),
    tail: seconds(spec.voiceTail, DEFAULT_VOICE_TAIL, 'voiceTail'),
  };
  if (spec?.sfx !== undefined && !Array.isArray(spec.sfx)) fail('sfx must be an array of { src, at }');
  const sfx = (spec?.sfx ?? []).map((cue, index) => {
    if (cue === null || typeof cue !== 'object') fail(`sfx ${index} must be { src, at }`);
    if (!(Number.isFinite(cue.at) && cue.at >= 0)) fail(`sfx ${index} needs "at" (seconds from the start of the shot)`);
    return {
      src: fileName(cue.src, `sfx ${index}`),
      at: cue.at,
      volume: unit(cue.volume, DEFAULT_SFX_VOLUME, `sfx ${index} volume`),
    };
  });
  sfx.sort((a, b) => a.at - b.at); // Array#sort is stable, so cues at the same time keep their order
  return { voice, sfx };
}
