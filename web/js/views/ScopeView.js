const ZOOM_SECONDS = 0.12;
const SCOPED_CLASS = 'is-scoped';

/**
 * Draws a ScopeState: the camera's field of view narrows by the scope's zoom (and the mouse turns
 * slower by the same share, so the aim stays steady), a dark ring with a thin cross covers the screen,
 * the gun model in hand is hidden and the normal crosshair is faded out (CSS, the `is-scoped` class on
 * the body). With the scope down and settled it leaves the camera alone.
 */
export class ScopeView {
  /**
   * @param {object} options
   * @param {ScopeState} options.scope
   * @param {THREE.PerspectiveCamera} options.camera
   * @param {Document} options.doc
   * @param {{lookScale: number}} [options.controller]  turns slower while zoomed
   * @param {() => ({visible: boolean}|null)} [options.weaponView]  the first-person gun, once it has loaded
   */
  constructor({ scope, camera, doc, controller = null, weaponView = () => null }) {
    this.scope = scope;
    this.camera = camera;
    this.doc = doc;
    this.controller = controller;
    this.weaponView = weaponView;
    this.baseFov = camera.fov;
    this.blend = 0;
    this.zoom = 1;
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
    const blend = Math.min(1, Math.max(0, this.blend + (scoped ? step : -step)));
    if (blend !== this.blend || (blend === 0 && this.camera.fov !== this.baseFov)) {
      this.blend = blend;
      const eased = blend * blend * (3 - 2 * blend);
      const fov = this.baseFov + (this.baseFov / this.zoom - this.baseFov) * eased;
      if (fov !== this.camera.fov) {
        this.camera.fov = fov;
        this.camera.updateProjectionMatrix();
      }
      if (this.controller) this.controller.lookScale = fov / this.baseFov;
    }
    const on = scoped && this.blend > 0.5;
    this.doc.body.classList.toggle(SCOPED_CLASS, scoped);
    this.el.classList.toggle('is-on', on);
    const gun = this.weaponView();
    if (gun) gun.visible = !scoped && this.blend < 0.5;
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
    if (this.camera.fov !== this.baseFov) {
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
    if (this.controller) this.controller.lookScale = 1;
    const gun = this.weaponView();
    if (gun) gun.visible = true;
    this.doc.body.classList.remove(SCOPED_CLASS);
    this.el.classList.remove('is-on');
  }

  dispose() {
    this._rest();
    this.el.remove();
  }
}
