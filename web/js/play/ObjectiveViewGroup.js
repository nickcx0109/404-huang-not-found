/** Several objective views that act as one (see ObjectiveViews): every call goes to each of them. */
export class ObjectiveViewGroup {
  /** @param {Array<object|null>} views */
  constructor(views) {
    this.views = views.filter(Boolean);
  }

  update(dt) {
    for (const view of this.views) view.update?.(dt);
  }

  applySnapshot(snapshot) {
    for (const view of this.views) view.applySnapshot?.(snapshot);
  }

  dispose() {
    for (const view of this.views) view.dispose?.();
  }
}
