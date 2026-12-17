import { createWitchPlayer } from './combat/witch-player.js';
import { RangedParryPreview } from './ui/ranged-parry-preview.js';
import { EquipmentLab } from './ui/equipment-lab.js';
import { validateCatalog } from './combat/equipment-validation.js';
import {
  reportEquipmentError,
  equipmentDiagnostics
} from './ui/equipment-diagnostics.js';
import { SHIELDS } from './data/weapons.js';
import { normalizeEnemyMultiplier } from './data/combat-balance.js';
import { WAVE_DIFFICULTIES, waveLabel } from './data/waves.js';
import './style.css';
import { Input } from './core/input.js';
import { FixedStepSimulation } from './core/simulation.js';
import {
  CombatWorld,
  WAVE_COUNTS
} from './combat/world.js';
import { createStunGauge } from './ui/stun-gauge.js';
import { createAttackStaminaBudget } from './combat/stamina-rules.js';
import { MOVES } from './data/moves.js';
import { Scene } from './render/scene.js';
import { Sound } from './audio/sound.js';
import { HUD } from './ui/hud.js';
import { createBattleDamageReport } from './ui/battle-damage-report.js';
import {
  WEAPONS,
  rollClass
} from './data/combat.js';
import { DebugPanel } from './ui/debug.js';
import { QASetup } from './ui/qa.js';
import { BlackKnightTest } from './ui/black-knight-test.js';
import { KnightPreview } from './ui/knight-preview.js';
import { confirmTitle } from './ui/title-input.js';
import {
  adjustMenuRange,
  menuDirection,
  moveMenuFocus,
  keyboardMenuInput
} from './ui/menu-input.js';
import { WeaponUpgradeMenu } from './ui/weapon-upgrade-menu.js';
import {
  weaponAttack,
  weaponPoise
} from './data/weapon-upgrades.js';
import { Progression } from './core/progression.js';
import { ProgressionMenu } from './ui/progression-menu.js';
import { equipmentStats } from './data/equipment.js';
import { installCutscenes } from '../scene/index.js';
import { installPatch7 } from '../patch7.js';
import { installPatch8_5 } from '../patch8_5.js';
import { PATCH8_POISON_DROP_TEST } from '../patch8_6.js';
import { installPatch8_7 } from '../patch8_7.js';
import { installPatch9 } from '../patch9.js';
import { installPatch10 } from '../patch10.js';
import { installPatch10_1 } from '../patch10_1.js';
import { installPatch11 } from '../patch11/patch11.js';
import '../npc_team_battle/style.css';
import '../patch11/style.css';
import './ui/combo-gauge.css';
const $ = id => document.getElementById(id);
const settings = {
  weapon: 'sword',
  shield: 'kite',
  load: 35,
  encounter: 'soldier',
  ring: 'none',
  parryGauge: true,
  comboDemonstration: false
};
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('ember-settings') || '{}'));
  if (!WEAPONS[settings.weapon]) {
    settings.weapon = 'sword';
  }
} catch {
}
settings.parryGauge = settings.parryGauge !== false;
settings.comboDemonstration = settings.comboDemonstration === true;
const gaugeSettings = {
  parryGauge: [...document.querySelectorAll('input[name="parry-gauge"]')],
  comboDemonstration: [...document.querySelectorAll('input[name="combo-demonstration"]')]
};
const enemyMultiplierInputs = [...document.querySelectorAll('.enemy-multipliers input')];

function saveSettings() {
  try {
    localStorage.setItem('ember-settings', JSON.stringify(settings));
  } catch {
  }
}

function updateEnemyMultiplier(slider) {
  const multiplier = slider.valueAsNumber;
  settings[slider.name] = multiplier;
  const label = `${multiplier.toFixed(1)}倍`;
  slider.nextElementSibling.value = label;
  slider.setAttribute('aria-valuetext', label);
}

for (const slider of enemyMultiplierInputs) {
  slider.value = normalizeEnemyMultiplier(settings[slider.name]);
  updateEnemyMultiplier(slider);
  slider.addEventListener('input', () => {
    updateEnemyMultiplier(slider);
    saveSettings();
  });
}

