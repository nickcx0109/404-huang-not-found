import { I18n } from '../../../i18n/I18n.js';

/**
 * The gameplay keys the key sheet lists, in order. Each row's words are i18n keys.
 * test/ControlsReference.test.js checks them against the input code, so a rebind cannot drift unnoticed.
 */
export const CONTROL_ROWS = Object.freeze([
  { id: 'move', capKeys: ['controls.key.wasd', 'controls.key.arrows'], labelKey: 'controls.move' },
  { id: 'look', capKeys: ['controls.key.mouse'], labelKey: 'controls.look' },
  { id: 'sprint', capKeys: ['controls.key.shift'], labelKey: 'controls.sprint' },
  { id: 'jump', capKeys: ['controls.key.space'], labelKey: 'controls.jump' },
  { id: 'fire', capKeys: ['controls.key.leftClick'], labelKey: 'controls.fire' },
  { id: 'secondary', capKeys: ['controls.key.rightClick'], labelKey: 'controls.secondary' },
  { id: 'reload', capKeys: ['controls.key.r'], labelKey: 'controls.reload' },
  { id: 'interact', capKeys: ['controls.key.e'], labelKey: 'controls.interact' },
  { id: 'holdInteract', capKeys: ['controls.key.holdE'], labelKey: 'controls.holdInteract' },
  { id: 'slots', capKeys: ['controls.key.digits'], labelKey: 'controls.slots' },
  { id: 'cycle', capKeys: ['controls.key.wheel'], labelKey: 'controls.cycle' },
  { id: 'throw', capKeys: ['controls.key.throwCombo'], labelKey: 'controls.throw' },
  { id: 'flashlight', capKeys: ['controls.key.f'], labelKey: 'controls.flashlight' },
  { id: 'squadOrder', capKeys: ['controls.key.g'], labelKey: 'controls.squadOrder' },
  { id: 'squadAddressee', capKeys: ['controls.key.t'], labelKey: 'controls.squadAddressee' },
  { id: 'squadPoint', capKeys: ['controls.key.v'], labelKey: 'controls.squadPoint' },
  { id: 'menu', capKeys: ['controls.key.esc'], labelKey: 'controls.menu' },
].map(row => Object.freeze({ ...row, capKeys: Object.freeze(row.capKeys) })));

/** The key sheet's data, with no DOM. */
export class ControlsReference {
  constructor(rows) {
    this._rows = rows;
  }

  static standard() { return new ControlsReference(CONTROL_ROWS); }

  rows() { return this._rows; }

  /** @returns {{id: string, caps: string[], label: string}[]} */
  describe(i18n = I18n.default) {
    return this._rows.map(row => ({
      id: row.id,
      caps: row.capKeys.map(key => i18n.t(key)),
      label: i18n.t(row.labelKey),
    }));
  }
}
