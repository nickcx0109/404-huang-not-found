import { PropCopy } from '../outline/PropCopy.js';

/**
 * The blue find-it outline of the prop that belongs to the next step. The level file says which prop
 * goes with which marker (`objective.focusProps: { markerId: { prop, scale? } }`), `source.focus` says
 * which marker is next (the objective in single player, a FocusMirror online), and this view shows that
 * prop's outline and hides the others. It never checks the objective type or the level name, so a new
 * guided step needs only a `focusMarker()` and a `focusProps` entry. An entry may also carry `scale`
 * (outline size), `strength` (0..1 opacity factor, default 1) and `beacon: true`: an upright see-through
 * marker above the prop (from `makeBeacon(prop)`, drawn with its own outline from `makeBeaconOutline`), for
 * a prop that is flat or small and cannot be seen from afar. It shows and hides with the prop's outline.
 *
 * Each outline is built from a fresh copy of the prop made with the PropFactory, not from the level's own
 * mesh: SceneBuilder's StaticBatcher merges those into a few big meshes and removes them from their
 * groups, so there is almost nothing left to clone (same approach as ObjectiveBeacon). No `three` import:
 * the factory, the scene and `makeOutline` are handed in, which also keeps the view unit-testable.
 */
export class FocusOutlineViews {
  /**
   * @param {{add(object: object): void, remove(object: object): void}} scene
   * @param {object} level  LevelData: `objective.focusProps`, `props`, `collider(id)`, `collisionBox(id)`
   * @param {{focus: string|null, apply?(value: *): boolean}} source  where the focus comes from
   * @param {{props: {create(prop: object, collider?: object, box?: object): object}, makeOutline: (options: {scale?: number, strength?: number}) => object, makeBeacon?: (prop: object) => object, makeBeaconOutline?: (options: object) => object}} parts
   *   `makeOutline` makes an OutlineShell; `scale` and `strength` are passed through only when the level gives them;
   *   `makeBeacon` makes the source of a `beacon` marker (none: no beacons); `makeBeaconOutline` draws it
   *   (default: `makeOutline`)
   */
  constructor(scene, level, source, { props, makeOutline, makeBeacon = null, makeBeaconOutline = makeOutline }) {
    this.scene = scene;
    this.source = source;
    /** Prop name -> { outline, shell }, one per distinct prop. */
    this._byProp = new Map();
    /** Marker id -> prop name. */
    this._propOf = new Map();
    const table = level.objective?.focusProps ?? {};
    for (const [markerId, entry] of Object.entries(table)) {
      const name = entry?.prop;
      if (!this._byProp.has(name)) {
        const prop = level.props?.find(candidate => candidate.name === name);
        if (!prop) continue;
        const options = {};
        if (entry.scale !== undefined) options.scale = entry.scale;
        if (entry.strength !== undefined) options.strength = entry.strength;
        const outline = makeOutline(options);
        const copy = props.create(prop, prop.collider ? level.collider(prop.collider) : undefined,
          prop.collider ? level.collisionBox(prop.collider) : undefined);
        const shell = outline.around(copy);
        shell.name = 'focus-outline';
        shell.visible = false;
        scene.add(shell);
        const parts = [{ outline, shell, copy }];
        if (entry.beacon && makeBeacon) {
          const beaconOutline = makeBeaconOutline({});
          const beacon = makeBeacon(prop);
          const beaconShell = beaconOutline.around(beacon);
          beaconShell.name = 'focus-beacon';
          beaconShell.visible = false;
          scene.add(beaconShell);
          parts.push({ outline: beaconOutline, shell: beaconShell, copy: beacon });
        }
        this._byProp.set(name, { outline, shell, parts });
      }
      this._propOf.set(markerId, name);
    }
    this._shown = undefined;
    this.update(0);
  }

  /** Shows the outline of the focused marker's prop, and no other. */
  update(dt) {
    const name = this._propOf.get(this.source.focus) ?? null;
    if (name === this._shown) return;
    this._shown = name;
    for (const [propName, { parts }] of this._byProp) for (const { shell } of parts) shell.visible = propName === name;
  }

  /** A snapshot's `focus` reaches a FocusMirror source; a single-player source has no `apply`. */
  applySnapshot(snapshot) {
    this.source.apply?.(snapshot?.focus);
  }

  dispose() {
    for (const { parts } of this._byProp.values()) {
      for (const { outline, shell, copy } of parts) {
        this.scene.remove(shell);
        outline.dispose();
        PropCopy.release(copy);
      }
    }
    this._byProp.clear();
    this._propOf.clear();
  }
}
