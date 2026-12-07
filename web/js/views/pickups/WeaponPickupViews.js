import * as THREE from 'three';
import { EVENTS } from '../../game/events.js';
import { pickupPlacement } from './PickupModelLibrary.js';
import { standardPickupModels } from './standardPickupModels.js';
import { OutlinePulse } from '../outline/OutlinePulse.js';
import { OutlineShell } from '../outline/OutlineShell.js';

const DEFAULT_COLORS = Object.freeze({ body: '#4b504e', outline: '#ffb03a' });
const FLOOR_CLEARANCE = 0.025;
const RING_PADDING = 0.13;
const MIN_RING_RADIUS = 0.28;
const PULSE_PER_SECOND = 2.4;
/** Outline colour by the item's first pool (the marker type it is drawn for); others use `weapon`. */
const OUTLINE_COLORS = Object.freeze({ weapon: '#ffb03a', healing: '#ff6f61', throwable: '#ffe04a' });

/**
 * Ground models, a shared pulsing ring and a pulsing outline round the model (OutlineShell, one per
 * colour) for local and mirrored online pickups. An empty spot hides its model and its outline.
 */
export class WeaponPickupViews {
  constructor(scene, field, events, { colors = DEFAULT_COLORS, clock = () => performance.now() / 1000,
    models = standardPickupModels() } = {}) {
    this.scene = scene;
    this.field = field;
    this.clock = clock;
    this.models = models;
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.ring = new THREE.RingGeometry(0.74, 1, 24);
    this.ring.rotateX(-Math.PI / 2);
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: colors.body, roughness: 0.55, metalness: 0.3 });
    this.outlineMaterial = new THREE.MeshBasicMaterial({ color: colors.outline,
      fog: false, transparent: true, depthWrite: false });
    this._pulsedAt = -1;
    this.outlines = Object.fromEntries(Object.entries(OUTLINE_COLORS).map(([pool, color]) =>
      [pool, new OutlineShell({ color, pulse: new OutlinePulse({ min: 0.72, max: 1, perSecond: PULSE_PER_SECOND }), clock })]));
    this.views = new Map();
    for (const pickup of field.pickups) this.views.set(pickup.id, this._create(pickup));
    const unsubscribe = [
      events.on(EVENTS.WEAPON_PICKED_UP, ({ pickupId }) => this.refresh(pickupId)),
      // A weapon laid down while the game runs (G81) is a pickup the field did not have at the start.
      events.on(EVENTS.WEAPON_DROPPED, ({ pickupId }) => this.refresh(pickupId)),
    ];
    this._unsubscribe = () => { for (const off of unsubscribe) off(); };
  }

  _create(pickup) {
    const root = new THREE.Group();
    root.name = 'pickup:' + pickup.id;
    root.position.set(pickup.position.x, 0, pickup.position.z);
    // A stable varied heading also keeps local and online poses consistent.
    root.rotation.y = (pickup.position.x * 1.7 + pickup.position.z * 0.9) % (Math.PI * 2);
    const fallback = new THREE.Mesh(this.box, this.bodyMaterial);
    const outline = new THREE.Mesh(this.ring, this.outlineMaterial);
    outline.position.y = 0.015;
    outline.onBeforeRender = () => this._pulse();
    root.add(fallback, outline);
    this.scene.add(root);
    const view = { root, fallback, outline, model: null, itemId: undefined, request: null };
    this._fit(view, pickup);
    return view;
  }

  _pulse() {
    const now = this.clock();
    if (now === this._pulsedAt) return;
    this._pulsedAt = now;
    this.outlineMaterial.opacity = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(now * PULSE_PER_SECOND));
  }

  /** Redraws one pickup; one the views have not met yet (laid down while the game runs) gets its view now. */
  refresh(pickupId) {
    const pickup = this.field.pickups.find(candidate => candidate.id === pickupId);
    if (!pickup) return;
    const view = this.views.get(pickupId);
    if (view) this._fit(view, pickup);
    else this.views.set(pickup.id, this._create(pickup));
  }

  _fit(view, pickup) {
    const id = pickup.empty ? null : pickup.weapon.id;
    if (id === view.itemId) return;
    view.itemId = id;
    view.request = null;
    view.root.visible = id !== null;
    if (view.model) view.root.remove(view.model);
    view.model = null;
    if (id === null) return;

    const { look: { height, width, length }, pools } = this.field.catalog.entry(id);
    const outlineShell = this.outlines[pools[0]] ?? this.outlines.weapon;
    view.fallback.visible = true;
    view.fallback.scale.set(width, height, length);
    view.fallback.position.y = height / 2 + FLOOR_CLEARANCE;
    this._sizeRing(view.outline, width, length);
    const request = this.models.get(id).then(template => {
      if (!template || view.request !== request) return;
      const placement = pickupPlacement(template.bounds, length, FLOOR_CLEARANCE);
      const model = template.root.clone();
      model.scale.setScalar(placement.scale);
      model.position.set(placement.x, placement.y, placement.z);
      outlineShell.on(model);
      view.root.add(model);
      view.model = model;
      view.fallback.visible = false;
      this._sizeRing(view.outline, placement.width, placement.depth);
    }).catch(error => {
      if (view.request === request) console.warn('[pickups] ' + id + ': ' + error.message);
    });
    view.request = request;
  }

  _sizeRing(outline, width, depth) {
    // The ellipse encloses all four corners of the model's footprint.
    outline.scale.set(Math.max(MIN_RING_RADIUS, width * Math.SQRT1_2 + RING_PADDING), 1,
      Math.max(MIN_RING_RADIUS, depth * Math.SQRT1_2 + RING_PADDING));
  }

  dispose() {
    this._unsubscribe();
    for (const view of this.views.values()) {
      view.request = null;
      this.scene.remove(view.root);
    }
    this.views.clear();
    for (const outline of Object.values(this.outlines)) outline.dispose();
    this.models.dispose();
    this.box.dispose();
    this.ring.dispose();
    this.bodyMaterial.dispose();
    this.outlineMaterial.dispose();
  }
}
