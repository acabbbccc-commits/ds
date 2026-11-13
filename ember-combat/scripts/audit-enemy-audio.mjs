import { writeFile } from 'node:fs/promises';
import { CombatWorld } from '../src/combat/world.js';
import { actor } from '../src/combat/actor.js';
import { ENEMIES } from '../src/data/combat.js';
import { KNIGHT_ATTACKS } from '../src/data/knights.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { HOLLOW_CROSSBOW_ATTACKS } from '../src/data/moves.js';
import { Sound, COMBAT_SAMPLE_URLS } from '../src/audio/sound.js';

const rows = [];
for (const type of Object.keys(ENEMIES)) {
  const definitions = type === 'blackKnight' ? BLACK_KNIGHT_ATTACKS : type === 'hollowCrossbow' ? HOLLOW_CROSSBOW_ATTACKS : KNIGHT_ATTACKS[type];
  const moves = definitions ? Object.keys(definitions) : ['light', 'heavy'];
  for (const move of moves) {
    const world = new CombatWorld({ encounter: 'soldier-solo' });
    world.aiFrozen = true;
    const enemy = actor(type, 0, 0);
    world.enemies = [enemy];
    world.player.z = 50;
    const started = definitions ? world.startKnightAttack(enemy, move) : world.startAttack(enemy, move);
    if (!started) throw new Error(`${type}/${move} did not start`);
    const data = enemy.data;
    const frames = data.windows || [data];
    const sound = new Sound();
    sound.ctx = {};
    let selected = [];
    sound.playSample = name => { selected.push(name); return !!COMBAT_SAMPLE_URLS[name]; };
    sound.noise = sound.tone = sound.metal = () => selected.push('SYNTH');
    world.drainEvents();
    const swings = [];
    for (let i = 0; i < Math.ceil((data.duration + 0.1) * 120); i++) {
      world.step(1 / 120);
      for (const event of world.drainEvents()) {
        if (event.type !== 'swing' || event.id !== enemy.id) continue;
        selected = [];
        sound.play(event);
        swings.push({ heavy: event.heavy, samples: [...selected] });
      }
    }
    const impacts = frames.filter(frame => !frame.parryStance && !frame.switchToMelee).map(frame => {
      world.player.hp = world.player.maxHp = 100000;
      world.player.guard = false;
      world.player.state = 'idle';
      world.player.poise = 100000;
      world.drainEvents();
      world.hit(enemy, world.player, { ...frame, hit: new Set() });
      selected = [];
      for (const event of world.drainEvents()) if (event.type === 'hit') sound.play(event);
      return { motion: frame.motion, samples: [...selected] };
    });
    rows.push({ type, move, weapon: enemy.weapon, motions: frames.map(f => f.motion), swings, impacts });
  }
}
await writeFile(new URL('../qa/enemy-audio-audit.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify({ enemies: Object.keys(ENEMIES).length, moves: rows.length, swings: rows.reduce((n, r) => n + r.swings.length, 0), suspect: rows.filter(r => r.motions.some(m => ['shieldBash', 'switch', 'parryStance'].includes(m)) || (r.type === 'blackKnight' && ['golf', 'running'].includes(r.move))) }, null, 2));
