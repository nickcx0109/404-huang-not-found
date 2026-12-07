import { PlayerBrain } from './PlayerBrain.js';
import { SkillProfile } from './SkillProfile.js';
import { Perception } from './Perception.js';
import { Navigator } from './Navigator.js';
import { TeamAwareness } from './TeamAwareness.js';
import { BlastSafety } from './BlastSafety.js';
import { FollowGoal } from './FollowGoal.js';
import { ObjectiveHandsReflex } from './ObjectiveHandsReflex.js';
import { LeashedRescueBehaviour } from './behaviours/LeashedRescueBehaviour.js';
import { LeashedReviveBehaviour } from './behaviours/LeashedReviveBehaviour.js';
import { HealBehaviour } from './behaviours/HealBehaviour.js';
import { EngageBehaviour } from './behaviours/EngageBehaviour.js';
import { ClearLineBehaviour } from './behaviours/ClearLineBehaviour.js';
import { InvestigateBehaviour } from './behaviours/InvestigateBehaviour.js';
import { HoldPositionBehaviour } from './behaviours/HoldPositionBehaviour.js';
import { FetchBehaviour } from './behaviours/FetchBehaviour.js';
import { LeashedLootBehaviour } from './behaviours/LeashedLootBehaviour.js';
import { FollowBehaviour } from './behaviours/FollowBehaviour.js';

/**
 * An AI teammate (G51): the same player brain with a different list of behaviours and reflexes, so nothing of
 * how it sees, aims or walks is written twice. Priority: rescue a pinned teammate, revive a downed one, heal,
 * fight, turn toward a noise, fetch the weapon it was sent for, hold the spot it was told to hold or sent to (both
 * only with a SquadOrder, G74b/G81: the single-player person's orders; the server's brains have none), pick up what
 * lies near the person it follows, follow that person. There is no
 * boarding behaviour, its goal is a FollowGoal that never finishes, and ObjectiveHandsReflex keeps E off the
 * level's own parts, so an AI helps but cannot finish the level for the people.
 *
 * It also knows the team (TeamAwareness, fed from SessionSeatView#mates) and whether an objective part would
 * answer E (`objectiveInReach`). `slot` (0 or 1) is the AI's place among the AIs: it picks the side it stands
 * on and offsets its thinking by one step so two AIs never look at the world in the same step.
 * No DOM, no three.js: the same class can drive a seat in a browser later.
 */
export class TeammateBrain extends PlayerBrain {
  constructor({ team = new TeamAwareness(), slot = 0, ...options } = {}) {
    super({
      ...options,
      behaviours: options.behaviours ?? TeammateBrain.teammateBehaviours(),
      reflexes: options.reflexes ?? TeammateBrain.teammateReflexes(),
    });
    this.team = team;
    this.slot = slot;
    /** Whether an objective part would answer E right now (read at each look around). */
    this.objectiveInReach = false;
    /** Never shoots a lit Exploder whose blast would reach a teammate or itself (G71). */
    this.blastSafety = new BlastSafety();
    this.targetFilter = contact => this.blastSafety.allows(contact, this.self, this.team)
      && !this.blastSafety.targetLineBlocked(this.self, contact);
    /** Never pulls the trigger along a line that runs into a barrel whose blast reaches a teammate or itself (G72). */
    this.aimGuard = target => !this.blastSafety.aimBlocked(this.self, this.aim.yaw, this.aim.pitch, target.distance);
    this._nextThinkAt = slot / 30;
  }

  static teammateBehaviours() {
    return [new LeashedRescueBehaviour(), new LeashedReviveBehaviour(), new HealBehaviour(), new EngageBehaviour(),
      new ClearLineBehaviour(), new InvestigateBehaviour(), new FetchBehaviour(), new HoldPositionBehaviour(),
      new LeashedLootBehaviour(), new FollowBehaviour()];
  }

  static teammateReflexes() {
    return [...PlayerBrain.standardReflexes(), new ObjectiveHandsReflex()];
  }

  perceive(view) {
    super.perceive(view);
    this.team.observe(view.mates(), this.self, this.time);
    this.objectiveInReach = view.objectiveOffered();
    this.blastSafety.refresh(view.hazards?.() ?? [], this.self, this.team);
  }

  /**
   * A brain for one AI seat on `level`.
   * @param {object} options
   * @param {string|SkillProfile} [options.skill]  profile or its name
   * @param {{lineFree: Function}} options.pathFinder  the level's, shared by the squad
   * @param {{take(): boolean}} [options.budget]  shared path-search budget
   * @param {number} [options.maxSightChecks]  wall checks per look around (Perception)
   */
  static create({
    level, collision, pathFinder, skill = 'normal', random = Math.random, slot = 0, budget = null,
    maxSightChecks = Infinity,
  }) {
    const team = new TeamAwareness();
    return new TeammateBrain({
      team, slot, random,
      skill: typeof skill === 'string' ? SkillProfile.get(skill) : skill,
      goal: new FollowGoal(level, team, { slot, lineFree: (ax, az, bx, bz) => pathFinder.lineFree(ax, az, bx, bz) }),
      perception: Perception.forLevel(level, collision, { maxSightChecks }),
      navigator: new Navigator(pathFinder, { random, budget }),
    });
  }
}
