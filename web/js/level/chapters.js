/**
 * The chapters of the story, in order (docs/story/README.md). One record each:
 *   id       short name, also used for the picture `web/assets/ui/chapter-<id>.jpg`
 *   number   1, 2, 3: shown as 「第 1 章」
 *   level    the level a new game of this chapter starts on
 *   levels   every level that belongs to the chapter (the floors of headquarters are one chapter)
 *   opening  name of the cutscene script played before the chapter (`web/assets/cutscenes/<name>.json`,
 *            shown by `web/cutscene.html`), or null for none. A named opening is still checked on
 *            the server before it is used (ChapterOpenings), so a wrong name only means "no cutscene".
 * The title and the goal are in the string tables as `chapter.<id>.title` and `chapter.<id>.goal`.
 */
export const CHAPTERS = Object.freeze([
  Object.freeze({ id: 'ch1', number: 1, level: 'ch1', levels: Object.freeze(['ch1']), opening: 'opening' }),
  Object.freeze({ id: 'ch2', number: 2, level: 'ch2', levels: Object.freeze(['ch2']), opening: 'chapter2' }),
  Object.freeze({ id: 'ch3', number: 3, level: 'ch3', levels: Object.freeze(['ch3', 'ch3_2f', 'ch3_roof']), opening: 'chapter3' }),
]);
