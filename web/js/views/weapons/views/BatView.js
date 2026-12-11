import { MeleeView } from './MeleeView.js';
import { ClipKit } from './ClipKit.js';
import { Clip } from '../Clip.js';

// The charge and follow-through share the contact pose. The first part is sampled from
// the simulation clock, so only an actual swing event starts the follow-through.
const poses = {
  'gun.pos.x': [-0.13, -0.04, -0.16],
  'gun.pos.y': [0.17, 0.03, -0.025],
  'gun.pos.z': [0.085, -0.11, -0.04],
  'gun.rot.x': [-0.05, -0.48, -0.93],
  'gun.rot.y': [-0.18, 0.42, 1.3],
  'gun.rot.z': [-0.44, 0.16, 0.62],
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
