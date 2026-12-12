import { CutsceneOverlay } from './CutsceneOverlay.js';
import { ensureCutsceneStyles } from './ensureCutsceneStyles.js';

const TRAILER_URL = new URL('../../assets/trailer/trailer.mp4', import.meta.url).href;
const START_TIMEOUT_MS = 10000;

/** Plays the trailer on the media element's clock, using the cutscene overlay for input. */
export class TrailerScreen {
  constructor(host, i18n) {
    this.host = host;
    this.i18n = i18n;
  }

  async play() {
    await ensureCutsceneStyles();
    const overlay = new CutsceneOverlay(this.host, {
      i18n: this.i18n,
      // The media clock can keep running while the browser delays animation frames.
      hold: { requestFrame: step => setTimeout(step, 16), cancelFrame: id => clearTimeout(id) },
    });
    overlay.root.classList.add('cs-trailer');
    const video = document.createElement('video');
    video.className = 'cs-video';
    video.preload = 'auto';
    video.playsInline = true;
    overlay.stage.append(video);
    overlay.showSkipHint();

    const lifetime = new AbortController();
    let startTimeout;
    try {
      return await new Promise(resolve => {
        const start = (allowPrompt = false) => {
          startTimeout = setTimeout(() => resolve('error'), START_TIMEOUT_MS);
          video.play().then(() => clearTimeout(startTimeout), error => {
            clearTimeout(startTimeout);
            if (lifetime.signal.aborted) return;
            if (allowPrompt && error.name === 'NotAllowedError') {
              overlay.waitForStart(() => start(), { hintKey: 'trailer.gateHint' });
            } else {
              resolve('error');
            }
          });
        };
        overlay.onSkip = () => resolve('skipped');
        video.addEventListener('ended', () => resolve('ended'), { signal: lifetime.signal });
        video.addEventListener('error', () => resolve('error'), { signal: lifetime.signal });
        video.src = TRAILER_URL;
        start(true);
      });
    } finally {
      lifetime.abort();
      clearTimeout(startTimeout);
      video.pause();
      video.removeAttribute('src');
      video.load();
      overlay.close();
    }
  }
}
