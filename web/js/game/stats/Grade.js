/**
 * The per-player grade on the result screens (G124): a 0-100 score from what a player did (a row of
 * MatchStats / PlayerStats.toJSON) and a letter S/A/B/C/D. Pure functions and one constant table: no DOM,
 * no events, no imports. Every tuning number lives in `GRADE`.
 */
export const GRADE = Object.freeze({
  kills: 30, accuracy: 20, accuracyFloor: 0.15, accuracyCeil: 0.60,
  minShots: 10, accuracyNeutral: 12, survival: 25, perDown: 8, teamwork: 15, damagePerPoint: 20, outcome: 10,
  letters: [['S', 90], ['A', 75], ['B', 60], ['C', 45]], lowest: 'D',
});

/** The letters a grade can be, for readers that must not trust a value off the wire. */
export const GRADE_LETTERS = new Set(['S', 'A', 'B', 'C', 'D']);

const num = value => (Number.isFinite(value) ? value : 0);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** The first letter whose threshold is at or below `score`, else 'D'. */
export function letterFor(score) {
  for (const [letter, threshold] of GRADE.letters) if (score >= threshold) return letter;
  return GRADE.lowest;
}

/**
 * Grades one player against the team.
 * @param {object} row  { id, kills, downs, revives, shots, hits, friendlyDamage, rescued }; missing numbers read as 0
 * @param {object[]} team  every row of the team (the player's own included), AI teammates too
 * @param {{won: boolean}} outcome
 * @returns {{score: number, grade: string, parts: {kills: number, accuracy: number, survival: number, teamwork: number, outcome: number}}}
 */
export function gradeFor(row, team, { won }) {
  const teamSize = Math.max(1, team.length);
  const kills = num(row.kills);
  const fairShare = Math.max(1, team.reduce((sum, member) => sum + num(member.kills), 0) / teamSize);
  const shots = num(row.shots);
  const accuracy = shots < GRADE.minShots
    ? GRADE.accuracyNeutral
    : GRADE.accuracy * clamp((num(row.hits) / shots - GRADE.accuracyFloor) / (GRADE.accuracyCeil - GRADE.accuracyFloor), 0, 1);
  const rescuedMates = team.filter(member => member.id !== row.id).reduce((sum, member) => sum + num(member.rescued), 0);
  const base = teamSize === 1 || rescuedMates === 0
    ? GRADE.teamwork
    : GRADE.teamwork * Math.min(1, num(row.revives) / Math.ceil(rescuedMates / (teamSize - 1)));
  const penalty = Math.min(GRADE.teamwork, Math.floor(num(row.friendlyDamage) / GRADE.damagePerPoint));
  const parts = {
    kills: GRADE.kills * Math.min(1, kills / fairShare),
    accuracy,
    survival: Math.max(0, GRADE.survival - GRADE.perDown * num(row.downs)),
    teamwork: Math.max(0, base - penalty),
    outcome: won ? GRADE.outcome : 0,
  };
  const total = parts.kills + parts.accuracy + parts.survival + parts.teamwork + parts.outcome;
  const score = clamp(Math.round(total), 0, 100);
  return { score, grade: letterFor(score), parts };
}

/** Every row with `score` and `grade` added, in the same order. */
export function gradeTeam(rows, { won }) {
  return rows.map(row => {
    const { score, grade } = gradeFor(row, rows, { won });
    return { ...row, score, grade };
  });
}
