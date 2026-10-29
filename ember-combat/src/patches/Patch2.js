import { WEAPONS } from '../data/weapons.js';
import { WAVE_DIFFICULTIES } from '../data/waves.js';
import { MOVES } from '../data/moves.js';
import { PLAYER } from '../data/combat.js';
import { ParryGauge } from '../ui/parry-gauge.js';

// false にして npm run build → 再読み込みすると、ボタンとテスト用スタミナ処理をまとめて外せます。
// 完全撤去時は main.js の import と installPatch2(...) の2行を削除してください。
export const PATCH2_ENABLED = true;

const installed = new WeakMap();
const patch2GaugeWorlds = new Map();
let originalGaugeUpdate;
function updatePatch2Gauge(world, active) {
  const patch = patch2GaugeWorlds.get(world);
  let forecastWorld = world;
  if (patch?.enabled() && world.player.stamina <= 0) {
    // Forecast only: never lend actual stamina to the player or combat rules.
    forecastWorld = Object.create(world);
    forecastWorld.player = { ...world.player, stamina: Number.EPSILON };
  }
  const result = originalGaugeUpdate.call(this, forecastWorld, active);
  patch?.updateStunGauge(active, !this.el.hidden);
  return result;
}
const initialStamina = 140;
const rechargeDelay = 1;
const stunThreshold = .2;
const stunDuration = 3;
const namedWeapons = new Set([
  'blackKnightSword', 'balderSideSword', 'rapier', 'heavyKnightMace',
  'heavyKnightGreatsword', 'silverKnightSword', 'silverKnightSpear',
]);

// 2026-10-29 snapshot: physical damage over 100 seconds against defense 103.
// Keep the dated report fixed; DPS is derived from the total to avoid drift.
const dps20261029 = [
  ['sword', [3960, 6030]], ['axe', [4465, 6177]],
  ['curved', [3969, 6380]], ['mace', [4171, 5760]],
  ['dagger', [2506, 4384]], ['spear', [3597, 5494]],
  ['greatsword', [4608, 6042]],
  ['blackKnightSword', [3354, 10560, 9344, 13696]],
  ['balderSideSword', [9009, 11022, 11022, 11649]],
  ['rapier', [5796, 5796, 6468, 6468]],
  ['heavyKnightMace', [7611, 9632, 5848, 6450]],
  ['heavyKnightGreatsword', [10496, 13440, 8256, 9152]],
  ['silverKnightSword', [7326, 6501, 5412, 11550]],
  ['silverKnightSpear', [5841, 11550, 6303, 8514]],
];

