import { PicturePanel } from './PicturePanel.js';
import { VideoPanel } from './VideoPanel.js';
import { hasVideo } from './logic/VideoTiming.js';

/** The panel for a spec with `video` or `image`: shots that sit on a picture or clip build theirs here. */
export function panelFor(spec, assetUrl) {
  const Panel = hasVideo(spec) ? VideoPanel : PicturePanel;
  return new Panel(spec, assetUrl);
}
