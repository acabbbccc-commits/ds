import { installMethodLayer } from '../src/core/method-layers.js';
import { BATTLE_TIME_LIMIT, NPC_TEAM_BATTLE_MODE, NpcTeamBattle, TOTAL_COMBATANTS } from './battle.js';
import { createTeamMarkers } from './markers.js';

function createPresentation(doc, navigation, start) {
  if (!doc) return null;
  const button = doc.createElement('button');
  button.type = 'button';
  button.id = 'npc-team-battle-button';
  const lineup = doc.createElement('small');
  lineup.textContent = `10対10で開戦 · 計${TOTAL_COMBATANTS}体`;
  button.append('NPC合戦を観戦', lineup);
  button.onclick = start;
  doc.querySelector('.start-buttons')?.append(button);
  navigation?.push(button);

  const panel = doc.createElement('section');
  panel.id = 'npc-team-battle-status';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'NPC合戦の戦況');
  const scores = doc.createElement('div');
  const red = doc.createElement('strong');
  const blue = doc.createElement('strong');
  const clock = doc.createElement('time');
  red.className = 'npc-team-red';
  blue.className = 'npc-team-blue';
  scores.append(red, clock, blue);
  const reinforcements = doc.createElement('span');
  reinforcements.setAttribute('aria-live', 'polite');
  panel.append(scores, reinforcements);
  doc.getElementById('hud')?.append(panel);
  const text = (element, value) => {
    if (element.textContent !== value) element.textContent = value;
  };
  return {
    button,
    update(battle) {
      panel.hidden = !battle;
      doc.body.classList.toggle('npc-team-battle', Boolean(battle));
      if (!battle) return;
      const second = Math.floor(battle.world.clock);
      const remaining = Math.max(0, BATTLE_TIME_LIMIT - second);
      text(red, `赤軍 ${battle.redAlive}体`);
      text(blue, `青軍 ${battle.blueAlive}体`);
      text(clock, `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`);
      const deployment = `出撃 ${battle.spawned} / ${TOTAL_COMBATANTS}体`;
      const nextWave = Math.max(0, Math.ceil(battle.nextReinforcementAt - battle.world.clock));
      text(reinforcements, battle.spawned === TOTAL_COMBATANTS ? `全増援到着 · ${deployment}` : `増援まで ${nextWave}秒 · ${deployment}`);
    },
    remove() {
      const index = navigation?.indexOf(button) ?? -1;
      if (index >= 0) navigation.splice(index, 1);
      button.remove();
      panel.remove();
      doc.body.classList.remove('npc-team-battle');
    }
  };
}

export function installNpcTeamBattle(app, doc = globalThis.document) {
  const { world, scene, hud } = app;
  const undo = [];
  const markers = scene.scene ? createTeamMarkers(scene.scene) : null;
  const start = () => app.startMode(NPC_TEAM_BATTLE_MODE);
  const presentation = createPresentation(doc, app.enemyPreview?.buttons, start);

  undo.push(installMethodLayer(world, 'reset', next => function (options = this.options) {
    this.npcTeamBattle = null;
    const result = next.call(this, options);
    if (options.mode === NPC_TEAM_BATTLE_MODE) {
      this.npcTeamBattle = new NpcTeamBattle(this);
      this.enemies = this.npcTeamBattle.combatants;
    }
    return result;
  }));

  undo.push(installMethodLayer(world, 'controls', next => function (...args) {
    if (!this.npcTeamBattle) return next.apply(this, args);
  }));

  undo.push(installMethodLayer(world, 'kill', next => function (combatant, ...args) {
    if (!this.npcTeamBattle?.combatants.includes(combatant)) return next.call(this, combatant, ...args);
    if (combatant.state === 'dead') return;
    combatant.hp = 0;
    combatant.speed = 0;
    this.setState(combatant, 'dead', 1.2);
    this.kills++;
    this.emit('death', combatant);
  }));

  undo.push(installMethodLayer(world, 'hit', next => function (...args) {
    const result = next.apply(this, args);
    if (this.npcTeamBattle) this.hitstop = 0;
    return result;
  }));

  undo.push(installMethodLayer(world, 'step', next => function (...args) {
    const result = next.apply(this, args);
    if (result) this.npcTeamBattle?.update();
    return result;
  }));

  undo.push(installMethodLayer(scene.cameraRig, 'update', next => function (...args) {
    markers?.update(world.npcTeamBattle);
    if (!world.npcTeamBattle) return next.apply(this, args);
    const playerRig = scene.rigs.find(rig => rig.actor === world.player);
    if (playerRig) playerRig.root.visible = false;
    const distanceScale = 1.1 * Math.max(1, Math.min(1.5, 0.85 * innerHeight / innerWidth));
    this.camera.position.set(10 * distanceScale, 18 * distanceScale, 15 * distanceScale);
    this.camera.lookAt(0, 0.6, 0);
  }));

  undo.push(installMethodLayer(hud, 'reset', next => function (...args) {
    const result = next.apply(this, args);
    presentation?.update(world.npcTeamBattle);
    return result;
  }));

  for (const name of ['syncEnemies', 'event']) {
    undo.push(installMethodLayer(hud, name, next => function (...args) {
      if (!world.npcTeamBattle) return next.apply(this, args);
    }));
  }
  undo.push(installMethodLayer(hud, 'update', next => function (...args) {
    if (!world.npcTeamBattle) return next.apply(this, args);
    presentation?.update(world.npcTeamBattle);
  }));

  return {
    button: presentation?.button,
    start,
    get current() { return world.npcTeamBattle; },
    uninstall() {
      const returnHome = Boolean(world.npcTeamBattle);
      for (const remove of undo.reverse()) remove();
      markers?.dispose();
      presentation?.remove();
      if (returnHome) {
        world.npcTeamBattle = null;
        app.home();
      }
    }
  };
}
