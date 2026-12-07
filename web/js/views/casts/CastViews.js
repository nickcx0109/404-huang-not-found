import { ChargeCastDrawer, SlamCastDrawer, SpitCastDrawer, SummonCastDrawer } from './castDrawers.js';

/**
 * The warning drawn on the ground while an enemy winds up a big attack. Each enemy record may carry a
 * `cast`: `{kind, x, z, radius, progress, toX?, toZ?}` (metres; progress 0..1), read from the boss's
 * `telegraph` in single player and from the snapshot online. The drawer registered for the cast's `kind`
 * draws it; an unknown kind draws nothing. Every enemy gets at most one mark per kind, made the first time it
 * is needed, hidden while there is nothing to warn about and freed when the enemy leaves the records.
 *
 * Nothing here imports three.js: the drawers are handed the THREE namespace, so tests can pass a fake one.
 */
export class CastViews {
  /** @param {{add: Function, remove: Function}} scene */
  constructor(scene) {
    this.scene = scene;
    this.drawers = new Map();
    /** @type {Map<string, Map<string, {object: object, draw: Function, dispose: Function}>>} enemy id -> kind -> mark */
    this.marks = new Map();
  }

  /** @param {{create: () => object, dispose: () => void}} drawer  makes the marks of one cast kind */
  register(kind, drawer) {
    if (this.drawers.has(kind)) throw new Error('Cast view "' + kind + '" is already registered');
    this.drawers.set(kind, drawer);
    return this;
  }

  /**
   * The standard warnings: a filling ring for a slam, a strip along the path for a charge, a beating green
   * glow round the boss for a summon, an acid-green ring where a spit will land.
   */
  static standard(scene, THREE) {
    return new CastViews(scene)
      .register('slam', new SlamCastDrawer(THREE))
      .register('charge', new ChargeCastDrawer(THREE))
      .register('summon', new SummonCastDrawer(THREE))
      .register('spit', new SpitCastDrawer(THREE));
  }

  /** Once per frame, with the same records the enemy views get. */
  update(records) {
    const seen = new Set();
    for (const record of records) {
      seen.add(record.id);
      const cast = record.state === 'dead' ? null : record.cast;
      const kind = cast && this.drawers.has(cast.kind) ? cast.kind : null;
      const marks = this.marks.get(record.id);
      if (marks) for (const [markKind, mark] of marks) if (markKind !== kind) mark.object.visible = false;
      if (!kind) continue;
      const mark = this.markFor(record.id, kind);
      mark.object.visible = mark.draw(cast, record) !== false;
    }
    for (const id of this.marks.keys()) if (!seen.has(id)) this.forget(id);
  }

  markFor(id, kind) {
    let marks = this.marks.get(id);
    if (!marks) this.marks.set(id, marks = new Map());
    let mark = marks.get(kind);
    if (!mark) {
      mark = this.drawers.get(kind).create();
      marks.set(kind, mark);
      this.scene.add(mark.object);
    }
    return mark;
  }

  forget(id) {
    for (const mark of this.marks.get(id).values()) {
      this.scene.remove(mark.object);
      mark.dispose();
    }
    this.marks.delete(id);
  }

  dispose() {
    for (const id of [...this.marks.keys()]) this.forget(id);
    for (const drawer of this.drawers.values()) drawer.dispose();
    this.drawers.clear();
  }
}
