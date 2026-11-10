import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Sound, COMBAT_SAMPLE_URLS, CRITICAL_SAMPLE_IMPACT_SECONDS } from '../src/audio/sound.js';
import { CombatWorld } from '../src/combat/world.js';
import { CRITICAL_CONTACT_SECONDS } from '../src/data/critical.js';

function soundFixture() {
  const sound = new Sound();
  const starts = [];
  sound.master = {};
  sound.ctx = {
    currentTime: 12,
    createBufferSource() {
      const source = {
        connect(destination) { assert.equal(destination, sound.master); },
        disconnect() {},
        start(time, offset) { starts.push({ buffer: source.buffer, time, offset }); }
      };
      return source;
    }
  };
  sound.samples.set('critical', { name: 'critical' });
  sound.samples.set('parry', { name: 'parry' });
  sound.tone = sound.noise = sound.metal = () => assert.fail('sample must replace synthesized audio');
  return { sound, starts };
}

test('riposte and backstab play the waveform attack on the same hit event used by visual effects', () => {
  for (const kind of ['riposte', 'backstab']) {
    const world = new CombatWorld({ encounter: 'soldier-solo' });
    world.aiFrozen = true;
    const { sound, starts } = soundFixture();
    world.startCritical(world.player, world.enemies[0], kind);
    world.drainEvents();
    for (let frame = 0; frame < 130; frame++) {
      world.step(1 / 120);
      for (const event of world.drainEvents()) {
        if (event.type === 'hit' && event.critical) {
          assert.ok(world.player.time > CRITICAL_CONTACT_SECONDS);
          assert.ok(world.player.time <= CRITICAL_CONTACT_SECONDS + 1 / 120);
          sound.play(event);
        }
      }
    }
    assert.deepEqual(starts, [{ buffer: { name: 'critical' }, time: 12, offset: CRITICAL_SAMPLE_IMPACT_SECONDS }]);
  }
});

test('parry success starts immediately from the beginning and mute suppresses playback', () => {
  const { sound, starts } = soundFixture();
  sound.play({ type: 'parry' });
  assert.deepEqual(starts, [{ buffer: { name: 'parry' }, time: 12, offset: 0 }]);
  sound.muted = true;
  sound.play({ type: 'parry' });
  sound.play({ type: 'hit', critical: true });
  assert.equal(starts.length, 1);
});

test('assigned WAV files exist and the critical offset selects the first strong waveform attack', async () => {
  for (const url of Object.values(COMBAT_SAMPLE_URLS)) {
    const wav = await readFile(new URL(url));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  }
  const wav = await readFile(new URL(COMBAT_SAMPLE_URLS.critical));
  let dataOffset;
  let sampleRate;
  let channels;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const name = wav.toString('ascii', offset, offset + 4);
    const length = wav.readUInt32LE(offset + 4);
    if (name === 'fmt ') {
      channels = wav.readUInt16LE(offset + 10);
      sampleRate = wav.readUInt32LE(offset + 12);
      assert.equal(wav.readUInt16LE(offset + 22), 16);
    }
    if (name === 'data') { dataOffset = offset + 8; break; }
    offset += 8 + length + length % 2;
  }
  function rms(start, end) {
    let energy = 0;
    let count = 0;
    for (let i = Math.round(start * sampleRate) * channels; i < Math.round(end * sampleRate) * channels; i++) {
      energy += (wav.readInt16LE(dataOffset + i * 2) / 32768) ** 2;
      count++;
    }
    return Math.sqrt(energy / count);
  }
  const impact = CRITICAL_SAMPLE_IMPACT_SECONDS;
  assert.ok(rms(impact, impact + 0.01) > rms(impact - 0.01, impact) * 1.5);
});
