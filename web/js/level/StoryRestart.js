/**
 * 「重新開始」 starts the story over (G106). A run that ends on a later level does not begin again there with
 * full health: the page loads the first chapter's first level, and nothing comes along (what the player
 * carried and the run's stats stay behind with the old page; the barricades cleared so far are forgotten).
 * On the first chapter's first level, and on a level outside the story, the run restarts where it is.
 * Pure logic: the chapters, the navigation and the forgetting are injected.
 */
export class StoryRestart {
  /**
   * @param {object} parts
   * @param {{first(): object|null, chapterOf(level: string): object|null}} parts.progression
   * @param {string} parts.currentLevel  the level this page shows
   * @param {{enter(chapter: object): unknown}} parts.launcher  loads a chapter's first level (ChapterLauncher)
   * @param {() => void} [parts.forget]  drops what the browser session remembers of the run so far
   */
  constructor({ progression, currentLevel, launcher, forget = () => {} }) {
    this.progression = progression;
    this.currentLevel = currentLevel;
    this.launcher = launcher;
    this.forget = forget;
  }

  /** The level a restart begins on: the story's first, or this one for a level outside the story. */
  get level() {
    const first = this.progression.first();
    return first && this.progression.chapterOf(this.currentLevel) ? first.level : this.currentLevel;
  }

  /**
   * Leaves for the story's first level when this page shows another one.
   * @returns {boolean} true when the page is leaving; false when the run restarts here
   */
  leave() {
    if (this.level === this.currentLevel) return false;
    this.forget();
    this.launcher.enter(this.progression.first());
    return true;
  }
}
