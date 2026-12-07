/**
 * A player's short memory of the zombies they have seen or heard (G50). A zombie is only *noticed* once the
 * player's reaction time has passed since it first showed up; until then the bot carries on as if it were not
 * there. Something out of view and out of earshot is remembered where it was last seen for `memorySeconds`.
 */
export class Awareness {
  /**
   * @param {import('./SkillProfile.js').SkillProfile} skill
   * @param {() => number} random
   * @param {{memorySeconds?: number}} [options]
   */
  constructor(skill, random, { memorySeconds = 2 } = {}) {
    this.skill = skill;
    this.random = random;
    this.memorySeconds = memorySeconds;
    /** id → { id, x, y, z, height, headHeight, distance, seen, heard, firstAt, lastAt, noticeAt } */
    this.contacts = new Map();
  }

  /** Takes this moment's sightings (Perception#scanEnemies) at game time `time`. */
  observe(sightings, time, viewer) {
    const alert = this.noticed(time).length > 0;
    const current = new Set();
    for (const sighting of sightings) {
      current.add(sighting.id);
      let contact = this.contacts.get(sighting.id);
      if (!contact) {
        contact = { firstAt: time, noticeAt: time + this.skill.reactionDelay(this.random, alert) };
        this.contacts.set(sighting.id, contact);
      }
      Object.assign(contact, sighting, { lastAt: time, visible: sighting.seen });
    }
    for (const [id, contact] of this.contacts) {
      if (current.has(id)) continue;
      contact.visible = false;
      contact.seen = false;
      contact.heard = false;
      if (viewer) contact.distance = Math.hypot(contact.x - viewer.x, contact.z - viewer.z);
      if (time - contact.lastAt > this.memorySeconds) this.contacts.delete(id);
    }
  }

  /** Contacts the player has reacted to, nearest first. */
  noticed(time) {
    const list = [];
    for (const contact of this.contacts.values()) if (time + 1e-9 >= contact.noticeAt) list.push(contact);
    return list.sort((a, b) => a.distance - b.distance);
  }

  /**
   * The nearest noticed contact that is in view right now (the one that can be shot), or null.
   * `accept(contact)`, when given, skips the contacts it refuses, so the next nearest one is chosen.
   */
  target(time, maxDistance = Infinity, accept = null) {
    return this.noticed(time).find(c => c.seen && c.distance <= maxDistance && (!accept || accept(c))) ?? null;
  }

  /** The nearest noticed contact the player only hears (somewhere behind), or null. */
  heardOnly(time) {
    return this.noticed(time).find(contact => contact.heard && !contact.seen) ?? null;
  }

  /** Nearest noticed contact distance, or Infinity. */
  nearestDistance(time) {
    return this.noticed(time)[0]?.distance ?? Infinity;
  }

  /** Forgets a zombie that died (the kill was seen). */
  forget(id) {
    this.contacts.delete(id);
  }

  clear() {
    this.contacts.clear();
  }
}
