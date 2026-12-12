import { MeleeView } from './MeleeView.js';
import { ClipKit } from './ClipKit.js';
import { Clip } from '../Clip.js';

// The charge and follow-through share the contact pose. The first part is sampled from
// the simulation clock, so only an actual swing event starts the follow-through.
// back = bat hauled well behind the shoulder, contact = mid-arc, through = far across the screen.
// Yaw travels about 2.8 rad (160 degrees), pitch 1.3 rad, roll 1.65 rad.
const poses = {
  'gun.pos.x': [-0.2, 0.0, -0.45],
  'gun.pos.y': [0.28, 0.0, -0.12],
  'gun.pos.z': [0.2, -0.16, -0.06],
  'gun.rot.x': [-0.1, -0.8, -1.4],
  'gun.rot.y': [-0.7, 0.7, 2.1],
  'gun.rot.z': [-0.7, 0.3, 0.95],
};
const tracks = makeKeys => Object.fromEntries(Object.entries(poses).map(([channel, values]) => [channel, makeKeys(...values)]));

// BatView: the baseball bat (BatModel), carried up on the right shoulder and swung across to
// the lower left.
export class BatView extends MeleeView {
  static id = 'bat';
  static hold = { position: [0.12, -0.27, -0.45], rotation: [0.95, -0.55, 0] };
  static clips = {
    equip: ClipKit.raise({ seconds: 0.45, tilt: 0.6 }),
    use: new Clip('windup', 1, tracks((back, contact) => [
      [0, 0], [0.73, back, 'out'], [0.83, back], [1, contact, 'in'],
    ])),
    fire: new Clip('fire', 0.34, tracks((back, contact, through) => [
      [0, contact], [0.085, through, 'out'], [0.13, through], [0.34, 0, 'inOut'],
    ]), [[0, 'swing'], [0, 'cut']]),
  };
  static handling = 0.8;
}