let progressStorage;
try {
  progressStorage = localStorage;
} catch {
}
try {
  validateCatalog();
} catch (error) {
  reportEquipmentError(error);
  throw error;
}
const progression = new Progression(progressStorage, settings);
let mode = 'title';
let dialog = null;
let last = performance.now();
let presentationClock = 0;
let resultAt = Infinity;
let nextMenuNavigationTime = 0;
let returnToPause = false;
let gameMode = 'normal';
let waveDifficulty = 'easy';
let waveStage = 1;
const waveButtons = [...document.querySelectorAll('[data-wave-difficulty]')];
const waveDropTestInputs = [PATCH8_POISON_DROP_TEST].map(({ group, label }) => {
  const choice = document.createElement('label');
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.value = group;
  choice.append(check, label);
  $('wave-drop-tests').append(choice);
  return check;
});
const simulation = new FixedStepSimulation();
let world;
try {
  world = new CombatWorld({
    ...settings,
    progression
  });
} catch (error) {
  reportEquipmentError(error);
  throw error;
}
const input = new Input();
const sound = new Sound();
const hud = new HUD(settings, input);
const waveDamageReport = createBattleDamageReport($('hud'), { compact: true });
const pauseDamageReport = createBattleDamageReport($('pause-dialog'));
const resultDamageReport = createBattleDamageReport($('result'));
$('result').insertBefore(resultDamageReport.element, $('result').querySelector('.result-actions'));
const waveDamageHistory = [];
const debug = new DebugPanel();
input.bindCombatMouse($('game'), () => mode === 'play' && !dialog);
addEventListener('error', event => {
  if (reportEquipmentError(event.error, world)) {
    event.preventDefault();
  }
});
let scene;
try {
  scene = new Scene($('game'));
  scene.bind(world);
  hud.reset(world);
} catch (error) {
  if (reportEquipmentError(error, world)) {
    throw error;
  }
  $('error').hidden = false;
  $('error').textContent = '3D描画を開始できませんでした。WebGL 2が利用できるブラウザで開いてください。 ' + error.message;
  throw error;
}
$('shield-select').replaceChildren(...Object.entries(SHIELDS).map(([id, s]) => new Option(s.label, id)));
for (const [key, w] of Object.entries(WEAPONS)) {
  const option = document.createElement('option');
  option.value = key;
  option.textContent = w.label + ' / ' + w.en;
  $('weapon-select').append(option);
}

function syncSettings() {
  for (const [id, key] of [['weapon-select','weapon'], ['shield-select','shield'], ['encounter-select','encounter']]) {
    $(id).value = settings[key];
  }
  updateWeaponStats();
  $('title-weapon').textContent = WEAPONS[settings.weapon].en;
  const stats = equipmentStats(progression.stats(), progression.data.armor, progression.data.ring);
  $('title-load').textContent = {
    light: 'LIGHT ROLL',
    medium: 'MEDIUM ROLL',
    heavy: 'HEAVY ROLL'
  }[rollClass(stats.load)] || 'OVERBURDENED';
  $('title-level').textContent = progression.level;
  $('title-souls').textContent = progression.data.souls.toLocaleString();
}

function updateWeaponStats() {
  const w = WEAPONS[$('weapon-select').value];
  $('stat-ar').textContent = weaponAttack($('weapon-select').value, progression.data.weaponLevels[$('weapon-select').value]);
  $('stat-poise').textContent = weaponPoise($('weapon-select').value, progression.data.weaponLevels[$('weapon-select').value]);
  if (w.inputMapping === 'legacy') {
    $('stat-cost').textContent = w.cost;
  } else {
    const moveId = w.inputMapping.light;
    const move = MOVES[moveId];
    const budget = createAttackStaminaBudget({ weapon: $('weapon-select').value }, moveId, move.player.cost);
    const hits = move.sequence?.length || 1;
    $('stat-cost').textContent = `${budget.perHit}${hits > 1 ? ` × ${hits}` : ''}`;
  }
}

