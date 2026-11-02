import { WEAPONS } from '../src/data/weapons.js';
import { MOVES } from '../src/data/moves.js';
import { reportEquipmentError } from '../src/ui/equipment-diagnostics.js';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
const controls = document.createElement('aside');
controls.id = 'normal-browser-qa';
controls.style.cssText = 'position:fixed;top:12px;left:12px;z-index:10001;width:410px;max-height:90vh;overflow:auto;background:#141a19;padding:16px;color:white;border:1px solid #aa9b69';
const style = document.createElement('style');
style.textContent = '#equipment-error-panel{left:470px}';
document.head.append(style);
controls.innerHTML = `<strong>通常ブラウザ・異常系QA（製品には含まれません）</strong>
<label>装備画面の視点<select id="normal-camera"><option value="back">背面</option><option value="front">正面</option><option value="side">側面</option></select></label>
<label>検証使用者<select id="normal-actor"><option value="player">プレイヤー</option><option value="blackKnight">黒騎士</option><option value="heavyMace">ヘビーメイス騎士</option></select></label>
<label>故障<select id="normal-fault">
<option value="empty">空の技セット</option><option value="missing">技セット欠落</option><option value="move">技ID参照切れ</option><option value="motion">モーションID未設定</option><option value="registry">モーション未登録</option><option value="prototype">継承プロパティ名</option><option value="middle">連撃途中段の未設定</option><option value="last">連撃最終段の未設定</option><option value="hands">必須持ち方参照欠落</option><option value="stale">持ち替え後の旧技</option><option value="render">描画時の後段未登録</option></select></label>
<button id="normal-run-fault">故障ケースを実行</button><output id="normal-fault-result" style="display:block;white-space:pre-wrap"></output>`;
document.body.append(controls);
document.getElementById('normal-camera').onchange = event => {
  const game = window.__ember;
  const angle = game.world.player.angle;
  game.scene.cameraRig.yaw = angle + (event.target.value === 'front' ? Math.PI : event.target.value === 'side' ? Math.PI / 2 : 0);
};
document.getElementById('normal-run-fault').onclick = () => {
  const type = document.getElementById('normal-actor').value;
  const defect = document.getElementById('normal-fault').value;
  const game = window.__ember;
  game.start();
  const w = game.world;
  Object.assign(w, new CombatWorld({ encounter: type === 'player' ? 'hollow' : type }));
  const a = type === 'player' ? w.player : w.enemies[0];
  w.aiFrozen = true;
  w.equip(a, { weapon: 'blackKnightSword' });
  game.scene.bind(w);
  const weapon = WEAPONS.blackKnightSword;
  const move = MOVES['blackKnight.combo'];
  let rig;
  let error;
  const before = {
    state: a.state,
    stamina: a.stamina,
    x: a.x,
    z: a.z
  };
  try {
    WEAPONS.blackKnightSword = structuredClone(weapon);
    MOVES['blackKnight.combo'] = structuredClone(move);
    const brokenWeapon = WEAPONS.blackKnightSword;
    const brokenMove = MOVES['blackKnight.combo'];
    if (defect === 'empty') {
      brokenWeapon.moveIds = [];
    }
    if (defect === 'missing') {
      delete brokenWeapon.moveIds;
    }
    if (defect === 'move') {
      brokenWeapon.moveIds.push('qa.missing');
    }
    if (defect === 'motion') {
      brokenMove.motionId = '';
    }
    if (defect === 'registry') {
      brokenMove.motionId = 'qa.missing';
    }
    if (defect === 'prototype') {
      brokenMove.motionId = 'toString';
    }
    if (defect === 'middle') {
      brokenMove.sequence[1].motionId = '';
    }
    if (defect === 'last') {
      brokenMove.sequence.at(-1).motionId = '';
    }
    if (defect === 'hands') {
      delete brokenWeapon.requiredMoves.two;
    }
    if (defect === 'stale') {
      w.equip(a, { weapon: 'sword' });
    }
    if (defect === 'render') {
      w.startMove(a, 'blackKnight.combo');
      rig = new Rig(a);
      a.data.windows.at(-1).motionId = 'qa.missing';
      rig.update(0, 0);
    } else {
      w.startMove(a, 'blackKnight.combo');
    }
  } catch (cause) {
    error = cause;
    reportEquipmentError(cause, w);
  } finally {
    WEAPONS.blackKnightSword = weapon;
    MOVES['blackKnight.combo'] = move;
    rig?.dispose();
  }
  const clock = w.clock;
  w.step(1 / 120, {
    move: {
      x: 0,
      y: 0
    },
    pressed: {},
    released: {},
    held: {}
  });
  const result = {
    type,
    defect,
    code: error?.code,
    stopped: w.clock === clock,
    unchanged: defect === 'render' || Object.entries(before).every(([k, v]) => a[k] === v),
    catalogRestored: WEAPONS.blackKnightSword === weapon && MOVES['blackKnight.combo'] === move
  };
  document.getElementById('normal-fault-result').textContent = JSON.stringify(result, null, 2);
};
