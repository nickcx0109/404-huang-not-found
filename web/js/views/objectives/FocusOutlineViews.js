/**
 * The blue find-it outline of the prop that belongs to the next step. The level file says which prop
 * goes with which marker (`objective.focusProps: { markerId: { prop, scale? } }`), `source.focus` says
 * which marker is next (the objective in single player, a FocusMirror online), and this view shows that
 * prop's outline and hides the others. It never checks the objective type or the level name, so a new
 * guided step needs only a `focusMarker()` and a `focusProps` entry.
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
   * @param {{props: {create(prop: object, collider?: object, box?: object): object}, makeOutline: (options: {scale?: number}) => object}} parts
   *   `makeOutline` makes an OutlineShell; `scale` is passed through only when the level gives one
   */
  constructor(scene, level, source, { props, makeOutline }) {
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
        const outline = makeOutline(entry.scale === undefined ? {} : { scale: entry.scale });
        const copy = props.create(prop, prop.collider ? level.collider(prop.collider) : undefined,
          prop.collider ? level.collisionBox(prop.collider) : undefined);
        const shell = outline.around(copy);
        shell.name = 'focus-outline';
        shell.visible = false;
        scene.add(shell);
        this._byProp.set(name, { outline, shell });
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
    for (const [propName, { shell }] of this._byProp) shell.visible = propName === name;
  }

  /** A snapshot's `focus` reaches a FocusMirror source; a single-player source has no `apply`. */
  applySnapshot(snapshot) {
    this.source.apply?.(snapshot?.focus);
  }

  dispose() {
    for (const { outline, shell } of this._byProp.values()) {
      this.scene.remove(shell);
      outline.dispose();
    }
    this._byProp.clear();
    this._propOf.clear();
  }
}
