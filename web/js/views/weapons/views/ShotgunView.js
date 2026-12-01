import { Clip } from '../Clip.js';
import { ClipKit } from './ClipKit.js';
import { RoundReloadView } from './RoundReloadView.js';

// ShotgunView: the pump shotgun (ShotgunModel). Parts: pump. Every shot is followed by a pump;
// reloading rolls the gun over and gives it a short push with each shell.
const PUMP = 0.075;

const fire = ClipKit.shot({ seconds: 0.8, kick: 0.06, rise: 0.2, roll: -0.05, parts: {
  'pump.pos.z': [[0, 0], [0.32, 0], [0.42, PUMP, 'out'], [0.47, PUMP], [0.57, 0, 'in']],
  'gun.rot.y': [[0, 0], [0.3, 0], [0.42, 0.06, 'inOut'], [0.62, 0, 'inOut']],
} });

const reload = new Clip('reload', 0.24, {
  'gun.rot.z': [[0, 0], [0.24, -0.55, 'inOut']],
  'gun.rot.x': [[0, 0], [0.24, 0.18, 'inOut']],
  'gun.pos.y': [[0, 0], [0.24, 0.03, 'inOut']],
});

const loadRound = new Clip('loadRound', 0.18, {
  'gun.pos.x': [[0, 0], [0.055, 0.022, 'out'], [0.11, -0.008, 'inOut'], [0.18, 0, 'inOut']],
  'gun.pos.y': [[0, 0], [0.055, -0.025, 'out'], [0.18, 0, 'inOut']],
  'gun.rot.x': [[0, 0], [0.055, -0.12, 'out'], [0.18, 0, 'inOut']],
});

export class ShotgunView extends RoundReloadView {
  static id = 'shotgun';
  static hold = { position: [0.12, -0.2, -0.46], rotation: [0.02, 0.03, 0] };
  static clips = { equip: ClipKit.raise({ seconds: 0.55 }), fire, reload, loadRound };
  static fireInterval = 0;
  static handling = 0.7;
}
