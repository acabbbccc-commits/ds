import { CombatWorld } from '../combat/world.js';
const ARCHER = 'silverGreatbow';

function createTitleWorld(world) {
  const preview = new CombatWorld({
    ...world.options,
    combo: false,
    mode: 'normal',
    encounter: ARCHER
  });
  Object.assign(preview.player, {
    x: 0,
    z: 4.6,
    angle: 0.75
  });
  Object.assign(preview.enemies[0], {
    x: 2.05,
    z: 3.6,
    angle: -0.85
  });
  return preview;
}

function createTitlePreview(context, documentAdapter, state) {
  if (!context?.start || !context.settings || !context.scene) return null;
  const title = documentAdapter?.getElementById?.('title-screen');
  const startButtons = title?.querySelector('.start-buttons');
  if (!startButtons) return null;

  const card = documentAdapter.createElement('aside');
  card.id = 'title-preview';
  card.setAttribute('aria-label', 'スタート画面の遠距離パリィ表示テスト');
  const eyebrow = documentAdapter.createElement('span');
  eyebrow.className = 'preview-eyebrow';
  eyebrow.textContent = 'RANGED PARRY PREVIEW';
  const matchup = documentAdapter.createElement('div');
  matchup.className = 'preview-matchup';
  const playerName = documentAdapter.createElement('span');
  playerName.textContent = 'PLAYER';
  const vs = documentAdapter.createElement('span');
  vs.textContent = 'VS';
  const archerName = documentAdapter.createElement('span');
  archerName.textContent = 'ARCHER';
  matchup.append(playerName, vs, archerName);
  const description = documentAdapter.createElement('p');
  description.textContent = 'プレイヤーと大弓の銀騎士';
  card.append(eyebrow, matchup, description);
  title.append(card);

  const button = documentAdapter.createElement('button');
  button.id = 'ranged-test-button';
  button.type = 'button';
  button.setAttribute('aria-label', '遠距離ゲージ表示テストを開始');
  const icon = documentAdapter.createElement('span');
  icon.textContent = '↗';
  const copy = documentAdapter.createElement('span');
  copy.className = 'test-copy';
  const label = documentAdapter.createElement('span');
  label.textContent = '遠距離ゲージ表示テスト';
  const detail = documentAdapter.createElement('small');
  detail.textContent = '弓兵と1対1 · オレンジで R / LT';
  copy.append(label, detail);
  const arrow = documentAdapter.createElement('span');
  arrow.textContent = '›';
  button.append(icon, copy, arrow);
  button.addEventListener('click', () => {
    if (context.mode !== 'title') return;
    const { settings, world, scene } = context;
    const { encounter, shield } = settings;
    Object.assign(settings, { encounter: ARCHER, shield: 'kite' });
    try {
      context.start();
    } finally {
      Object.assign(settings, { encounter, shield });
    }
    const archer = world.enemies[0];
    if (archer?.type !== ARCHER) return;
    state.testPlayer = world.player;
    Object.assign(archer, { z: -1.8, angle: 0, brain: 0.2 });
    world.lock = archer;
    scene.cameraRig?.reset(world);
  });
  startButtons.after(button);
  const navigation = context.enemyPreview?.buttons;
  navigation?.push(button);

}

export class RangedParryPreview {
  constructor(context, documentAdapter = document) {
    this.context = context;
    this.preview = null;
    this.player = null;
    createTitlePreview(context, documentAdapter, context.hud.rangedParry);
  }
  update(title) {
    const { world, scene } = this.context;
    if (title && (scene.world !== this.preview || this.player !== world.player)) {
      this.player = world.player;
      this.preview = createTitleWorld(world);
      scene.bind(this.preview);
    } else if (!title && scene.world === this.preview) {
      scene.bind(world);
    }
  }
}
