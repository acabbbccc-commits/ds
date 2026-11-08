import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { WAVE_DIFFICULTIES } from '../src/data/waves.js';
test('all twenty courses have correct counts, archers, finales and retry settings', () => {
  for (const waveDifficulty of Object.keys(WAVE_DIFFICULTIES)) {
    const archer = { easy: 'hollowCrossbow', normal: 'balderCrossbow', hard: 'silverGreatbow', extreme: 'silverGreatbow' }[waveDifficulty];
    for (let waveStage = 1; waveStage <= 5; waveStage++) {
      for (let run = 0; run < 10; run++) {
        const world = new CombatWorld({ mode: 'wave', waveDifficulty, waveStage });
        world.aiFrozen = true;
        const counts = [waveStage, waveStage, waveStage + 1, waveStage + 1, waveStage + 2, waveStage + 2, waveStage === 5 ? 4 : waveStage >= 3 ? 2 : 1];
        for (const [index, count] of counts.entries()) {
          const enemies = world.live();
          assert.equal(world.wave, index + 1);
          assert.equal(enemies.length, count);
          if (waveDifficulty === 'easy' || waveDifficulty === 'normal') {
            assert.equal(enemies.some(enemy => enemy.type.startsWith('silver')), false);
          }
          if (index < 6 && waveStage >= 3) {
            const archers = enemies.filter(enemy => enemy.type === archer).length;
            assert.ok(archers >= 1 && archers <= 2);
          }
          if (index === 6) {
            assert.equal(enemies.filter(enemy => enemy.type === 'blackKnight').length, waveStage === 5 ? 3 : waveStage >= 3 ? 2 : 1);
            assert.equal(enemies.filter(enemy => enemy.type === archer).length, waveStage === 5 ? 1 : 0);
          }
          for (const [i, enemy] of enemies.entries()) {
            assert.ok(enemy.type);
            enemy.hp = 0;
            world.kill(enemy);
            if (i < enemies.length - 1) assert.equal(world.finished, false);
          }
          assert.equal(world.finished, index === 6);
          world.step(1 / 120);
        }
        assert.equal(world.kills, counts.reduce((sum, value) => sum + value, 0));
        world.reset();
        assert.equal(world.waveStage, waveStage);
        assert.equal(world.waveDifficulty, waveDifficulty);
        assert.equal(world.live().length, waveStage);
      }
    }
  }
});