function syncGaugeSettings() {
  for (const [key, radios] of Object.entries(gaugeSettings)) {
    for (const radio of radios) radio.checked = (radio.value === 'on') === settings[key];
  }
  world.comboState.config.showDemonstration = settings.comboDemonstration;
}
syncSettings();
syncGaugeSettings();
$('weapon-select').onchange = updateWeaponStats;
for (const [key, radios] of Object.entries(gaugeSettings)) {
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      settings[key] = radio.value === 'on';
      syncGaugeSettings();
      saveSettings();
    });
  }
}
const qa = new QASetup(world, scene, hud, debug, start, input);
const blackTest = new BlackKnightTest(world, scene, hud, input, debug, start);
const enemyPreview = new KnightPreview(world, scene, hud, input, (type, region) => {
  settings.knightVariant = type;
  settings.knightRegion = region;
  gameMode = 'knight';
  debug.setEnabled(false);
  start();
}, home);
const equipmentLab = new EquipmentLab(world, () => {
  gameMode = 'normal';
  start();
});
syncSettings();
const progressionMenu = new ProgressionMenu(progression, () => {
  syncSettings();
  world.reset({
    ...settings,
    progression
  });
  scene.bind(world);
  hud.reset(world);
});
const weaponUpgradeMenu = new WeaponUpgradeMenu(progression, () => {
  syncSettings();
  world.reset({
    ...settings,
    progression
  });
  scene.bind(world);
  hud.reset(world);
});
const cutscenes = installCutscenes({
  renderer: scene.renderer,
  input,
  onEnter() {
    closeDialog();
    mode = 'cutscene';
    resultAt = Infinity;
    simulation.reset();
  },
  onLeave({source}) {
    if (source === 'battle') {
      result();
    } else {
      home();
    }
  }
});
$('weapon-upgrade-button').onclick = () => {
  $('weapon-upgrade-message').textContent = '';
  weaponUpgradeMenu.refresh();
  openDialog('weapon-upgrade-dialog');
};

function dialogElements() {
  return [...dialog.querySelectorAll('select,[data-dialog-control],button:not(.close-dialog),button.text-button')].filter(el => !el.disabled && el.getClientRects().length);
}

function closeDialog() {
  if (mode === 'waveShop') {
    mode = 'play';
    simulation.reset();
  }
  if (dialog) {
    dialog.close();
    dialog = null;
  }
  document.body.classList.remove('modal');
  if (mode === 'title') {
    $('start-button').focus({ preventScroll: true });
  }
  input.clear();
  if (world) {
    world.attackHolds = {};
  }
  nextMenuNavigationTime = presentationClock + 0.3;
}

function openDialog(id) {
  closeDialog();
  if (id === 'patch8-wave-shop') mode = 'waveShop';
  dialog = $(id);
  if (id === 'controls-dialog') gameContext.witchPlayer.refreshGuide();
  if (id === 'pause-dialog') {
    gameContext.patch8?.refreshWaveDropMenu();
    const report = waveDamageHistory.at(-1);
    if (report) pauseDamageReport.show(report);
  }
  dialog.showModal();
  document.body.classList.add('modal');
  dialogElements()[0]?.focus();
}

function resetDamageReports() {
  waveDamageHistory.length = 0;
  waveDamageReport.hide();
  pauseDamageReport.hide();
  resultDamageReport.hide();
}

function start() {
  closeDialog();
  sound.stopComboHit();
  resetDamageReports();
  world.reset({
    ...settings,
    progression,
    mode: gameMode,
    waveDifficulty,
    waveStage,
    waveDropTestGroups: gameMode === 'wave' ? waveDropTestInputs.filter(check => check.checked).map(check => check.value) : []
  });
  scene.bind(world);
  hud.reset(world);
  blackTest.reset();
  enemyPreview.reset();
  mode = 'play';
  resultAt = Infinity;
  document.body.classList.add('playing');
  $('title-screen').hidden = true;
  $('hud').hidden = false;
  $('result').hidden = true;
  input.clear();
  sound.unlock().catch(() => {
  });
  simulation.reset();
}

function startMode(nextMode) {
  gameMode = nextMode;
  start();
}

