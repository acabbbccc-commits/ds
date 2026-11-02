import { WEAPONS } from '../data/weapons.js';
import {
  NAMED_WEAPON_IDS,
  STUN_DURATION_SECONDS
} from '../combat/stamina-rules.js';
const DAMAGE_TOTALS_20261029_DEFENSE_103 = [
  ['sword', [3960,6030]],
  ['axe', [4465,6177]],
  ['curved', [3969,6380]],
  ['mace', [4171,5760]],
  ['dagger', [2506,4384]],
  ['spear', [3597,5494]],
  ['greatsword', [4608,6042]],
  ['blackKnightSword', [3354,10560,9344,13696]],
  ['balderSideSword', [9009,11022,11022,11649]],
  ['rapier', [5796,5796,6468,6468]],
  ['heavyKnightMace', [7611,9632,5848,6450]],
  ['heavyKnightGreatsword', [10496,13440,8256,9152]],
  ['silverKnightSword', [7326,6501,5412,11550]],
  ['silverKnightSpear', [5841,11550,6303,8514]]
];

export function createCombatInformation(documentAdapter) {
  function createTextElement(tag, text) {
    const node = documentAdapter.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    return node;
  }
  function createDataTable(headers, rows, className) {
    const node = createTextElement('table');
    node.className = className;
    const head = createTextElement('thead');
    const heading = createTextElement('tr');
    const body = createTextElement('tbody');
    for (const label of headers) {
      const cell = createTextElement('th', label);
      cell.setAttribute('scope', 'col');
      heading.append(cell);
    }
    head.append(heading);
    for (const values of rows) {
      const row = createTextElement('tr');
      values.forEach((value, index) => {
        const cell = createTextElement(index === 0 ? 'th' : 'td', value);
        if (index === 0) {
          cell.setAttribute('scope', 'row');
        }
        row.append(cell);
      });
      body.append(row);
    }
    node.append(head, body);
    return node;
  }
  const information = createTextElement('aside');
  information.id = 'combat-information';
  information.setAttribute('aria-labelledby', 'combat-information-title');
  const infoHeader = createTextElement('div');
  infoHeader.className = 'combat-information-header';
  const infoTitle = createTextElement('h2', '戦闘ルール');
  infoTitle.id = 'combat-information-title';
  const loaded = createTextElement('span', '正式仕様');
  loaded.className = 'combat-loaded';
  const dpsButton = createTextElement('button', 'DPS表20261029');
  dpsButton.id = 'combat-dps-button';
  dpsButton.type = 'button';
  dpsButton.setAttribute('aria-expanded', 'false');
  dpsButton.setAttribute('aria-controls', 'combat-dps-report');
  infoHeader.append(infoTitle, loaded, dpsButton);
  const activation = createTextElement('p', '通常戦闘・ウェーブ・ボスで共通の戦闘ルールです。初期最大ST140、持久力成長の上限205。寵愛の指輪は成長後に1.2倍。');
  activation.className = 'combat-information-note';
  const dpsReport = createTextElement('section');
  dpsReport.id = 'combat-dps-report';
  dpsReport.hidden = true;
  dpsReport.setAttribute('aria-labelledby', dpsButton.id);
  const conditions = createTextElement('p', '2026/10/29時点・相手の防御力103。片手／武器Lv1／バフなし／スタミナ無制限／全段命中／100秒間最速反復。ヒットストップを含み、長押しの入力待ち・出血・致命・カウンター追加ダメージは除外。DPS＝100秒合計÷100。');
  conditions.id = 'combat-dps-conditions';
  conditions.className = 'combat-information-note';
  const dpsRows = DAMAGE_TOTALS_20261029_DEFENSE_103.flatMap(([weapon, totals]) => {
    const named = NAMED_WEAPON_IDS.has(weapon);
    const inputs = named ? ['R1', 'R1長押し', 'R2', 'R2長押し'] : ['R1', 'R2'];
    return totals.map((total, index) => [
      named ? 'ネームド' : '通常',
      WEAPONS[weapon].label,
      inputs[index],
      total.toLocaleString('ja-JP'),
      (total / 100).toFixed(2)
    ]);
  });
  const dpsTable = createDataTable(['区分', '武器', '操作', '100秒合計', 'DPS'], dpsRows, 'combat-dps-table');
  dpsTable.setAttribute('aria-describedby', conditions.id);
  const dpsScroll = createTextElement('div');
  dpsScroll.className = 'combat-table-scroll';
  dpsScroll.append(dpsTable);
  const reportNotes = createTextElement('p', '黒騎士の剣R1は各段の攻撃力1/2を反映。レイピアの長押しは短押しと同じ技です。スタミナ無制限の比較のため、スタンによる停止時間は含みません。');
  reportNotes.className = 'combat-information-note';
  dpsReport.append(conditions, dpsScroll, reportNotes);
  const comparison = createDataTable(['項目', '正式ルール'], [
    ['初期最大ST / 成長上限', '140 / 205。寵愛の指輪込み168 / 246'],
    ['STの下限・発動条件', '下限0。初撃の消費STに足りなければモーションを開始しない'],
    ['対象7武器の消費ST', '割り当て技は2倍。ただし黒騎士の剣R1を除く'],
    ['黒騎士の剣R1', '各段AR1/2、35×4段を各段の開始前に支払う。初期ST140では4段目の支払いでスタンし、4段目は中断する'],
    ['連撃のST消費', '各段の開始前に支払い、不足した段以降を中止'],
    ['回復開始までの待ち時間', '消費後1秒。ダッシュ・ガードも対象'],
    ['パリィゲージ', 'ST残量に関係なく予測する。装備・予測・表示設定の条件は維持'],
    ['パリィ・致命のST', 'ST要求・消費ともに0。バックスタブも対象'],
    ['スタンの発生', 'STが最大値の20%以下で3秒間。進行中の攻撃・回避・移動も中断'],
    ['スタン中の操作', 'パリィ・ターゲット変更、およびスタン中のパリィ成功後の致命が可能。装備変更・消耗品・通常攻撃・移動・ガード・回避は不可'],
    ['スタンと回復', 'スタン中は回復停止。終了直後に回復し、追加の1秒待ちはなし。パリィ・致命・ヒットストップ中も時計は進む'],
    ['スタンの再発動', 'STが20%を超えるまで再発動しない。スタン中にSTが減っても延長しない']
  ], 'combat-comparison-table');
  const comparisonTitle = createTextElement('h3', 'ST・スタンの仕様');
  const targets = createTextElement('p', '対象7武器：' + [...NAMED_WEAPON_IDS].map(id => WEAPONS[id].label).join('／'));
  targets.className = 'combat-information-note';
  const common = createTextElement('p', '対象7武器の攻撃モーションは4倍速。敵の攻撃速度・攻撃力は維持。リトライ・タイトルへの帰還後も共通のルールです。');
  common.className = 'combat-information-note';
  information.append(infoHeader, activation, dpsReport, comparisonTitle, comparison, targets, common);
  const stunGauge = createTextElement('div');
  stunGauge.id = 'combat-stun-gauge';
  stunGauge.hidden = true;
  stunGauge.setAttribute('role', 'meter');
  stunGauge.setAttribute('aria-label', 'スタン残り時間');
  stunGauge.setAttribute('aria-valuemin', '0');
  stunGauge.setAttribute('aria-valuemax', String(STUN_DURATION_SECONDS));
  const svgElement = tag => documentAdapter.createElementNS ? documentAdapter.createElementNS('http://www.w3.org/2000/svg', tag) : createTextElement(tag);
  const stunSvg = svgElement('svg');
  stunSvg.setAttribute('viewBox', '0 0 240 240');
  stunSvg.setAttribute('aria-hidden', 'true');
  const stunPoint = progress => {
    const angle = (-90 + 360 * progress) * Math.PI / 180;
    return [
      120 + Math.cos(angle) * 78,
      120 + Math.sin(angle) * 78
    ];
  };
  const stunSegments = Array.from({ length: 96 }, (_, i) => {
    const progress = (i + 0.5) / 96;
    const segment = svgElement('path');
    segment.setAttribute('d', `M ${ stunPoint(progress - 0.0033) } A 78 78 0 0 1 ${ stunPoint(progress + 0.0033) }`);
    segment.setAttribute('class', 'combat-stun-tick');
    stunSvg.append(segment);
    return segment;
  });
  const stunCopy = createTextElement('div');
  stunCopy.className = 'combat-stun-copy';
  stunCopy.setAttribute('aria-hidden', 'true');
  stunCopy.append(createTextElement('span', 'パリィ'), createTextElement('span', '可能'));
  stunGauge.append(stunSvg, stunCopy);
  documentAdapter.getElementById('hud')?.append(stunGauge);
  const infoAnchor = documentAdapter.getElementById('test-mode-button');
  if (infoAnchor) {
    infoAnchor.before(information);
  } else {
    documentAdapter.getElementById('wave-description').after(information);
  }
  function setDpsOpen(open) {
    dpsReport.hidden = !open;
    dpsButton.setAttribute('aria-expanded', String(open));
    dpsButton.textContent = open ? 'DPS表20261029を閉じる' : 'DPS表20261029';
  }
  dpsButton.onclick = () => setDpsOpen(dpsReport.hidden);
  const styles = createTextElement('style');
  styles.id = 'combat-information-style';
  styles.textContent = `
    #combat-information{position:absolute;top:0;left:calc(100% + 56px);width:min(510px,calc(90.9vw - 100% - 112px));max-height:calc(80vh - clamp(85px,12vh,150px) - 110px);overflow:auto;overscroll-behavior:contain;padding:18px;border:1px solid #a28b6266;background:#101c19f2;box-shadow:0 14px 45px #0003;color:#d4d9cc;font-size:11px;line-height:1.8;border-radius:3px;scrollbar-color:#7e785c #15231e}
    #combat-information .combat-information-header{position:sticky;top:0;z-index:1;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:10px 0 12px;background:#101c19}
    #combat-information h2{margin:0 auto 0 0;font-size:16px;font-weight:500;letter-spacing:.5px;color:#ead5b0}
    #combat-information h3{margin:18px 0 10px;font-size:12px;font-weight:500;color:#e5c59c}
    #combat-information .combat-loaded{font-size:9px;color:#bacaa8;border:1px solid #9cae7d55;padding:2px 6px}
    #combat-dps-button{width:100%;padding:10px 12px;border:1px solid #dbaa7777;background:#263528;color:#ebd3aa;text-align:left;font-size:12px}
    #combat-dps-button:hover,#combat-dps-button[aria-expanded=true]{background:#3c4832}
    #combat-dps-button:focus-visible{outline:2px solid #e7b77f;outline-offset:2px}
    #combat-information .combat-information-note{margin:12px 0;color:#aebda8;font-size:10px;line-height:1.9}
    #combat-information table{width:100%;border-collapse:collapse;text-align:left;font-size:10px;line-height:1.75}
    #combat-information th,#combat-information td{padding:9px 7px;border-bottom:1px solid #cad6bc22;vertical-align:top;font-weight:400;overflow-wrap:anywhere}
    #combat-information thead th{color:#ead5b0;background:#263227}
    #combat-information tbody th{color:#d8ddce}
    #combat-information .combat-comparison-table{table-layout:fixed}
    #combat-information .combat-comparison-table th:first-child{width:25%}
    #combat-information .combat-comparison-table td:last-child{color:#ecd4a5}
    #combat-information .combat-table-scroll{overflow-x:auto}
    #combat-information .combat-dps-table{min-width:430px}
    #combat-information .combat-dps-table td:nth-last-child(-n+2){text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    #combat-information .combat-dps-table tbody tr:nth-child(even){background:#ccd8b908}
    #combat-stun-gauge{position:absolute;left:50%;top:50%;width:202px;height:202px;transform:translate(-50%,-50%);pointer-events:none;z-index:2}
    #combat-stun-gauge[hidden],#combat-stun-gauge [hidden]{display:none}
    #combat-stun-gauge svg{width:100%;height:100%;overflow:visible}
    .combat-stun-tick{fill:none;stroke:#56baff;color:#258dff;stroke-width:10.5;stroke-linecap:butt;filter:drop-shadow(0 0 2px currentColor) drop-shadow(0 0 5px currentColor)}
    .combat-stun-tick.elapsed{opacity:.15;filter:none}
    .combat-stun-copy{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#a5dbff;font-size:22px;font-weight:500;letter-spacing:4px;line-height:1.2;text-align:center;text-shadow:0 1px 4px #000,0 0 12px #000}
    @media(max-width:600px){#combat-stun-gauge{width:176px;height:176px}.combat-stun-copy{font-size:19px}}
    @media(max-width:1100px),(max-height:540px){#combat-information{position:static;width:100%;max-height:none;margin:24px 0;padding:16px}#combat-information .combat-information-header{position:static}}
  `;
  if (documentAdapter.head) {
    documentAdapter.head.append(styles);
  } else {
    information.after(styles);
  }
  let lastElapsed = -1;
  function update(world, active, parryCueVisible = false) {
    const remaining = Math.max(0, Math.min(STUN_DURATION_SECONDS, world.player.stunRemaining || 0));
    stunGauge.hidden = !active || remaining <= 0 || world.player.hp <= 0 || world.finished;
    stunCopy.hidden = parryCueVisible;
    stunGauge.setAttribute('aria-valuenow', remaining.toFixed(2));
    stunGauge.setAttribute('aria-valuetext', `スタン残り${ remaining.toFixed(1) }秒`);
    const elapsed = Math.max(0, Math.ceil((1 - remaining / STUN_DURATION_SECONDS) * stunSegments.length - 0.5));
    if (elapsed !== lastElapsed) {
      for (let i = 0; i < stunSegments.length; i++) {
        stunSegments[i].setAttribute('class', `combat-stun-tick${ i < elapsed ? ' elapsed' : '' }`);
      }
      lastElapsed = elapsed;
    }
  }
  return { information, styles, dpsButton, stunGauge, setDpsOpen, update };
}
