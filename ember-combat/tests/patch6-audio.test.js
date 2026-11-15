import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CombatWorld } from '../src/combat/world.js';
import { COMBAT_SAMPLE_URLS } from '../src/audio/samples.js';
import { installPatch6, PATCH6_CUE_OFFSETS } from '../patch6.js';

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
    const world = new CombatWorld({ weapon: 'sword', encounter: 'group' });
    world.aiFrozen = true;
    const played = [], offsets = [];
    const sound = { playSample(name, offset) { played.push(name); offsets.push(offset); }, play() { assert.fail('combo cue must use the dedicated sample'); } };
    const patch = installPatch6({ world, sound }, { continuousCombos: false });
    world.setState(world.enemies[0], 'parried', 5, { parriedBy: world.player.id });
    patch.session.sequence = Array.from({ length: count }, (_, i) => i % 2 ? 'heavy' : 'light');
    patch.session.results = Array(count + 1).fill(null);
    patch.session.segmentSeconds = 1.5 / count;
    const cues = [];
    const step = (pressed = {}) => {
      world.step(dt, { ...empty, pressed });
      for (const event of world.drainEvents()) if (event.type === 'comboCue') {
        cues.push({ ...event, time: world.clock });sound.play(event);
      }
    };
    while (patch.session.elapsed + dt < 1.5 - 1e-8) step({light:true});
    assert.equal(cues.length, count);
    assert.ok(cues.every(cue => cue.demonstration));
    for (let i = 0; i < count; i++) {
      assert.equal(cues[i].button, patch.session.sequence[i]);
      assert.ok(Math.abs(cues[i].time - 1.5 * (i + .5) / count) <= dt + 1e-8);
    }
    assert.deepEqual(played, patch.session.sequence.map(button => `combo:${button}`));
    assert.deepEqual(offsets, patch.session.sequence.map(button => PATCH6_CUE_OFFSETS[button]));
    while (patch.session.elapsed < 1.5 + patch.session.segmentSeconds * 1.2) step();
    const before = cues.length;
    step({light:true});
    assert.equal(cues.length,before+1);
    assert.equal(cues.at(-1).button,'light');
    assert.equal(offsets.at(-1),0);
    assert.equal(cues.at(-1).demonstration,false);
    assert.equal(patch.session.results[1],false);
    step({heavy:true});
    assert.equal(cues.at(-1).button,'heavy');
    assert.equal(offsets.at(-1),0);
    assert.equal(patch.session.results[1],false);
    assert.equal(cues.filter(cue=>cue.demonstration).length,count);
    while (patch.session.elapsed < 3.05) step();
    const finalCueCount = cues.length;
    step({heavy:true});
    assert.equal(cues.length,finalCueCount);
    step({light:true});
    assert.equal(patch.session.phase,'executing');
    assert.equal(patch.session.results[count],true);
    assert.equal(cues.length,finalCueCount);
    patch.uninstall();
  }
});


test('both current cue recordings play from the beginning with no onset correction', () => {
  assert.deepEqual(PATCH6_CUE_OFFSETS,{light:0,heavy:0});
});