/** Adds four test wave buttons and per-world stamina rules; returns an idempotent remover. */
export function installPatch2({ world, waveButtons, document: doc = globalThis.document, enabled = PATCH2_ENABLED }) {
  if (installed.has(world)) return installed.get(world);
  if (!enabled) return () => {};
  const originals = {}, descriptors = new Map();
  const normalButtons = [...waveButtons];
  let selected = false, forwardingClick = false, spendingAttack = null;
  let stunActor = null, stunRemaining = 0, stunArmed = true, stunRecovery = false;
  let stunParryTarget = null, permittedStunCost = 0, insideStep = false, playerUpdated = false, recoveryTime = 0;
  let pendingStunRiposte = null;
  let criticalAttempt = 0;
  let startingParry = null;

  const panel = doc.createElement('section');
  panel.id = 'patch2-wave-panel';
  const description = doc.createElement('p');
  description.id = 'patch2-wave-description';
  description.textContent = 'ネームド武器スタミナ消費2倍とスタン状態あり(テスト用)';
  description.style.cssText = 'margin:16px 0 0;font-size:10px;color:#e5c59c;line-height:1.8';
  const group = doc.createElement('div');
  group.className = 'wave-buttons';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', description.id);
  const testButtons = normalButtons.map(normal => {
    const difficulty = normal.dataset.waveDifficulty;
    const button = doc.createElement('button');
    button.type = 'button';
    button.id = `patch2-wave-${difficulty}`;
    button.dataset.patch2WaveDifficulty = difficulty;
    button.setAttribute('aria-describedby', description.id);
    button.textContent = `ウェーブ ${WAVE_DIFFICULTIES[difficulty].label}`;
    const detail = doc.createElement('small');
    detail.textContent = 'ネームド武器スタミナ消費2倍';
    button.append(detail);
    button.onclick = () => {
      selected = true;
      forwardingClick = true;
      try { normal.click(); } finally { forwardingClick = false; }
    };
    group.append(button);
    return button;
  });
  panel.append(description, group);
  doc.getElementById('wave-description').after(panel);

  function element(tag, text) {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function table(headers, rows, className) {
    const node = element('table');
    node.className = className;
    const head = element('thead'), heading = element('tr'), body = element('tbody');
    for (const label of headers) {
      const cell = element('th', label); cell.setAttribute('scope', 'col'); heading.append(cell);
    }
    head.append(heading);
    for (const values of rows) {
      const row = element('tr');
      values.forEach((value, index) => {
        const cell = element(index === 0 ? 'th' : 'td', value);
        if (index === 0) cell.setAttribute('scope', 'row');
        row.append(cell);
      });
      body.append(row);
    }
    node.append(head, body);
    return node;
  }

  // All presentation and report data live in this removable patch as well.
  const information = element('aside');
  information.id = 'patch2-information';
  information.setAttribute('aria-labelledby', 'patch2-information-title');
  const infoHeader = element('div'); infoHeader.className = 'patch2-information-header';
  const infoTitle = element('h2', 'Patch2の仕様差分'); infoTitle.id = 'patch2-information-title';
  const loaded = element('span', '読み込み済み'); loaded.className = 'patch2-loaded';
  const dpsButton = element('button', 'DPS表20261029');
  dpsButton.id = 'patch2-dps-button'; dpsButton.type = 'button';
  dpsButton.setAttribute('aria-expanded', 'false');
  dpsButton.setAttribute('aria-controls', 'patch2-dps-report');
  infoHeader.append(infoTitle, loaded, dpsButton);
  const activation = element('p', '下の比較は「ネームド武器スタミナ消費2倍とスタン状態あり(テスト用)」から開始した回に適用。通常の開始ボタンではPatch2なしの仕様で遊べます。');
  activation.className = 'patch2-information-note';

  const dpsReport = element('section');
  dpsReport.id = 'patch2-dps-report'; dpsReport.hidden = true;
  dpsReport.setAttribute('aria-labelledby', dpsButton.id);
  const conditions = element('p', '2026/10/29時点・相手の防御力103。片手／武器Lv1／バフなし／スタミナ無制限／全段命中／100秒間最速反復。ヒットストップを含み、長押しの入力待ち・出血・致命・カウンター追加ダメージは除外。DPS＝100秒合計÷100。');
  conditions.id = 'patch2-dps-conditions'; conditions.className = 'patch2-information-note';
  const dpsRows = dps20261029.flatMap(([weapon, totals]) => {
    const named = namedWeapons.has(weapon), inputs = named ? ['R1', 'R1長押し', 'R2', 'R2長押し'] : ['R1', 'R2'];
    return totals.map((total, index) => [named ? 'ネームド' : '通常', WEAPONS[weapon].label, inputs[index], total.toLocaleString('ja-JP'), (total / 100).toFixed(2)]);
  });
  const dpsTable = table(['区分', '武器', '操作', '100秒合計', 'DPS'], dpsRows, 'patch2-dps-table');
  dpsTable.setAttribute('aria-describedby', conditions.id);
  const dpsScroll = element('div'); dpsScroll.className = 'patch2-table-scroll'; dpsScroll.append(dpsTable);
  const reportNotes = element('p', '黒騎士の剣R1は各段の攻撃力1/2を反映。レイピアの長押しは短押しと同じ技です。スタミナ無制限の比較のため、スタンによる停止時間は含みません。');
  reportNotes.className = 'patch2-information-note';
  dpsReport.append(conditions, dpsScroll, reportNotes);

  const comparison = table(['項目', 'Patch2なし', 'Patch2'], [
    ['初期最大ST', '95', '140（レベル1・バフなし）'],
    ['STの下限', '−50まで低下する場合あり', '0。攻撃・ガード被弾など、すべてのST低下でマイナスにしない'],
    ['対象7武器の消費ST', '通常消費', '割り当て技は2倍。ただし黒騎士の剣R1を除く'],
    ['黒騎士の剣R1の攻撃力', '通常の攻撃力', '各段1/2（片手・武器Lv1：AR130→65）'],
    ['黒騎士の剣R1の消費ST', '開始時に140を一括消費', '35×4段＝140。各段の開始前に消費'],
    ['発動前のST判定', 'STが正なら不足分があっても発動。下限−50', '全武器：初撃分に足りなければ、モーション自体が発生しない'],
    ['連撃のST消費', '開始時に全段分を一括消費', '全武器：各段の開始前に支払い、不足した段以降を中止'],
    ['回復開始までの待ち時間', '攻撃・回避・ガードは0.65秒。ダッシュは0.4秒', '1秒（ダッシュ・ガードも対象）'],
    ['パリィゲージのST条件', 'ST0以下では非表示', 'ST残量に関係なく表示判定（ゲージON/OFF・敵の攻撃予測・装備などの条件は維持）'],
    ['パリィ・致命のST', 'パリィ10、致命20を消費', 'スタンの有無に関係なくST要求・消費ともに0。致命はパリィ後の一撃・バックスタブともに対象'],
    ['スタンの発生', 'このスタン仕様なし', '全武器・全行動：STが最大値の20%以下（初期ST140なら28以下）で3秒間スタン。進行中の攻撃・回避・移動も中断'],
    ['スタン中にできること', '通常の行動制限のみ', 'パリィ・ターゲット変更のみ。攻撃・移動・ガード・消耗品・ローリング・装備変更は不可'],
    ['スタン中の致命', '通常の致命ルール', 'スタン中のパリィと、その成功後の致命はST要求・消費ともに0。スタン中に始めたパリィは、成功時にスタンが終了していてもこの扱いを維持'],
    ['スタンと回復の時間', 'このスタン仕様なし', '3秒間は回復停止し、終了直後に回復開始。追加の1秒待ちはなし。パリィ・致命・ヒットストップ中も3秒の時計は進む'],
    ['スタンの再発動', 'このスタン仕様なし', 'スタン中にSTが減っても延長・タイマー初期化なし。STが20%を超えるまで再発動しない'],
  ], 'patch2-comparison-table');
  const comparisonTitle = element('h3', '通常ルールとの比較');
  const targets = element('p', '対象7武器：' + [...namedWeapons].map(id => WEAPONS[id].label).join('／'));
  targets.className = 'patch2-information-note';
  const common = element('p', '共通：対象7武器の攻撃モーションは4倍速。敵の攻撃速度・攻撃力は変更なし。Patch2はリトライでも維持され、通常の開始ボタンやタイトルへの帰還で解除されます。');
  common.className = 'patch2-information-note';
  information.append(infoHeader, activation, dpsReport, comparisonTitle, comparison, targets, common);
  // A sibling stays visible when ParryGauge hides its own container. Both use
  // the same viewBox, center and responsive size, so the rings remain concentric.
  const stunGauge = element('div'); stunGauge.id = 'patch2-stun-gauge'; stunGauge.hidden = true;
  stunGauge.setAttribute('role', 'meter');
  stunGauge.setAttribute('aria-label', 'スタン残り時間');
  stunGauge.setAttribute('aria-valuemin', '0');
  stunGauge.setAttribute('aria-valuemax', String(stunDuration));
  const svgElement = tag => doc.createElementNS ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : element(tag);
  const stunSvg = svgElement('svg'); stunSvg.setAttribute('viewBox', '0 0 240 240'); stunSvg.setAttribute('aria-hidden', 'true');
  const stunPoint = progress => {
    const angle = (-90 + 360 * progress) * Math.PI / 180;
    return [120 + Math.cos(angle) * 78, 120 + Math.sin(angle) * 78];
  };
  const stunSegments = Array.from({ length: 96 }, (_, i) => {
    const progress = (i + .5) / 96;
    const segment = svgElement('path');
    segment.setAttribute('d', `M ${stunPoint(progress - .0033)} A 78 78 0 0 1 ${stunPoint(progress + .0033)}`);
    segment.setAttribute('class', 'patch2-stun-tick');
    stunSvg.append(segment);
    return segment;
  });
  const stunCopy = element('div'); stunCopy.className = 'patch2-stun-copy';
  stunCopy.setAttribute('aria-hidden', 'true');
  stunCopy.append(element('span', 'パリィ'), element('span', '可能'));
  stunGauge.append(stunSvg, stunCopy);
  doc.getElementById('hud')?.append(stunGauge);
  let stunHudActive = false, parryCueVisible = false, lastStunElapsed = -1;
  const infoAnchor = doc.getElementById('test-mode-button');
  if (infoAnchor) infoAnchor.before(information);
  else panel.after(information);
  function setDpsOpen(open) {
    dpsReport.hidden = !open;
    dpsButton.setAttribute('aria-expanded', String(open));
    dpsButton.textContent = open ? 'DPS表20261029を閉じる' : 'DPS表20261029';
  }
  dpsButton.onclick = () => setDpsOpen(dpsReport.hidden);

  const styles = element('style'); styles.id = 'patch2-information-style';
  styles.textContent = `
    #patch2-information{position:absolute;top:0;left:calc(100% + 56px);width:min(510px,calc(90.9vw - 100% - 112px));max-height:calc(80vh - clamp(85px,12vh,150px) - 110px);overflow:auto;overscroll-behavior:contain;padding:18px;border:1px solid #a28b6266;background:#101c19f2;box-shadow:0 14px 45px #0003;color:#d4d9cc;font-size:11px;line-height:1.8;border-radius:3px;scrollbar-color:#7e785c #15231e}
    #patch2-information .patch2-information-header{position:sticky;top:0;z-index:1;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 0 12px;background:#101c19}
    #patch2-information h2{margin:0 auto 0 0;font-size:16px;font-weight:500;letter-spacing:.5px;color:#ead5b0}
    #patch2-information h3{margin:18px 0 10px;font-size:12px;font-weight:500;color:#e5c59c}
    #patch2-information .patch2-loaded{font-size:9px;color:#bacaa8;border:1px solid #9cae7d55;padding:2px 6px}
    #patch2-dps-button{width:100%;padding:10px 12px;border:1px solid #dbaa7777;background:#263528;color:#ebd3aa;text-align:left;font-size:12px}
    #patch2-dps-button:hover,#patch2-dps-button[aria-expanded=true]{background:#3c4832}
    #patch2-dps-button:focus-visible{outline:2px solid #e7b77f;outline-offset:2px}
    #patch2-information .patch2-information-note{margin:12px 0;color:#aebda8;font-size:10px;line-height:1.9}
    #patch2-information table{width:100%;border-collapse:collapse;text-align:left;font-size:10px;line-height:1.75}
    #patch2-information th,#patch2-information td{padding:9px 7px;border-bottom:1px solid #cad6bc22;vertical-align:top;font-weight:400;overflow-wrap:anywhere}
    #patch2-information thead th{color:#ead5b0;background:#263227}
    #patch2-information tbody th{color:#d8ddce}
    #patch2-information .patch2-comparison-table{table-layout:fixed}
    #patch2-information .patch2-comparison-table th:first-child{width:25%}
    #patch2-information .patch2-comparison-table th:nth-child(2){width:30%}
    #patch2-information .patch2-comparison-table td:last-child{color:#ecd4a5}
    #patch2-information .patch2-table-scroll{overflow-x:auto}
    #patch2-information .patch2-dps-table{min-width:430px}
    #patch2-information .patch2-dps-table td:nth-last-child(-n+2){text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    #patch2-information .patch2-dps-table tbody tr:nth-child(even){background:#ccd8b908}
    #patch2-stun-gauge{position:absolute;left:50%;top:50%;width:202px;height:202px;transform:translate(-50%,-50%);pointer-events:none;z-index:2}
    #patch2-stun-gauge[hidden],#patch2-stun-gauge [hidden]{display:none}
    #patch2-stun-gauge svg{width:100%;height:100%;overflow:visible}
    .patch2-stun-tick{fill:none;stroke:#56baff;color:#258dff;stroke-width:10.5;stroke-linecap:butt;filter:drop-shadow(0 0 2px currentColor) drop-shadow(0 0 5px currentColor)}
    .patch2-stun-tick.elapsed{opacity:.15;filter:none}
    .patch2-stun-copy{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#a5dbff;font-size:22px;font-weight:500;letter-spacing:4px;line-height:1.2;text-align:center;text-shadow:0 1px 4px #000,0 0 12px #000}
    @media(max-width:600px){#patch2-stun-gauge{width:176px;height:176px}.patch2-stun-copy{font-size:19px}}
    @media(max-width:1100px),(max-height:540px){#patch2-information{position:static;width:100%;max-height:none;margin:24px 0;padding:16px}#patch2-information .patch2-information-header{position:static}}
  `;
  if (doc.head) doc.head.append(styles);
  else panel.after(styles);

  // Reuse the title's shared navigation list for keyboard and gamepad activation.
  const navigationButtons = [...testButtons, dpsButton];
  waveButtons.push(...navigationButtons);
  const selectNormal = () => { if (!forwardingClick) selected = false; };
  for (const button of normalButtons) button.addEventListener('click', selectNormal, true);

  function wrap(name, implementation) {
    originals[name] = world[name];
    descriptors.set(name, Object.getOwnPropertyDescriptor(world, name));
    world[name] = implementation;
  }

  function testWave() { return selected && world.waveMode; }
  function stunned(a = world.player) { return testWave() && a === stunActor && stunRemaining > 0; }
  if (!patch2GaugeWorlds.size) {
    originalGaugeUpdate = ParryGauge.prototype.update;
    ParryGauge.prototype.update = updatePatch2Gauge;
  }
  patch2GaugeWorlds.set(world, { enabled: testWave, updateStunGauge(active, cueVisible) {
    stunHudActive = active; parryCueVisible = cueVisible; showStun();
  } });
  function showStun() {
    stunGauge.hidden = !stunHudActive || !stunned() || world.player.hp <= 0 || world.finished;
    stunCopy.hidden = parryCueVisible;
    const remaining = Math.max(0, Math.min(stunDuration, stunRemaining));
    stunGauge.setAttribute('aria-valuenow', remaining.toFixed(2));
    stunGauge.setAttribute('aria-valuetext', `スタン残り${remaining.toFixed(1)}秒`);
    const elapsed = Math.max(0, Math.ceil((1 - remaining / stunDuration) * stunSegments.length - .5));
    if (elapsed !== lastStunElapsed) {
      for (let i = 0; i < stunSegments.length; i++) {
        stunSegments[i].setAttribute('class', `patch2-stun-tick${i < elapsed ? ' elapsed' : ''}`);
      }
      lastStunElapsed = elapsed;
    }
    if (stunActor) stunActor.patch2StunRemaining = stunRemaining;
  }
  function clearStun() {
    if (stunActor) {
      delete stunActor.patch2StunRemaining;
      if (stunRemaining > 0 || stunRecovery || !Number.isFinite(stunActor.regenDelay)) stunActor.regenDelay = 0;
    }
    stunActor = null; stunRemaining = 0; stunArmed = true; stunRecovery = false;
    stunParryTarget = null; pendingStunRiposte = null; recoveryTime = 0; showStun();
  }
  function riposteOpening() {
    const e = stunParryTarget;
    return e && e.hp > 0 && e.canRiposte !== false && e.state === 'parried' &&
      e.data.parriedBy === world.player.id && e.time < e.duration;
  }
  function enforceStun() {
    const a = world.player;
    if (!stunned(a)) return;
    const riposte = a.state === 'critical' && a.data.kind === 'riposte' && a.data.target === stunParryTarget;
    if (['attack', 'guard', 'roll', 'backstep', 'kick', 'heal', 'item', 'cast', 'stance'].includes(a.state) || (a.state === 'critical' && !riposte)) world.setState(a, 'idle');
    a.guard = false; a.speed = 0; a.visualJump = 0;
    world.attackHolds = {}; world.dodgeHold = 0; world.dodgeDir = null;
    world.pendingWeaponSwitches = world.pendingShieldSwitches = world.pendingArmorSwitches = 0;
    if (world.buffer && world.buffer.action !== 'parry' && !(world.buffer.action === 'light' && riposteOpening())) world.buffer = null;
    a.regenDelay = stunRemaining;
  }
  function observeStamina() {
    const a = world.player;
    // Clamp before stun/recovery checks, including direct guard and kick drains.
    if (testWave()) a.stamina = Math.max(0, a.stamina);
    if (!testWave() || a.hp <= 0) { if (stunActor) clearStun(); return; }
    if (stunActor !== a) { clearStun(); stunActor = a; }
    if (!stunned(a)) {
      if (a.stamina > a.maxStamina * stunThreshold) stunArmed = true;
      else if (stunArmed) {
        stunRemaining = stunDuration; stunArmed = false; stunRecovery = false;
        if (!permittedStunCost) stunParryTarget = null;
        world.buffer = null;
        world.emit('stunStarted', a, { duration: stunDuration, threshold: a.maxStamina * stunThreshold });
      }
    }
    enforceStun(); showStun();
  }
  function advanceStun(dt) {
    observeStamina();
    recoveryTime = stunRecovery ? dt : 0;
    if (stunned()) {
      const blocked = Math.min(dt, stunRemaining);
      stunRemaining = Math.max(0, stunRemaining - dt);
      if (stunRemaining < 1e-9) {
        stunRemaining = 0; stunRecovery = true; world.player.regenDelay = 0;
        recoveryTime = Math.max(0, dt - blocked);
        world.emit('stunEnded', world.player);
      } else world.player.regenDelay = stunRemaining;
    }
    showStun();
  }
  function recoverAfterStun(a, dt) {
    if (!testWave() || a !== world.player || !stunRecovery || stunned(a) || a.hp <= 0) return;
    // Recovery begins at expiry even if a permitted riposte is still animating.
    const rate = (45 + (a.staminaRegen || 0) + (a.staminaBuff > 0 ? 40 : 0) + (a.ring === 'chloranthy' ? 20 : 0) - (a.poison > 0 ? 15 : 0)) *
      (a.load > 100 ? .7 : a.load > 50 ? .8 : 1) * (a.guard ? .2 : 1);
    a.stamina = Math.min(a.maxStamina, a.stamina + rate * dt); a.regenDelay = 0;
  }
  function rejectStun(a, action) {
    world.emit('actionRejected', a, { reason: 'スタン中', action, state: a.state });
    return false;
  }
  function maximumStamina(a, patched = true) {
    // Preserve endurance upgrades and apply the favor ring to the new base once.
    const base = world.progression?.stats().maxStamina ?? PLAYER.stamina;
    return Math.round((base + (patched ? initialStamina - PLAYER.stamina : 0)) * (a.ring === 'favor' ? 1.2 : 1));
  }

  // Keep the last funded hit's recovery; never enter an unpaid hit's preparation,
  // root movement or contact window. This also safely settles an in-flight detach.
  function finishFundedHits(a) {
    const data = a.data, budget = data.patch2Stamina;
    if (!budget || budget.paid >= data.windows.length) return;
    data.duration = a.duration = data.windows[budget.paid].poseStart;
    data.windows = data.windows.slice(0, budget.paid);
    data.cost = budget.perHit * budget.paid;
  }

  wrap('reset', function(options = this.options) {
    clearStun();
    setDpsOpen(false);
    // A wave retry keeps the selection; home, loadout and other modes clear it.
    if (options.mode !== 'wave') selected = false;
    const result = originals.reset.call(this, options);
    if (testWave()) this.player.stamina = this.player.maxStamina = maximumStamina(this.player);
    return result;
  });
  wrap('equip', function(a, changes) {
    observeStamina();
    if (stunned(a)) return rejectStun(a, 'equip');
    const stamina = a.stamina;
    const result = originals.equip.call(this, a, changes);
    if (testWave() && a === this.player) {
      a.maxStamina = maximumStamina(a);
      a.stamina = Math.min(stamina, a.maxStamina);
    }
    return result;
  });
  wrap('spend', function(a, cost) {
    observeStamina();
    const budget = spendingAttack?.actor === a ? spendingAttack : null;
    const required = budget ? cost * budget.multiplier / budget.hits : cost;
    if (testWave() && a === this.player && (permittedStunCost || (criticalAttempt && !budget && required === 20))) {
      // These two actions neither require nor consume ST, and do not delay recovery.
      return true;
    }
    if (stunned(a)) return rejectStun(a, 'spend');
    // Strict affordability applies to ALL player weapons/actions in test waves.
    // Only the seven named weapons' assigned attacks receive the 2x multiplier.
    if (selected && this.waveMode && a === this.player && a.stamina < required) {
      this.emit('actionRejected', a, { reason: 'スタミナ不足', state: a.state, required, available: a.stamina });
      return false;
    }
    const spent = originals.spend.call(this, a, required);
    if (spent && testWave() && a === this.player) {
      stunRecovery = false; a.regenDelay = rechargeDelay;
      // A parry that causes exhaustion must first establish its parry state.
      if (startingParry !== a) observeStamina();
    }
    if (spent && budget) { budget.perHit = required; budget.total = cost * budget.multiplier; }
    return spent;
  });
  wrap('startMove', function(a, moveId) {
    observeStamina();
    if (stunned(a)) return rejectStun(a, 'attack');
    const previous = spendingAttack;
    const applies = selected && this.waveMode && a === this.player;
    const doubled = applies &&
      namedWeapons.has(a.weapon) && Object.values(WEAPONS[a.weapon].inputMapping).includes(moveId);
    const halfPower = applies && a.weapon === 'blackKnightSword' && moveId === WEAPONS.blackKnightSword.inputMapping.light;
    // Black Knight R1 is half of its 2x test cost: 35 ST per hit, 140 for all four.
    const budget = applies ? { actor: a, multiplier: doubled && !halfPower ? 2 : 1, hits: MOVES[moveId]?.sequence?.length || 1 } : null;
    spendingAttack = budget;
    try {
      const started = originals.startMove.call(this, a, moveId);
      if (started && budget) {
        a.data.cost = budget.total;
        if (halfPower) for (const frame of [a.data, ...(a.data.windows || [])]) frame.ar *= .5;
        if (a.data.windows) {
          a.data.patch2Stamina = { perHit: budget.perHit, paid: 1 };
          for (const frame of a.data.windows) frame.cost = budget.perHit;
        }
      }
      observeStamina();
      return started;
    } finally { spendingAttack = previous; }
  });
  wrap('updateActor', function(a, dt) {
    const player = testWave() && a === this.player;
    if (player) {
      if (!insideStep) advanceStun(dt);
      playerUpdated = true; enforceStun();
    }
    const data = a.data, budget = data.patch2Stamina;
    if (a === this.player && a.state === 'attack' && budget) {
      // Pay at each next preparation boundary, before advancing the simulation.
      // Checking all crossed boundaries also prevents free hits on a long tick.
      while (budget.paid < data.windows.length && a.time + dt >= data.windows[budget.paid].poseStart) {
        if (!this.spend(a, budget.perHit)) { finishFundedHits(a); break; }
        budget.paid++;
      }
    }
    if (player && (stunned(a) || stunRecovery)) a.regenDelay = Infinity;
    const result = originals.updateActor.call(this, a, dt);
    if (player) {
      recoverAfterStun(a, recoveryTime);
    }
    // Enemy updates can also reduce the player's ST without calling hit/spend.
    observeStamina();
    return result;
  });
  wrap('controls', function(input, dt, cameraYaw) {
    observeStamina();
    const a = this.player, stamina = a.stamina;
    const position = { x: a.x, z: a.z };
    if (pendingStunRiposte && pendingStunRiposte !== a.data) pendingStunRiposte = null;
    const opening = testWave() && riposteOpening();
    const stunParry = testWave() && a.state === 'parry' && a.data.patch2StunParry;
    if (input.pressed?.light && (opening || stunParry)) {
      if (opening) this.queue('light', { x: 0, z: 0 });
      else pendingStunRiposte = a.data;
      // Bypass named weapons' hold detection only for this authorized riposte input.
      input = { ...input, pressed: { ...input.pressed, light: false }, held: { ...input.held, light: false }, released: { ...input.released, light: false } };
    }
    if (this.buffer?.action === 'light' && opening) this.buffer.at = this.clock;
    if (stunned(a)) {
      enforceStun();
      input = { ...input, move: { x: 0, y: 0 }, actionMove: undefined, dodgeMove: undefined,
        pressed: { parry: input.pressed?.parry, lock: input.pressed?.lock },
        held: {}, released: {} };
    }
    const result = originals.controls.call(this, input, dt, cameraYaw);
    if (input.pressed?.light && a.state === 'parry' && a.data.patch2StunParry) pendingStunRiposte = a.data;
    // Sprint drains stamina directly rather than calling spend().
    if (testWave() && a.stamina < stamina && a.regenDelay === .4) { stunRecovery = false; a.regenDelay = rechargeDelay; }
    observeStamina();
    if (stunned(a) && a.state !== 'critical') { a.x = position.x; a.z = position.z; }
    return result;
  });
  wrap('hit', function(attacker, target, ...args) {
    observeStamina();
    const stamina = target.stamina, parryData = target.data;
    const parrying = testWave() && target === this.player && target.state === 'parry' && (stunned(target) || parryData.patch2StunParry);
    const result = originals.hit.call(this, attacker, target, ...args);
    // Blocking also assigns its recovery delay without calling spend().
    if (testWave() && target === this.player && target.stamina < stamina && target.regenDelay === .65) { stunRecovery = false; target.regenDelay = rechargeDelay; }
    if (parrying && attacker.state === 'parried' && attacker.data.parriedBy === target.id) {
      stunParryTarget = attacker;
      // R1 pressed during this parry waits for actual success, not a future attempt.
      if (pendingStunRiposte === parryData) {
        pendingStunRiposte = null;
        if (riposteOpening()) this.queue('light', { x: 0, z: 0 });
      }
    }
    observeStamina();
    return result;
  });

  wrap('queue', function(action, dir) {
    observeStamina();
    if (stunned() && action !== 'parry' && !(action === 'light' && riposteOpening())) return rejectStun(this.player, action);
    return originals.queue.call(this, action, dir);
  });
  wrap('startAttack', function(a, kind = 'light') {
    observeStamina();
    if (stunned(a) && !(kind === 'light' && riposteOpening())) return rejectStun(a, 'attack');
    if (testWave() && a === this.player && kind === 'light') {
      // Ordinary R1 attacks enter startMove's budget; only the critical's own
      // pre-start spend is exempt, including the existing auto-riposte assist.
      criticalAttempt++;
      try { return originals.startAttack.call(this, a, kind); } finally { criticalAttempt--; }
    }
    return originals.startAttack.call(this, a, kind);
  });
  wrap('startCritical', function(a, target, kind) {
    observeStamina();
    if (stunned(a) && !(kind === 'riposte' && target === stunParryTarget && riposteOpening())) return rejectStun(a, 'critical');
    return originals.startCritical.call(this, a, target, kind);
  });
  wrap('startParry', function(a) {
    observeStamina(); const allowed = stunned(a);
    const free = testWave() && a === this.player;
    const previousParry = startingParry; startingParry = a;
    if (free) permittedStunCost++;
    try {
      const result = originals.startParry.call(this, a);
      observeStamina();
      if (result && a === this.player && (allowed || stunned(a))) a.data.patch2StunParry = true;
      return result;
    } finally { startingParry = previousParry; if (free) permittedStunCost--; }
  });
  for (const name of ['startRoll', 'kick', 'heal', 'useItem', 'applyItem']) wrap(name, function(a, ...args) {
    observeStamina();
    if (stunned(a)) return rejectStun(a, name);
    const result = originals[name].call(this, a, ...args); observeStamina(); return result;
  });
  wrap('step', function(dt, ...args) {
    if (!testWave() || this.equipmentFault || this.equipmentPaused || this.knightDrill?.mode === 'preview' || this.enemyDrill?.mode === 'preview') return originals.step.call(this, dt, ...args);
    advanceStun(dt); insideStep = true; playerUpdated = false;
    try {
      const result = originals.step.call(this, dt, ...args);
      // Hitstop skips actor updates, but must not pause the stun clock/recovery.
      if (!playerUpdated) recoverAfterStun(this.player, recoveryTime);
      observeStamina();
      return result;
    } finally { insideStep = false; }
  });

  function uninstall() {
    if (installed.get(world) !== uninstall) return;
    if (world.player.state === 'attack') finishFundedHits(world.player);
    if (testWave()) {
      const a = world.player;
      a.maxStamina = maximumStamina(a, false);
      a.stamina = Math.min(a.stamina, a.maxStamina);
      if (a.regenDelay > PLAYER.regenDelay && a.regenDelay <= rechargeDelay) a.regenDelay = PLAYER.regenDelay;
    }
    clearStun();
    selected = false;
    for (const button of normalButtons) button.removeEventListener('click', selectNormal, true);
    for (const button of navigationButtons) {
      button.onclick = null;
      const index = waveButtons.indexOf(button);
      if (index >= 0) waveButtons.splice(index, 1);
    }
    if (navigationButtons.includes(doc.activeElement)) normalButtons[0]?.focus();
    panel.remove();
    information.remove();
    styles.remove();
    stunGauge.remove();
    patch2GaugeWorlds.delete(world);
    if (!patch2GaugeWorlds.size && ParryGauge.prototype.update === updatePatch2Gauge) ParryGauge.prototype.update = originalGaugeUpdate;
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(world, name, descriptor);
      else delete world[name];
    }
    installed.delete(world);
  }
  installed.set(world, uninstall);
  return uninstall;
}
