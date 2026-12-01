import { Clip } from '../Clip.js';
import { ClipKit } from './ClipKit.js';
import { RoundReloadView } from './RoundReloadView.js';

// RevolverView: the revolver (RevolverModel). Parts: cylinder, hammer. The cylinder turns one
// chamber per shot; during reload it swings out and indexes once per inserted round.
const CHAMBER = Math.PI / 3;

const fire = ClipKit.shot({ seconds: 0.6, kick: 0.04, rise: 0.32, roll: -0.08, parts: {
  'hammer.rot.x': [[0, 0.5], [0.04, 0, 'out'], [0.35, 0], [0.5, 0.5, 'inOut']],
  'cylinder.rot.z': [[0, 0], [0.35, 0], [0.5, CHAMBER, 'inOut'], [0.6, CHAMBER]],
} });
// The clip ends a sixth of a turn on; back at idle the cylinder is at 0, which looks the same.

const reload = new Clip('reload', 0.24, {
  'cylinder.pos.x': [[0, 0], [0.24, -0.032, 'out']],
  'gun.rot.x': [[0, 0], [0.24, 0.38, 'inOut']],
  'gun.rot.z': [[0, 0], [0.24, -0.52, 'inOut']],
  'gun.pos.y': [[0, 0], [0.24, 0.04, 'inOut']],
});

const loadRound = new Clip('loadRound', 0.18, {
  'cylinder.rot.z': [[0, 0], [0.14, CHAMBER, 'inOut']],
  'gun.pos.y': [[0, 0], [0.055, -0.018, 'out'], [0.18, 0, 'inOut']],
});

export class RevolverView extends RoundReloadView {
  static id = 'revolver';
  static hold = { position: [0.11, -0.15, -0.4], rotation: [0.02, 0.05, 0] };
  static clips = { equip: ClipKit.raise({ seconds: 0.5 }), fire, reload, loadRound };
  static fireInterval = 0;
  static handling = 1;
}
