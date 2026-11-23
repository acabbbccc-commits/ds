import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CombatWorld } from '../src/combat/world.js';
import { COMBAT_SAMPLE_URLS } from '../src/audio/samples.js';
import { Sound } from '../src/audio/sound.js';

const dt = 1 / 120;
const empty = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };

test('the two combo samples are exact copies of the requested reference recordings', async () => {
  for (const [button, filename] of [
    ['light','Enchantment, Runes & Magical Objects/1 (1).wav'],
    ['heavy','1 (1).wav Enchantment, Runes & Magical Objects_power.wav']
  ]) {
    const reference = await readFile(new URL(`../sound/reference/RPG_Fantacy_100_Assets/${filename}`, import.meta.url));
    const sample = await readFile(new URL(COMBAT_SAMPLE_URLS[`combo:${button}`]));
    assert.deepEqual(sample, reference);
  }
});

test('preview sounds demonstrate the middle of each sector once, for three, four and five inputs', () => {
  for (const count of [3,4,5]) {
    const world = new CombatWorld({ weapon: 'sword', encounter: 'group', combo: { continuousCombos: false } });
    world.aiFrozen = true;
    const played = [], offsets = [];
    const sound = new Sound();
    sound.playSample = (name, offset) => { played.push(name); offsets.push(offset); };
    const combo = world.comboState;
    world.setState(world.enemies[0], 'parried', 5, { parriedBy: world.player.id });
    combo.session.sequence = Array.from({ length: count }, (_, i) => i % 2 ? 'heavy' : 'light');
    combo.session.results = Array(count + 1).fill(null);
    combo.session.segmentSeconds = 1.5 / count;
    const cues = [];
    const step = (pressed = {}) => {
      world.step(dt, { ...empty, pressed });
      for (const event of world.drainEvents()) if (event.type === 'comboCue') {
        cues.push({ ...event, time: world.clock });sound.play(event);
      }
    };
    while (combo.session.elapsed + dt < 1.5 - 1e-8) step({light:true});
    assert.equal(cues.length, count);
    assert.ok(cues.every(cue => cue.demonstration));
    for (let i = 0; i < count; i++) {
      assert.equal(cues[i].button, combo.session.sequence[i]);
      assert.ok(Math.abs(cues[i].time - 1.5 * (i + .5) / count) <= dt + 1e-8);
    }
    assert.deepEqual(played, combo.session.sequence.map(button => `combo:${button}`));
    assert.deepEqual(offsets, Array(count).fill(0));
    while (combo.session.elapsed < 1.5 + combo.session.segmentSeconds * 1.2) step();
    const before = cues.length;
    step({light:true});
    assert.equal(cues.length,before+1);
    assert.equal(cues.at(-1).button,'light');
    assert.equal(offsets.at(-1),0);
    assert.equal(cues.at(-1).demonstration,false);
    assert.equal(combo.session.results[1],false);
    step({heavy:true});
    assert.equal(cues.at(-1).button,'heavy');
    assert.equal(offsets.at(-1),0);
    assert.equal(combo.session.results[1],false);
    assert.equal(cues.filter(cue=>cue.demonstration).length,count);
    while (combo.session.elapsed < 3.05) step();
    const finalCueCount = cues.length;
    step({heavy:true});
    assert.equal(cues.length,finalCueCount);
    step({light:true});
    assert.equal(combo.session.phase,'executing');
    assert.equal(combo.session.results[count],true);
    assert.equal(cues.length,finalCueCount);
  }
});