function home() {
  gameMode = 'normal';
  closeDialog();
  sound.stopComboHit();
  resetDamageReports();
  mode = 'title';
  enemyPreview.close();
  document.body.classList.remove('playing');
  $('title-screen').hidden = false;
  $('hud').hidden = true;
  $('result').hidden = true;
  $('black-knight-panel').hidden = true;
  world.reset({
    ...settings,
    progression
  });
  scene.bind(world);
  hud.reset(world);
  syncSettings();
  syncGaugeSettings();
  $('start-button').focus({ preventScroll: true });
}

function isComboInputActive() {
  return gameContext.patch8_5?.isInputActive() ?? false;
}

function pause() {
  if (mode !== 'play' || world.finished) {
    return;
  }
  mode = 'pause';
  openDialog('pause-dialog');
}

function resume() {
  closeDialog();
  mode = 'play';
  simulation.reset({ clearPendingInput: false });
}

function apply() {
  settings.weapon = $('weapon-select').value;
  settings.shield = $('shield-select').value;
  settings.encounter = $('encounter-select').value;
  saveSettings();
  syncSettings();
  gameMode = 'normal';
  start();
}

function damageReportContext() {
  const weapon = world.player.witchPlayer ? '蝕みの魔女' : WEAPONS[world.player.weapon]?.label;
  return [
    world.waveMode && !world.bossMode && `ステージ ${waveLabel(world.waveDifficulty, world.waveStage)}`,
    weapon && `終了時の装備・形態 ${weapon}`,
    `設定倍率 敵HP ${normalizeEnemyMultiplier(world.options.enemyHpMultiplier)} / 敵攻撃力 ${normalizeEnemyMultiplier(world.options.enemyAttackMultiplier)}`
  ].filter(Boolean);
}

function result() {
  const battle = world.npcTeamBattle;
  if (world.knightCatalogMode) {
    enemyPreview.close();
  }
  const victory = world.outcome === 'victory';
  waveDamageReport.hide();
  if (!battle) world.restoreAfterBattle();
  mode = 'result';
  $('result').hidden = false;
  $('retry-button').focus();
  if (battle) {
    const teams = { red: '赤軍', blue: '青軍' };
    $('result').classList.toggle('victory', battle.winner !== 'draw');
    $('result-en').textContent = battle.winner === 'draw' ? '引き分け' : `${teams[battle.winner]}の勝利`;
    $('result-jp').textContent = `参戦 ${battle.spawned}体`;
    $('result-restored').textContent = '';
    $('retry-button').firstChild.textContent = 'もう一度観戦 ';
    return;
  }
  $('retry-button').firstChild.textContent = 'もう一度挑む ';
  $('result').classList.toggle('victory', victory);
  $('result-en').textContent = victory ? 'VICTORY ACHIEVED' : 'YOU DIED';
  $('result-jp').textContent = `${ victory ? `${ world.waveMode ? `${ waveLabel(world.waveDifficulty, world.waveStage) } · 全${ WAVE_COUNTS.length }ウェーブクリア · ` : '' }${ world.kills }体の敵を撃破` : '心が折れぬ限り、再び。' } · 獲得 ${ world.souls.toLocaleString() } / 所持 ${ world.totalSouls.toLocaleString() } SOULS`;
  $('result-restored').textContent = 'HP・持久力 全回復 / エスト瓶 全補充';
  const context = damageReportContext();
  const history = [...waveDamageHistory];
  if (!victory && world.waveMode && !world.bossMode) {
    const unfinishedWave = world.battleDamage.snapshotWave();
    if (unfinishedWave) history.push({ ...unfinishedWave, heading: `ウェーブ ${world.wave} / ${WAVE_COUNTS.length} ゲームオーバー`, context });
  }
  resultDamageReport.show({
    ...world.battleDamage.snapshot(),
    heading: `${victory ? '勝利' : 'ゲームオーバー'} · 戦闘全体`,
    context,
    history
  });
  syncSettings();
}
$('start-button').onclick = () => {
  gameMode = 'normal';
  start();
};
for (const button of waveButtons) {
  button.onclick = () => {
    waveDifficulty = button.dataset.waveDifficulty;
    waveStage = Number(button.dataset.waveStage);
    gameMode = 'wave';
    start();
  };
}
$('apply-loadout').onclick = apply;
$('loadout-button').onclick = () => {
  syncSettings();
  openDialog('loadout-dialog');
};
hud.stunGauge = createStunGauge(document);
$('delete-save-button').onclick = () => {
  $('delete-save-error').hidden = true;
  openDialog('delete-save-dialog');
  dialog.querySelector('.text-button').focus();
};
$('confirm-delete-save').onclick = () => {
  try {
    localStorage.removeItem('ember-progress');
    localStorage.removeItem('ember-settings');
    location.reload();
  } catch {
    $('delete-save-error').hidden = false;
  }
};
$('progression-button').onclick = () => {
  progressionMenu.open();
  openDialog('progression-dialog');
};
$('test-mode-button').onclick = () => {
  debug.setEnabled(true);
  gameMode = 'inputTest';
  start();
};
$('black-knight-button').onclick = () => {
  debug.setEnabled(true);
  gameMode = 'blackKnight';
  start();
};
$('controls-button').onclick = () => {
  returnToPause = false;
  openDialog('controls-dialog');
};
for (const button of document.querySelectorAll('.close-dialog')) {
  button.onclick = () => {
    closeDialog();
    if (returnToPause) {
      returnToPause = false;
      openDialog('pause-dialog');
    }
  };
}
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('cancel', e => {
    e.preventDefault();
    if (mode === 'pause') {
      resume();
    } else {
      closeDialog();
    }
  });
}
$('pause-button').onclick = () => {
  if (!isComboInputActive()) pause();
};
$('resume-button').onclick = resume;
$('restart-button').onclick = start;
$('retry-button').onclick = start;
$('result-home').onclick = home;
$('pause-home').onclick = home;
$('pause-controls').onclick = () => {
  returnToPause = true;
  openDialog('controls-dialog');
};
$('sound-button').onclick = () => {
  sound.unlock().catch(() => {
  });
  sound.setMute(!sound.muted);
  $('sound-button').setAttribute('aria-pressed', String(sound.muted));
  $('sound-button').textContent = sound.muted ? '♩' : '♪';
};
$('fullscreen-button').onclick = () => {
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {
    });
  } else {
    document.documentElement.requestFullscreen?.().catch(() => {
    });
  }
};
addEventListener('blur', () => {
  if (mode === 'play') {
    pause();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') {
    pause();
  }
});

