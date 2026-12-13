import { Shot } from './Shot.js';
import { VideoPanel } from './VideoPanel.js';
import { videoDuration } from './logic/VideoTiming.js';

/** A full-screen clip. The timeline keeps running if its media cannot play. */
export class VideoShot extends Shot {
  static durationFor(spec, fallback) {
    return videoDuration(spec, fallback);
  }

  constructor(spec, options) {
    super(spec, options);
    this.panel = new VideoPanel(spec, options.assetUrl, undefined, options.loads ?? null);
  }

  preload(signal) {
    return this.panel.preload(signal, this.retry);
  }

  resolveDuration(fallback) {
    return videoDuration(this.spec, fallback, this.panel.duration);
  }

  build() {
    return this.panel.build();
  }

  update(progress, timing) {
    this.panel.update(progress, timing);
  }

  unmount() {
    this.panel.unmount();
    super.unmount();
  }

  dispose() {
    this.panel.dispose();
  }
}
