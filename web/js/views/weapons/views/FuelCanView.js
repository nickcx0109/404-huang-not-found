import { WeaponView } from '../WeaponView.js';
import { ClipKit } from './ClipKit.js';

/**
 * The chapter 3 fuel barrel in both hands (FuelCan): held low in the middle of the view, so most of the screen
 * stays clear while it is carried. Nothing is fired.
 */
export class FuelCanView extends WeaponView {
  static id = 'fuel_barrel';
  static hold = { position: [0, -0.5, -0.72], rotation: [0.18, 0, 0] };
  static clips = { equip: ClipKit.raise({ seconds: 0.45 }) };
  static fireInterval = 0;
  static handling = 1;
}
