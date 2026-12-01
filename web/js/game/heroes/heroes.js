/**
 * The three heroes a team is made of (docs/story/cutscenes/characters.md). One record each:
 *   id      'A', 'B', 'C': the same ids as HERO_APPEARANCES (how they look in the game)
 *   weapon  the weapon the story gives them; shown as an introduction only, it changes nothing in play
 * Names and one-line descriptions are in the string tables as `hero.<id>.name` and `hero.<id>.look`.
 * Shared by the browser and the server, so it imports nothing.
 */
export const HEROES = Object.freeze([
  Object.freeze({ id: 'A', weapon: 'bat' }),
  Object.freeze({ id: 'B', weapon: 'rifle' }),
  Object.freeze({ id: 'C', weapon: 'pistol' }),
]);

export const HERO_IDS = Object.freeze(HEROES.map(hero => hero.id));
