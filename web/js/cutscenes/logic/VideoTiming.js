const FAILED_VIDEO_SECONDS = 2;

export function hasVideo(spec) {
  return Object.hasOwn(spec ?? {}, 'video');
}

export function parseVideo(spec) {
  if (typeof spec?.video !== 'string' || !spec.video.trim()) {
    throw new RangeError('A video panel needs a video path');
  }
  const { video, loop = false, muted = true } = spec;
  if (typeof loop !== 'boolean' || typeof muted !== 'boolean') {
    throw new TypeError('Video loop and muted must be booleans');
  }
  return { video, loop, muted };
}

export function videoDuration(spec, fallback, ...durations) {
  const known = durations.filter(seconds => Number.isFinite(seconds) && seconds > 0);
  return spec.duration ?? (known.length ? Math.max(...known) : fallback ?? FAILED_VIDEO_SECONDS);
}

/** Native video loops on its own. This maps an explicit timeline seek to the clip. */
export function videoTime(elapsed, duration, loop) {
  return loop ? elapsed % duration : Math.min(elapsed, duration);
}
