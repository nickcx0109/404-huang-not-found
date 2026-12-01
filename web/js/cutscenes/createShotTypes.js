import { ShotTypes } from './ShotTypes.js';
import { ImageShot } from './ImageShot.js';
import { SplitShot } from './SplitShot.js';
import { TitleShot } from './TitleShot.js';
import { VideoShot } from './VideoShot.js';

export function createShotTypes() {
  return new ShotTypes()
    .register('image', ImageShot)
    .register('split', SplitShot)
    .register('title', TitleShot)
    .register('video', VideoShot);
}
