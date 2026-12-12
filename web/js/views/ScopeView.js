import { AdsTransition } from './AdsTransition.js';

const ZOOM_SECONDS = 0.12;
const SCOPED_CLASS = 'is-scoped';
const HALF_DEGREES_TO_RADIANS = Math.PI / 360;

/**
 * Presents AimState: the camera's field of view narrows by the scope's zoom (and the mouse turns
 * slower by the same share, so the aim stays steady), a dark ring with a thin cross covers the screen,
 * the gun model in hand is hidden and the normal crosshair is faded out (CSS, the `is-scoped` class on
 * the body). ADS instead lines up the gun's own sights and applies a small amount of zoom.
 */
export class ScopeView {
  /**
   * @param {object} options
   * @param {AimState} options.scope
   * @param {THREE.PerspectiveCamera} options.camera
   * @param {Document} options.doc
   * @param {{lookScale: number}} [options.controller]  turns slower while zoomed
   * @param {() => ({visible: boolean, setAds?: Function}|null)} [options.weaponView]  the loaded first-person gun
   */
  constructor({ scope, camera, doc, controller = null, weaponView = () => null }) {
    this.scope = scope;
    this.camera = camera;
    this.doc = doc;
    this.controller = controller;
    this.weaponView = weaponView;
    this.baseFov = camera.fov;
    this.baseHalfFovTangent = Math.tan(this.baseFov * HALF_DEGREES_TO_RADIANS);
    this.blend = 0;
    this.zoom = 1;
    this.ads = new AdsTransition();
    this.el = doc.createElement('div');
    this.el.className = 'scope-overlay';
    for (const part of ['ring', 'line-h', 'line-v', 'dot']) {
      const node = doc.createElement('i');
      node.className = 'scope-overlay__' + part;
      this.el.appendChild(node);
    }
    doc.body.appendChild(this.el);
  }

  /** Once a frame. @param {number} dt seconds */
  update(dt) {
    this.scope.update();
    const scoped = this.scope.scoped;
    if (scoped) this.zoom = this.scope.zoom;
    const step = dt / ZOOM_SECONDS;
    const blend = this.blend = Math.min(1, Math.max(0, this.blend + (scoped ? step : -step)));
    const eased = blend * blend * (3 - 2 * blend);
    const scopeFov = this.baseFov + (this.baseFov / this.zoom - this.baseFov) * eased;
    this.ads.update(dt, this.scope.aimedWeapon);
    const { weapon, amount } = this.ads;
    const aimedFov = weapon
      ? Math.atan(this.baseHalfFovTangent / weapon.adsZoom) / HALF_DEGREES_TO_RADIANS : this.baseFov;
    const adsFov = this.baseFov + (aimedFov - this.baseFov) * amount;
    this._setFov(Math.min(scopeFov, adsFov));
    const on = scoped && this.blend > 0.5;
    this.doc.body.classList.toggle(SCOPED_CLASS, scoped);
    this.el.classList.toggle('is-on', on);
    const gun = this.weaponView();
    if (gun) {
      gun.visible = !scoped && this.blend < 0.5;
      gun.setAds?.(weapon, amount);
    }
  }

  /**
   * Lowers the scope at once, without the ease (Esc, the window losing focus). The game stops updating
   * while the mouse is free, so an eased lowering would leave the paused view zoomed in, gun hidden.
   */
  drop() {
    this.scope.cancel();
    this._rest();
  }

  /** The camera, the mouse, the gun and the overlay as they are with no scope. */
  _rest() {
    this.blend = 0;
    this.ads.reset();
    this._setFov(this.baseFov);
    const gun = this.weaponView();
    if (gun) {
      gun.visible = true;
      gun.setAds?.(null, 0);
    }
    this.doc.body.classList.remove(SCOPED_CLASS);
    this.el.classList.remove('is-on');
  }

  _setFov(fov) {
    if (fov !== this.camera.fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.controller) this.controller.lookScale = fov / this.baseFov;
  }

  dispose() {
    this._rest();
    this.el.remove();
  }
}
