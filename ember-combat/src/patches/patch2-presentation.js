import { WEAPONS } from '../data/weapons.js';
import { WAVE_DIFFICULTIES } from '../data/waves.js';
import {
  NAMED_WEAPON_IDS,
  STUN_DURATION_SECONDS
} from './patch2-rules.js';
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

export function createPatch2Presentation(documentAdapter, normalButtons, onSelectTestWave) {
  const panel = documentAdapter.createElement('section');
  panel.id = 'patch2-wave-panel';
  const description = documentAdapter.createElement('p');
  description.id = 'patch2-wave-description';
  description.textContent = 'ネームド武器スタミナ消費2倍とスタン状態あり(テスト用)';
  description.style.cssText = 'margin:16px 0 0;font-size:10px;color:#e5c59c;line-height:1.8';
  const group = documentAdapter.createElement('div');
  group.className = 'wave-buttons';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', description.id);
  const testButtons = normalButtons.map(normal => {
    const difficulty = normal.dataset.waveDifficulty;
    const button = documentAdapter.createElement('button');
    button.type = 'button';
    button.id = `patch2-wave-${ difficulty }`;
    button.dataset.patch2WaveDifficulty = difficulty;
    button.setAttribute('aria-describedby', description.id);
    button.textContent = `ウェーブ ${ WAVE_DIFFICULTIES[difficulty].label }`;
    const detail = documentAdapter.createElement('small');
    detail.textContent = 'ネームド武器スタミナ消費2倍';
    button.append(detail);
    button.onclick = () => onSelectTestWave(normal);
    group.append(button);
    return button;
  });
  panel.append(description, group);
  documentAdapter.getElementById('wave-description').after(panel);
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
  information.id = 'patch2-information';
  information.setAttribute('aria-labelledby', 'patch2-information-title');
  const infoHeader = createTextElement('div');
  infoHeader.className = 'patch2-information-header';
  const infoTitle = createTextElement('h2', 'Patch2の仕様差分');
  infoTitle.id = 'patch2-information-title';
  const loaded = createTextElement('span', '読み込み済み');
  loaded.className = 'patch2-loaded';
  const dpsButton = createTextElement('button', 'DPS表20261029');
  dpsButton.id = 'patch2-dps-button';
  dpsButton.type = 'button';
  dpsButton.setAttribute('aria-expanded', 'false');
  dpsButton.setAttribute('aria-controls', 'patch2-dps-report');
  infoHeader.append(infoTitle, loaded, dpsButton);
  const activation = createTextElement('p', '下の比較は「ネームド武器スタミナ消費2倍とスタン状態あり(テスト用)」から開始した回に適用。通常の開始ボタンではPatch2なしの仕様で遊べます。');
  activation.className = 'patch2-information-note';
  const dpsReport = createTextElement('section');
  dpsReport.id = 'patch2-dps-report';
  dpsReport.hidden = true;
  dpsReport.setAttribute('aria-labelledby', dpsButton.id);
  const conditions = createTextElement('p', '2026/10/29時点・相手の防御力103。片手／武器Lv1／バフなし／スタミナ無制限／全段命中／100秒間最速反復。ヒットストップを含み、長押しの入力待ち・出血・致命・カウンター追加ダメージは除外。DPS＝100秒合計÷100。');
  conditions.id = 'patch2-dps-conditions';
  conditions.className = 'patch2-information-note';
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
  const dpsTable = createDataTable(['区分', '武器', '操作', '100秒合計', 'DPS'], dpsRows, 'patch2-dps-table');
  dpsTable.setAttribute('aria-describedby', conditions.id);
  const dpsScroll = createTextElement('div');
  dpsScroll.className = 'patch2-table-scroll';
  dpsScroll.append(dpsTable);
  const reportNotes = createTextElement('p', '黒騎士の剣R1は各段の攻撃力1/2を反映。レイピアの長押しは短押しと同じ技です。スタミナ無制限の比較のため、スタンによる停止時間は含みません。');
  reportNotes.className = 'patch2-information-note';
  dpsReport.append(conditions, dpsScroll, reportNotes);
  const comparison = createDataTable(['項目', 'Patch2なし', 'Patch2'], [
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
    ['スタンの再発動', 'このスタン仕様なし', 'スタン中にSTが減っても延長・タイマー初期化なし。STが20%を超えるまで再発動しない']
  ], 'patch2-comparison-table');
  const comparisonTitle = createTextElement('h3', '通常ルールとの比較');
  const targets = createTextElement('p', '対象7武器：' + [...NAMED_WEAPON_IDS].map(id => WEAPONS[id].label).join('／'));
  targets.className = 'patch2-information-note';
  const common = createTextElement('p', '共通：対象7武器の攻撃モーションは4倍速。敵の攻撃速度・攻撃力は変更なし。Patch2はリトライでも維持され、通常の開始ボタンやタイトルへの帰還で解除されます。');
  common.className = 'patch2-information-note';
  information.append(infoHeader, activation, dpsReport, comparisonTitle, comparison, targets, common);
  const stunGauge = createTextElement('div');
  stunGauge.id = 'patch2-stun-gauge';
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
    segment.setAttribute('class', 'patch2-stun-tick');
    stunSvg.append(segment);
    return segment;
  });
  const stunCopy = createTextElement('div');
  stunCopy.className = 'patch2-stun-copy';
  stunCopy.setAttribute('aria-hidden', 'true');
  stunCopy.append(createTextElement('span', 'パリィ'), createTextElement('span', '可能'));
  stunGauge.append(stunSvg, stunCopy);
  documentAdapter.getElementById('hud')?.append(stunGauge);
  const infoAnchor = documentAdapter.getElementById('test-mode-button');
  if (infoAnchor) {
    infoAnchor.before(information);
  } else {
    panel.after(information);
  }
  function setDpsOpen(open) {
    dpsReport.hidden = !open;
    dpsButton.setAttribute('aria-expanded', String(open));
    dpsButton.textContent = open ? 'DPS表20261029を閉じる' : 'DPS表20261029';
  }
  dpsButton.onclick = () => setDpsOpen(dpsReport.hidden);
  const styles = createTextElement('style');
  styles.id = 'patch2-information-style';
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
  if (documentAdapter.head) {
    documentAdapter.head.append(styles);
  } else {
    panel.after(styles);
  }
  return {
    panel,
    information,
    styles,
    testButtons,
    dpsButton,
    stunGauge,
    stunCopy,
    stunSegments,
    setDpsOpen
  };
}
