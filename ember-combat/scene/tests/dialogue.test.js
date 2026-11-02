import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
  readdirSync
} from 'node:fs';
import {
  DialoguePlayer,
  validateScene,
  validateBattleScenes
} from '../dialogue.js';
const data = new URL('../data/', import.meta.url);
const scenes = readdirSync(data).filter(name => name.endsWith('.json')).map(name => JSON.parse(readFileSync(new URL(name, data), 'utf8')));
const battle = JSON.parse(readFileSync(new URL('../after-battle.json', import.meta.url), 'utf8'));
test('all authored scenes validate and have resolvable battle IDs', () => {
  const player = new DialoguePlayer(scenes);
  assert.equal(player.list.length, 6);
  for (const scene of scenes) {
    assert.equal(validateScene(scene), scene);
    if (scene.id.startsWith('soldier-')) {
      assert.deepEqual(scene.dialogue.map(line => line.speaker), ['player', 'soldier', 'player', 'soldier']);
    }
  }
  assert.deepEqual(validateBattleScenes(player, battle), battle);
});
test('each confirm advances one line, the final line waits for confirm, replay restarts', () => {
  const player = new DialoguePlayer(scenes);
  const scene = scenes[0];
  player.start(scene.id);
  assert.equal(player.index, 0);
  assert.equal(player.line.text, scene.dialogue[0].text);
  for (let i = 1; i < scene.dialogue.length; i++) {
    assert.equal(player.advance(), false);
    assert.equal(player.index, i);
    assert.equal(player.active, true);
  }
  assert.equal(player.advance(), true);
  assert.equal(player.active, false);
  assert.equal(player.line, null);
  assert.equal(player.advance(), false);
  player.start(scene.id);
  assert.equal(player.index, 0);
  player.scene.dialogue[0].text = '再生中の変更';
  player.stop();
  player.start(scene.id);
  assert.equal(player.line.text, scene.dialogue[0].text, 'a replay must not mutate saved JSON data');
});
test('IDs select independent scenes and invalid/reentrant playback preserves current state', () => {
  const player = new DialoguePlayer(scenes);
  player.start(scenes[0].id);
  player.advance();
  assert.throws(() => player.start('missing'), /未登録/);
  assert.throws(() => player.start(scenes[1].id), /再生中/);
  assert.equal(player.scene.id, scenes[0].id);
  assert.equal(player.index, 1);
  player.stop();
  player.start(scenes[1].id);
  assert.equal(player.line.text, scenes[1].dialogue[0].text);
  assert.equal(player.index, 0);
  assert.throws(() => new DialoguePlayer([
    scenes[0],
    scenes[0]
  ]), /重複/);
});
test('edited data reports missing speakers, bad models, empty lines, and bad camera settings', () => {
  const changes = [
    scene => {
      scene.dialogue[0].speaker = 'unknown';
    },
    scene => {
      scene.dialogue[0].text = ' ';
    },
    scene => {
      scene.characters.soldier.model = 'unknown';
    },
    scene => {
      scene.characters.player.lookAt = 'unknown';
    },
    scene => {
      scene.camera.position = [0, 1];
    },
    scene => {
      scene.camera.target = [...scene.camera.position];
    },
    scene => {
      scene.camera.fov = 0;
    }
  ];
  for (const change of changes) {
    const scene = structuredClone(scenes[0]);
    change(scene);
    assert.throws(() => validateScene(scene), /カットシーン/);
  }
});
test('battle mappings can select either scene or disable playback and reject unknown IDs', () => {
  const player = new DialoguePlayer(scenes);
  for (const scene of scenes) {
    assert.deepEqual(validateBattleScenes(player, {
      victory: scene.id,
      defeat: null
    }), {
      victory: scene.id,
      defeat: null
    });
  }
  assert.deepEqual(validateBattleScenes(player, { victory: null }), { victory: null });
  assert.throws(() => validateBattleScenes(player, { victory: 'missing' }), /未登録/);
  assert.throws(() => validateBattleScenes(player, { draw: scenes[0].id }), /未登録/);
});
test('the dialogue format supports another cast member and arbitrary future line counts', () => {
  const definition = structuredClone(scenes[0]);
  definition.id = 'third-character';
  definition.characters.traveller = {
    ...definition.characters.player,
    name: '旅人',
    position: [0, 0, 1]
  };
  definition.dialogue.push({
    speaker: 'traveller',
    text: '私も同行しよう。'
  });
  const player = new DialoguePlayer([definition]);
  player.start(definition.id);
  for (let i = 0; i < 4; i++) {
    player.advance();
  }
  assert.equal(player.line.speaker, 'traveller');
  assert.equal(player.active, true);
  assert.equal(player.advance(), true);
});

test('scene 3 faces the kneeling knight, exits before the final speech, then collapses', () => {
  const scene = scenes.find(scene => scene.id === 'black-knight-daughter');
  assert.equal(scene.order, 3);
  assert.equal(scene.characters.knight.model, 'blackKnight');
  assert.equal(scene.characters.knight.pose, 'kneeling');
  assert.equal(scene.characters.player.lookAt, 'knight');
  assert.equal(scene.characters.knight.lookAt, 'player');
  assert.equal(scene.dialogue.length, 10);
  assert.equal(scene.dialogue[8].text, '議論する暇はない');
  assert.equal(scene.dialogue[9].before.type, 'exit');
  assert.equal(scene.dialogue[9].before.character, 'player');
  assert.equal(scene.ending.type, 'collapse');
  assert.equal(scene.ending.character, 'knight');
  for (const change of [
    scene => { scene.ending.character = 'missing'; },
    scene => { scene.ending.duration = -1; },
    scene => { scene.dialogue[9].before.destination = [0]; }
  ]) {
    const invalid = structuredClone(scene);
    change(invalid);
    assert.throws(() => validateScene(invalid), /演出/);
  }
});