function backFromMenu() {
  if (mode === 'waveShop') {
    gameContext.patch8.closeWaveShop();
    return;
  }
  if (dialog) {
    if (returnToPause) {
      returnToPause = false;
      openDialog('pause-dialog');
    } else if (mode === 'pause') {
      resume();
    } else {
      closeDialog();
    }
  } else if (mode === 'result') {
    home();
  }
}
function titleMenuElements() {
  const patch11 = gameContext.patch11;
  if (patch11?.preview) return [...patch11.buttons, ...enemyMultiplierInputs];
  return [
    $('start-button'),
    ...enemyMultiplierInputs,
    ...(patch11?.buttons ?? []),
    ...cutscenes.buttons,
    ...waveDropTestInputs,
    ...waveButtons,
    $('progression-button'),
    ...(gameContext.patch8?.button ? [gameContext.patch8.button] : []),
    $('delete-save-button'),
    $('weapon-upgrade-button'),
    $('loadout-button'),
    $('controls-button'),
    ...gaugeSettings.parryGauge,
    ...gaugeSettings.comboDemonstration,
    ...document.querySelectorAll('#witch-player-mode input[type=radio]'),
    $('test-mode-button'),
    $('black-knight-button'),
    equipmentLab.button,
    ...enemyPreview.buttons
  ];
}

function resultMenuElements() {
  return [resultDamageReport.detailsButton, resultDamageReport.copyButton, $('retry-button'), $('result-home')]
    .filter(element => element.getClientRects().length);
}

