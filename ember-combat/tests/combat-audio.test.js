import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { Sound, COMBAT_SAMPLE_URLS, CRITICAL_SAMPLE_IMPACT_SECONDS } from '../src/audio/sound.js';
import { CombatWorld } from '../src/combat/world.js';
import { CRITICAL_CONTACT_SECONDS } from '../src/data/critical.js';
import { WEAPONS } from '../src/data/weapons.js';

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

test('witch releases select ten individual samples and melee replaces the ordinary swing', () => {
  const { sound, starts } = soundFixture();
  const patterns = ['astral', 'lotus', 'frost', 'thunder', 'eclipse', 'spiral', 'prism', 'scythe', 'lance', 'hammer'];
  for (const [index, pattern] of patterns.entries()) {
    const name = `witch:${pattern}`;
    assert.ok(COMBAT_SAMPLE_URLS[name]);
    sound.samples.set(name, { name });
    sound.play(index < 7 ? { type: 'bossAttack', pattern } : { type: 'swing', bossPattern: pattern, weapon: 'sword' });
  }
  assert.deepEqual(starts.map(start => start.buffer.name), patterns.map(pattern => `witch:${pattern}`));
  sound.muted = true;
  sound.play({ type: 'bossAttack', pattern: 'astral' });
  assert.equal(starts.length, 10);
  sound.muted = false;
  sound.samples.delete('witch:scythe');
  sound.play({ type: 'swing', bossPattern: 'scythe' });
  assert.equal(starts.length, 10);
});

