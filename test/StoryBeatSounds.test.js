import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { SoundBoard } from '../web/js/audio/SoundBoard.js';
import { StoryBeatSounds } from '../web/js/audio/StoryBeatSounds.js';
import { STORY_BEAT_CUES } from '../web/js/audio/storyBeatCues.js';
import { SynthSounds } from '../web/js/audio/SynthSounds.js';
import { BeatWatch } from '../web/js/ui/hud/logic/BeatWatch.js';

class RecordingOutput {
  constructor() { this.played = []; }
  play(cue, mix) { this.played.push({ cue, ...mix }); }
  setLoop() {}
  get cues() { return this.played.map(entry => entry.cue); }
}

function setup() {
  const events = new EventBus();
  const output = new RecordingOutput();
  const board = new SoundBoard(output, () => ({ x: 0, z: 0, yaw: 0 }));
  const sounds = new StoryBeatSounds(events);
  for (const [beat, cue] of STORY_BEAT_CUES) sounds.register(beat, cue);
  board.install(sounds);
  const beat = id => events.emit(EVENTS.STORY_BEAT, { beat: id });
  return { events, output, board, beat };
}

test('StoryBeatSounds refuses a negative gap', () => {
  assert.throws(() => new StoryBeatSounds(new EventBus(), { gap: -1 }), RangeError);
});

test('a registered beat plays its cue once, an unregistered one plays nothing', () => {
  const { output, beat } = setup();
  beat('nothing');
  assert.deepEqual(output.cues, []);
  beat('keycard');
  assert.deepEqual(output.cues, ['keycard_take']);
});

test('beats in the same moment are spaced by the gap', () => {
  const { output, board, beat } = setup();
  beat('keycard');
  beat('lift');
  beat('bossPhase');
  assert.deepEqual(output.cues, ['keycard_take']);
  board.update(0.6);
  assert.deepEqual(output.cues, ['keycard_take', 'lift_unlock']);
  board.update(0.6);
  assert.deepEqual(output.cues, ['keycard_take', 'lift_unlock', 'boss_phase']);
});

test('a beat after the gap has passed plays at once', () => {
  const { output, board, beat } = setup();
  beat('keycard');
  board.update(2);
  beat('lift');
  assert.deepEqual(output.cues, ['keycard_take', 'lift_unlock']);
});

test('disposing the board stops the listening', () => {
  const { output, board, beat } = setup();
  board.dispose();
  beat('keycard');
  assert.deepEqual(output.cues, []);
});

test('the cue table matches the synthesized sounds and the beat registry', () => {
  const library = SynthSounds.registerInto(new Map());
  const beatIds = BeatWatch.standard().beats.map(known => known.id);
  for (const [beat, cue] of STORY_BEAT_CUES) {
    assert.ok(library.has(cue), `${cue} has a synth recipe`);
    assert.ok(beatIds.includes(beat), `${beat} is a known story beat`);
  }
});