addEventListener('keydown', event => {
  if (!dialog && mode === 'play' && world.knightCatalogMode && event.code === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!isComboInputActive()) pause();
    return;
  }
  if (!dialog && mode !== 'title' && mode !== 'result') {
    return;
  }
  const elements = dialog ? dialogElements() : mode === 'result' ? resultMenuElements() : titleMenuElements();
  if (!dialog && mode === 'title' && !gameContext.patch11?.preview) {
    elements.push($('sound-button'), $('fullscreen-button'));
  }
  if (keyboardMenuInput(event, elements, document.activeElement, backFromMenu)) {
    input.device = 'keyboard';
    document.body.classList.remove('gamepad-input');
  }
}, true);

function dialogInput(frame) {
  if (frame.pressed.dodge || frame.pressed.menu) {
    backFromMenu();
    return;
  }
  if (frame.pressed.confirm) {
    if (document.activeElement?.tagName === 'SELECT') {
      const elements = dialogElements();
      elements[(elements.indexOf(document.activeElement) + 1) % elements.length]?.focus();
    } else {
      document.activeElement?.click();
    }
    return;
  }
  if (!input.pad || presentationClock < nextMenuNavigationTime) {
    return;
  }
  const {
    x: horizontal,
    y: vertical
  } = menuDirection(input.pad, input.dpad);
  const active = document.activeElement;
  if (horizontal && active?.tagName === 'SELECT') {
    active.selectedIndex = (active.selectedIndex + Math.sign(horizontal) + active.options.length) % active.options.length;
    active.dispatchEvent(new Event('change'));
    nextMenuNavigationTime = presentationClock + 0.22;
  } else if (vertical || horizontal) {
    moveMenuFocus(dialogElements(), active, vertical || horizontal);
    nextMenuNavigationTime = presentationClock + 0.22;
  }
}

