import { ShotTypes } from './ShotTypes.js';
import { CardShot } from './CardShot.js';
import { ImageShot } from './ImageShot.js';
import { NewsShot } from './NewsShot.js';
import { SplitShot } from './SplitShot.js';
import { TerminalShot } from './TerminalShot.js';
import { TitleShot } from './TitleShot.js';
import { VideoShot } from './VideoShot.js';

export function createShotTypes() {
  return new ShotTypes()
    .register('card', CardShot)
    .register('image', ImageShot)
    .register('news', NewsShot)
    .register('split', SplitShot)
    .register('terminal', TerminalShot)
    .register('title', TitleShot)
    .register('video', VideoShot);
}