test('ripostes play the waveform attack on the same hit event used by visual effects', () => {
  for (const kind of ['riposte']) {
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

function allSamplesFixture() {
  const { sound, starts } = soundFixture();
  for (const name of Object.keys(COMBAT_SAMPLE_URLS)) sound.samples.set(name, { name });
  return { sound, starts };
}

test('shield contacts and magical impacts use blunt and elemental samples without weapon layers', () => {
  const { sound, starts } = allSamplesFixture();
  sound.play({ type: 'swing', motion: 'shieldBash', weapon: 'spear' });
  sound.play({ type: 'hit', motion: 'shieldBash', weapon: 'spear' });
  sound.play({ type: 'hit', motion: 'thrust', weapon: 'spear' });
  sound.play({ type: 'hit', damageType: 'magic', weapon: 'sword' });
  sound.play({ type: 'hit', damageType: 'magic', weapon: 'sword', critical: true });
  assert.deepEqual(starts.map(x => x.buffer.name), ['parrySwing', 'kickHit', 'spear:hit', 'element:other', 'critical']);
});

test('all enemy actions suppress non-attacks and route each individual combo window correctly', async () => {
  const { ENEMIES } = await import('../src/data/combat.js');
  const { KNIGHT_ATTACKS } = await import('../src/data/knights.js');
  const { BLACK_KNIGHT_ATTACKS } = await import('../src/data/black-knight.js');
  const { HOLLOW_CROSSBOW_ATTACKS } = await import('../src/data/moves.js');
  const { actor } = await import('../src/combat/actor.js');
  for (const type of Object.keys(ENEMIES)) {
    const definitions = type === 'blackKnight' ? BLACK_KNIGHT_ATTACKS : type === 'hollowCrossbow' ? HOLLOW_CROSSBOW_ATTACKS : KNIGHT_ATTACKS[type];
    for (const move of definitions ? Object.keys(definitions) : ['light', 'heavy']) {
      const label = `${type}/${move}`;
      const world = new CombatWorld({ encounter: 'soldier-solo' });
      world.aiFrozen = true;
      const enemy = actor(type, 0, 0);
      world.enemies = [enemy];
      world.player.z = 50;
      assert.ok(definitions ? world.startKnightAttack(enemy, move) : world.startAttack(enemy, move), label);
      const data = enemy.data;
      const frames = data.windows || [data];
      world.drainEvents();
      const swings = [];
      for (let i = 0; i < Math.ceil((data.duration + 0.1) * 120); i++) {
        world.step(1 / 120);
        swings.push(...world.drainEvents().filter(e => e.type === 'swing' && e.id === enemy.id));
      }
      if (data.switchToMelee || data.parryStance) {
        assert.equal(swings.length, 0, label);
        continue;
      }
      assert.equal(swings.length, frames.length, label);
      for (const [i, frame] of frames.entries()) {
        assert.equal(swings[i].motion, frame.motion, label);
        const audio = allSamplesFixture();
        audio.sound.play(swings[i]);
        assert.equal(audio.starts.length, 1, label);
        if (frame.motion === 'shieldBash') assert.equal(audio.starts[0].buffer.name, 'parrySwing', label);
        if (type === 'blackKnight' && ['golf', 'running', 'charged', 'pound'].includes(move)) {
          assert.equal(audio.starts[0].buffer.name, 'greatsword:swing_heavy', label);
        }
        world.player.hp = world.player.maxHp = 100000;
        world.player.guard = false;
        world.player.state = 'idle';
        world.drainEvents();
        world.hit(enemy, world.player, { ...frame, hit: new Set() });
        const hit = world.drainEvents().find(e => e.type === 'hit');
        assert.ok(hit, label);
        assert.equal(hit.motion, frame.motion, label);
        const impact = allSamplesFixture();
        impact.sound.play(hit);
        assert.equal(impact.starts.length, 1, label);
        if (frame.motion === 'shieldBash') assert.equal(impact.starts[0].buffer.name, 'kickHit', label);
      }
    }
  }
});

test('all melee weapons select their own swing and impact samples', () => {
  const mapping = {
    sword: 'straight_sword', axe: 'axe', curved: 'curved_sword', mace: 'hammer',
    dagger: 'dagger', spear: 'spear', greatsword: 'colossal_sword',
    blackKnightSword: 'greatsword', balderSideSword: 'straight_sword', rapier: 'thrusting_sword',
    heavyKnightMace: 'hammer', heavyKnightGreatsword: 'greatsword',
    silverKnightSword: 'straight_sword', silverKnightSpear: 'spear'
  };
  for (const [weapon, group] of Object.entries(mapping)) {
    const { sound, starts } = allSamplesFixture();
    sound.play({ type: 'swing', weapon, heavy: false });
    sound.play({ type: 'swing', weapon, heavy: true });
    sound.play({ type: 'hit', weapon });
    const expected = [`${group}:swing_light`, `${group}:swing_heavy`, `${group}:hit`];
    assert.deepEqual(starts.map(x => x.buffer.name), expected);
  }
});

test('all landing events stay silent with loaded samples or synthesized fallbacks', () => {
  for (const loaded of [false, true]) {
    const { sound, starts } = soundFixture();
    if (loaded) {
      for (const name of ['land', 'land:land_normal', 'land:land_heavy']) sound.samples.set(name, { name });
    }
    for (const weapon of [undefined, ...Object.keys(WEAPONS)]) {
      for (const weight of [undefined, 'light', 'medium', 'heavy']) {
        for (const type of ['land', 'groundContact']) sound.play({ type, weapon, weight });
      }
    }
    assert.equal(starts.length, 0);
  }
  assert.ok(Object.keys(COMBAT_SAMPLE_URLS).every(name => name !== 'land' && !name.startsWith('land:')));
});

test('landing media are absent and active source never emits the old landing event', async () => {
  const files = await readdir(new URL('../sound/', import.meta.url), { recursive: true });
  assert.deepEqual(files.filter(path => /land/i.test(path) && /\.(wav|ogg|mp3|flac|m4a|aac|mkv|mp4|webm)$/i.test(path)), []);
  const roots = ['src/', 'scene/'];
  const sources = ['boss.js', 'test1-patch.js'];
  for (const root of roots) {
    const paths = await readdir(new URL(`../${root}`, import.meta.url), { recursive: true });
    sources.push(...paths.map(path => path.replaceAll('\\', '/')).filter(path => path.endsWith('.js') && !/(^|\/)(qa|tests|assets|dist|node_modules)\//.test(path)).map(path => root + path));
  }
  for (const path of sources) {
    const source = await readFile(new URL(`../${path}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /emit\(\s*['"]land['"]|playSample\(\s*['"](?:land|land:land_normal|land:land_heavy)['"]/, path);
  }
});

test('light, medium and heavy dodges play only the roll sound while keeping landing effects', () => {
  for (const load of [25, 50, 100]) {
    for (const direction of [{ x: 0, z: 1 }, { x: 0, z: 0 }]) {
      const world = new CombatWorld({ encounter: 'soldier-solo' });
      world.aiFrozen = true;
      world.player.load = load;
      for (const enemy of world.enemies) enemy.z += 50;
      const { sound, starts } = allSamplesFixture();
      world.drainEvents();
      assert.equal(world.startRoll(world.player, direction), true);
      let landings = 0;
      for (let frame = 0; frame < 180; frame++) {
        for (const event of world.drainEvents()) {
          if (event.id !== world.player.id) continue;
          if (event.type === 'groundContact') landings++;
          sound.play(event);
        }
        world.step(1 / 120);
        sound.ctx.currentTime += 1 / 120;
      }
      assert.equal(landings, 1);
      assert.deepEqual(starts.map(x => x.buffer.name), ['roll']);
    }
  }
});

test('projectile audio overrides the archers melee weapon on release and hit', () => {
  for (const [projectile, group] of [['bolt', 'crossbow'], ['greatArrow', 'greatbow']]) {
    const { sound, starts } = allSamplesFixture();
    for (const heavy of [false, true]) sound.play({ type: 'swing', weapon: 'sword', projectile, heavy });
    sound.play({ type: 'hit', weapon: 'sword', projectile });
    assert.deepEqual(starts.map(x => x.buffer.name), [`${group}:swing_light`, `${group}:swing_heavy`, `${group}:hit`]);
  }
});

test('shared events, elements and heartbeat play WAV samples', () => {
  const { sound, starts } = allSamplesFixture();
  const shared = ['block', 'guardbreak', 'parrySwing', 'roll', 'drink', 'heal', 'lock', 'defeat', 'victory', 'kickHit', 'bleed'];
  for (const type of shared) sound.play({ type });
  sound.play({ type: 'element', element: 'fire', sourceType: 'player' });
  sound.play({ type: 'element', element: 'lightning' });
  sound.update({ hp: 1, maxHp: 100, speed: 2, state: 'idle' }, 1);
  assert.deepEqual(starts.map(x => x.buffer.name), [...shared, 'element:other', 'heartbeat']);
  sound.muted = true;
  sound.update({ hp: 1, maxHp: 100, speed: 4, state: 'idle' }, 10);
  assert.equal(starts.length, shared.length + 2);
});

test('critical and parry keep the original WAV assignments', () => {
  assert.ok(COMBAT_SAMPLE_URLS.critical.endsWith('/sound/in_game/critical_v4_snappy.wav'));
  assert.ok(COMBAT_SAMPLE_URLS.parry.endsWith('/sound/in_game/parry_1st_v5_snappy.wav'));
  assert.equal(Object.keys(COMBAT_SAMPLE_URLS).filter(x => x.startsWith('critical:') || x.startsWith('parry:')).length, 0);
});

test('ordinary stagger hits do not add a ringing metal layer', () => {
  const { sound, starts } = soundFixture();
  sound.samples.set('axe:hit', { name: 'axe:hit' });
  sound.play({ type: 'hit', weapon: 'axe', stagger: true });
  assert.deepEqual(starts.map(x => x.buffer.name), ['axe:hit']);
});

test('hit event carries the attackers weapon rather than the victims', () => {
  const world = new CombatWorld({ encounter: 'soldier-solo', weapon: 'axe' });
  const target = world.enemies[0];
  target.guard = false;
  world.hit(world.player, target, { ar: 1, poise: 1, hit: new Set() });
  const hit = world.drainEvents().find(event => event.type === 'hit');
  assert.ok(hit);
  assert.equal(hit.weapon, 'axe');
});

test('death, cloth and footsteps remain silent with no WAV assignments', () => {
  const { sound, starts } = allSamplesFixture();
  sound.play({ type: 'death' });
  sound.play({ type: 'cloth' });
  sound.update({ hp: 100, maxHp: 100, speed: 4, state: 'idle' }, 10);
  assert.equal(starts.length, 0);
  for (const name of ['death', 'cloth', 'footstep']) assert.equal(COMBAT_SAMPLE_URLS[name], undefined);
});


test('every enemy uses the same weapon swing and hit samples as the player without extra impact layers', async () => {
  const { ENEMIES } = await import('../src/data/combat.js');
  const { actor } = await import('../src/combat/actor.js');
  for (const type of Object.keys(ENEMIES)) {
    const world = new CombatWorld({ encounter: 'soldier-solo' });
    world.aiFrozen = true;
    const enemy = actor(type, 0, 0);
    world.enemies = [enemy];
    world.player.z = 50;
    world.player.hp = world.player.maxHp = 100000;
    world.player.guard = false;
    assert.equal(world.startAttack(enemy, 'light'), true, type);
    world.drainEvents();
    const events = [];
    for (let frame = 0; frame < 900; frame++) {
      world.step(1 / 120);
      events.push(...world.drainEvents());
    }
    const swings = events.filter(event => event.type === 'swing' && event.id === enemy.id);
    assert.ok(swings.length, type);
    for (const event of swings) {
      const enemyAudio = allSamplesFixture();
      const playerAudio = allSamplesFixture();
      enemyAudio.sound.play(event);
      playerAudio.sound.play({ type: 'swing', weapon: enemy.weapon, heavy: event.heavy, projectile: event.projectile });
      assert.deepEqual(enemyAudio.starts, playerAudio.starts, type);
    }
    world.drainEvents();
    world.hit(enemy, world.player, { ar: 1, poise: 0, hit: new Set() });
    const impact = allSamplesFixture();
    for (const event of world.drainEvents()) impact.sound.play(event);
    const expected = allSamplesFixture();
    expected.sound.play({ type: 'hit', weapon: enemy.weapon });
    assert.deepEqual(impact.starts, expected.starts, type);
  }
});


test('torch light and heavy attacks and actual impacts play exactly the ordinary mace samples', () => {
  for (const kind of ['light', 'heavy']) {
    const world = new CombatWorld({ encounter: 'torch' });
    world.aiFrozen = true;
    const enemy = world.enemies[0];
    world.player.z = 50;
    world.player.guard = false;
    assert.equal(world.startAttack(enemy, kind), true);
    const move = { ...enemy.data, ar: 1, hit: new Set() };
    world.drainEvents();
    const events = [];
    for (let frame = 0; frame < 360; frame++) {
      world.step(1 / 120);
      events.push(...world.drainEvents());
    }
    world.hit(enemy, world.player, move);
    events.push(...world.drainEvents());
    assert.ok(events.some(e => e.type === 'swing' && e.actorType === 'torch'));
    assert.ok(events.some(e => e.type === 'hit' && e.actorType === 'torch'));
    assert.ok(events.filter(e => e.type === 'element').every(e => e.visualOnly && e.element === 'fire'));
    const actual = allSamplesFixture();
    for (const event of events) actual.sound.play(event);
    const reference = allSamplesFixture();
    reference.sound.play({ type: 'swing', weapon: 'mace', heavy: kind === 'heavy' });
    reference.sound.play({ type: 'hit', weapon: 'mace' });
    assert.deepEqual(actual.starts, reference.starts);
  }
});


test('all fire impact events stay silent including player enchantments', () => {
  const { sound, starts } = allSamplesFixture();
  for (const sourceType of [undefined, 'torch', 'player']) {
    sound.play({ type: 'element', element: 'fire', sourceType, actorType: 'player' });
  }
  assert.equal(starts.length, 0);
  assert.equal(COMBAT_SAMPLE_URLS['element:fire'], undefined);
  sound.play({ type: 'hit', weapon: 'mace', actorType: 'torch' });
  assert.deepEqual(starts.map(x => x.buffer.name), ['hammer:hit']);
});
