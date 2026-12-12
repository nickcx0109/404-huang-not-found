import { PicturePanel } from './PicturePanel.js';
import { VideoPanel } from './VideoPanel.js';
import { hasVideo } from './logic/VideoTiming.js';

/** The panel for a spec with `video` or `image`: shots that sit on a picture or clip build theirs here. `loads` paces the clips. */
export function panelFor(spec, assetUrl, loads = null) {
  return hasVideo(spec) ? new VideoPanel(spec, assetUrl, undefined, loads) : new PicturePanel(spec, assetUrl);
}