function loop(now) {
  requestAnimationFrame(loop);
  const elapsed = (now - last) / 1000;
  const deltaTime = Math.min(elapsed, 0.1);
  last = now;
  presentationClock += deltaTime;
  const frame = input.poll();
  debug.input(input.drainHistory(), world);
  document.body.classList.toggle('gamepad-input', input.device === 'gamepad');
  const controllerStatus = $('pad-status');
  controllerStatus.classList.toggle('off', !input.pad);
  controllerStatus.innerHTML = input.pad ? '<i></i> CONTROLLER CONNECTED' : '<i></i> CONNECT A CONTROLLER';
  if (cutscenes.active) {
    cutscenes.update(deltaTime, frame);
    return;
  }
  if (dialog) {
    dialogInput(frame);
  } else if (mode === 'title') {
    const patch11 = gameContext.patch11;
    const titleButtons = titleMenuElements();
    const active = document.activeElement;
    if (input.pad && presentationClock > nextMenuNavigationTime) {
      const direction = menuDirection(input.pad, input.dpad);
      const step = direction.y || direction.x;
      if (step) {
        if (direction.x && enemyMultiplierInputs.includes(active)) {
          adjustMenuRange(active, direction.x);
        } else {
          moveMenuFocus(titleButtons, active, step);
        }
        nextMenuNavigationTime = presentationClock + 0.25;
      }
    }
    const startDefault = patch11?.preview ? patch11.startFirst : start;
    if (frame.pressed.confirm) {
      const focused = document.activeElement;
      if (enemyMultiplierInputs.includes(focused)) {
        moveMenuFocus(titleButtons, focused, 1);
      } else {
        confirmTitle(input.device, focused, titleButtons, startDefault);
      }
    } else if (frame.pressed.menu) {
      startDefault();
    } else if (frame.pressed.help) {
      openDialog('controls-dialog');
    }
  } else if (mode === 'result') {
    const buttons = resultMenuElements();
    if (input.pad && presentationClock > nextMenuNavigationTime) {
      const direction = menuDirection(input.pad, input.dpad);
      const step = direction.y || direction.x;
      if (step) {
        moveMenuFocus(buttons, document.activeElement, step);
        nextMenuNavigationTime = presentationClock + 0.25;
      }
    }
    if (frame.pressed.confirm) {
      if (buttons.includes(document.activeElement)) {
        document.activeElement.click();
      } else {
        start();
      }
    } else if (frame.pressed.dodge) {
      home();
    }
  } else if (mode === 'play' && world.enemyDrill?.mode === 'preview') {
    if (frame.pressed.menu) {
      pause();
    } else if (frame.pressed.dodge) {
      home();
    } else {
      enemyPreview.navigate(frame, input, presentationClock);
    }
  } else if (mode === 'play') {
    if (!isComboInputActive()) {
      if (frame.pressed.menu) {
        pause();
      } else if (frame.pressed.help) {
        mode = 'pause';
        returnToPause = true;
        openDialog('controls-dialog');
      }
    }
    if (mode === 'play') {
      simulation.advance(elapsed, frame, world.timeScale || 1, (deltaTime, simulationInput) => world.step(deltaTime, simulationInput, scene.yaw));
      const events = world.drainEvents();
      for (const combatEvent of events) {
        scene.event(combatEvent);
        sound.play(combatEvent);
        hud.event(combatEvent, world, scene);
        debug.event(combatEvent, world);
        if (!world.npcTeamBattle && ['hit', 'block', 'parry', 'guardbreak'].includes(combatEvent.type)) {
          input.rumble(combatEvent.type === 'parry' ? 0.8 : combatEvent.critical ? 0.7 : 0.25, combatEvent.type === 'parry' ? 180 : 85);
        }
        if (combatEvent.type === 'victory' || combatEvent.type === 'defeat') {
          resultAt = world.clock + 1.8;
        }
        if (combatEvent.type === 'waveCleared') {
          const report = {
            ...combatEvent.report,
            heading: `ウェーブ ${combatEvent.wave} / ${WAVE_COUNTS.length} クリア`,
            context: damageReportContext()
          };
          waveDamageHistory.push(report);
          waveDamageReport.show(report);
          gameContext.patch8?.showWaveShop();
        }
      }
      if (world.clock >= resultAt && (world.npcTeamBattle || world.patch11Boss || !cutscenes.playAfterBattle(world.outcome))) {
        result();
      }
      sound.update(world.player, world.clock);
    }
  }
  if (mode === 'play') {
    blackTest.update(deltaTime);
    enemyPreview.update(deltaTime);
  }
  if (cutscenes.active) {
    cutscenes.update(0, frame);
    return;
  }
  equipmentLab.update();
  progressionMenu.update(presentationClock);
  rangedParryPreview.update(mode === 'title');
  const comboInputActive = isComboInputActive();
  $('pause-button').disabled = comboInputActive;
  $('black-knight-panel').inert = comboInputActive;
  $('enemy-preview').inert = comboInputActive;
  $('debug-panel').inert = comboInputActive;
  scene.update(comboInputActive ? 0 : deltaTime, mode === 'title' ? presentationClock : world.clock, frame, mode === 'title');
  if (mode !== 'title') {
    hud.update(deltaTime, world, scene, mode === 'play');
  }
  debug.update(frame, world);
}
$('start-button').focus({ preventScroll: true });
requestAnimationFrame(loop);
const gameContext = {
  equipmentLab,
  equipmentDiagnostics,
  world,
  scene,
  input,
  sound,
  hud,
  start,
  startMode,
  home,
  blackTest,
  enemyPreview,
  progression,
  progressionMenu,
  openDialog,
  closeDialog,
  get mode() {
    return mode;
  },
  settings
};
if (import.meta.env.DEV) {
  window.__ember = gameContext;
}

const rangedParryPreview = new RangedParryPreview(gameContext);

window.__emberBossHostLoading = true;
import('../boss.js').then(({ installBoss }) => installBoss({
  world, scene, hud, input, start, home, enemyPreview,
  get mode() { return mode; }
})).catch(error => { console.error('Boss mode failed to load', error); });

gameContext.witchPlayer = createWitchPlayer(gameContext);
installPatch7(gameContext);
installPatch8_7(gameContext, { grantStarterParts: true });
installPatch8_5(gameContext);
installPatch9(gameContext);
installPatch10(gameContext);
installPatch10_1(gameContext);
installPatch11(gameContext);

import('../test1-patch.js').then(({ installTest1Patch }) => installTest1Patch(gameContext)).catch(error => console.error('Test skip patch failed to load', error));
