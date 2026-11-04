import { CombatWorld } from './src/combat/world.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { SIMULATION_STEP_SECONDS } from './src/core/simulation.js';
import { PARRY, SHIELDS } from './src/data/combat.js';

const PATCH_KEY = Symbol.for('ember-combat.patch3.ranged-parry');
const MAX_STAGES = 10;
const STAMINA_MULTIPLIER = 1.1;
const MAX_STAMINA_BONUS = STAMINA_MULTIPLIER ** MAX_STAGES - 1;
const INVULNERABILITY_SECONDS = 3;
const CUE_SECONDS = 0.9;
const ARCHER = 'silverGreatbow';

function resolveContext(worldOrContext, hud) {
  const context = worldOrContext?.world ? worldOrContext : null;
  return {
    host: context,
    world: context?.world || worldOrContext,
    hud: hud || context?.hud,
    document: context?.document || globalThis.document
  };
}

function createGauge(documentAdapter, hud) {
  if (!documentAdapter?.createElement) return null;
  const root = documentAdapter.getElementById?.('hud') || hud?.el;
  if (!root?.append) return null;

  const style = documentAdapter.createElement('style');
  style.id = 'patch3-ranged-parry-style';
  style.textContent = `
    #patch3-ranged-parry{position:absolute;left:50%;bottom:74px;transform:translateX(-50%);width:min(252px,calc(100vw - 32px));padding:8px 11px 9px;border:1px solid #a6b68a66;background:linear-gradient(110deg,#101810df,#20251adb);box-shadow:0 3px 14px #0009;color:#e1e6d3;pointer-events:none;z-index:4;font:9px/1.3 Arial,sans-serif;letter-spacing:.7px;text-shadow:0 1px 3px #000}
    #patch3-ranged-parry[hidden],#patch3-ranged-parry [hidden]{display:none}
    #patch3-ranged-parry .patch3-heading{display:flex;justify-content:space-between;gap:12px;margin-bottom:6px;color:#d8f0b4}
    #patch3-ranged-parry .patch3-invulnerability{height:3px;background:#080c09;border:1px solid #65715d88;overflow:hidden}
    #patch3-ranged-parry .patch3-invulnerability i{display:block;width:0;height:100%;background:linear-gradient(90deg,#d5e99c,#8ecb72);box-shadow:0 0 7px #a4e17c;transition:width 70ms linear}
    .bar.stamina.patch3-stamina-expanded{
      --patch3-stamina-gutter:124px;
      width:calc(78% + min(${ 78 * MAX_STAMINA_BONUS }%, max(0px, 100vw - var(--patch3-stamina-gutter) - 78%)) * var(--patch3-stamina-progress));
    }
    .patch3-stamina-segments{position:absolute;inset:1px;pointer-events:none}
    .patch3-stamina-segments i{position:absolute;inset-block:0;border-left:2px solid #1a2816;background:#d9f18b33}
    .patch3-stamina-count{color:#d8f0b4;font-size:9px;font-variant-numeric:tabular-nums}
    @media(max-width:600px){.bar.stamina.patch3-stamina-expanded{--patch3-stamina-gutter:176px}}
    @media(max-width:600px){#patch3-ranged-parry{bottom:70px;width:min(222px,calc(100vw - 24px));padding:7px 9px}}
    body.boss-battle #patch3-ranged-parry{bottom:154px}
    @media(max-width:700px){body.boss-battle #patch3-ranged-parry{bottom:178px}}
    #patch3-title-preview{position:absolute;right:7%;top:19%;z-index:3;width:min(285px,28vw);padding:14px 17px;border-left:2px solid #c8a26f;background:linear-gradient(110deg,#101713bb,#10171344);color:#e1e6d3;pointer-events:none;text-shadow:0 2px 5px #000;font:10px/1.6 Arial,sans-serif;letter-spacing:1px}
    #patch3-title-preview .patch3-preview-eyebrow{display:block;color:#cfad7a;font-size:8px;letter-spacing:2px}
    #patch3-title-preview .patch3-preview-matchup{display:flex;align-items:center;justify-content:space-between;gap:9px;margin-top:5px;font:18px Georgia,serif;letter-spacing:1px}
    #patch3-title-preview .patch3-preview-matchup span:nth-child(2){color:#d4b887;font-size:14px}
    #patch3-title-preview p{margin:6px 0 0;color:#b8c1b1;font-size:9px;letter-spacing:.4px}
    #title-screen:has(#patch3-title-preview) #cutscene-choices{position:static;width:100%;max-height:none;margin:24px 0}
    #patch3-ranged-test-button{display:flex;align-items:center;gap:11px;width:100%;margin-top:10px;padding:12px 13px;border:1px solid #c39e6c88;background:#b18b5714;color:#e4c18e;text-align:left;font:10px Arial,sans-serif;letter-spacing:.8px;cursor:pointer}
    #patch3-ranged-test-button:hover{background:#c39e6c2e;border-color:#d4b989}
    #patch3-ranged-test-button:focus-visible{outline:2px solid #e7b77f;outline-offset:4px}
    #patch3-ranged-test-button .patch3-test-copy{display:flex;flex-direction:column;gap:3px;flex:1}
    #patch3-ranged-test-button small{color:#92a187;font-size:7px;letter-spacing:1.2px}
    @media(max-width:800px){#patch3-title-preview{top:auto;right:5%;bottom:118px;width:min(225px,42vw);padding:9px 12px}#patch3-title-preview .patch3-preview-matchup{font-size:14px}#patch3-title-preview p{font-size:8px}}
    @media(max-width:560px){#patch3-title-preview{right:4%;bottom:108px;width:43vw}#patch3-title-preview p{display:none}#patch3-ranged-test-button{padding:10px;font-size:9px}}
  `;

  const gauge = documentAdapter.createElement('div');
  gauge.id = 'patch3-ranged-parry';
  gauge.hidden = true;
  gauge.setAttribute('aria-label', '遠距離パリィ後の無敵時間');

  const heading = documentAdapter.createElement('div');
  heading.className = 'patch3-heading';
  const title = documentAdapter.createElement('span');
  title.textContent = '遠距離パリィ';
  const invulnerabilityMeter = documentAdapter.createElement('div');
  invulnerabilityMeter.className = 'patch3-invulnerability';
  invulnerabilityMeter.setAttribute('role', 'meter');
  invulnerabilityMeter.setAttribute('aria-label', '遠距離パリィ後の無敵時間');
  invulnerabilityMeter.setAttribute('aria-valuemin', '0');
  invulnerabilityMeter.setAttribute('aria-valuemax', String(INVULNERABILITY_SECONDS));
  const invulnerabilityFill = documentAdapter.createElement('i');
  invulnerabilityMeter.append(invulnerabilityFill);
  const invulnerabilityLabel = documentAdapter.createElement('span');
  invulnerabilityLabel.textContent = '無敵時間 0.0秒';
  heading.append(title, invulnerabilityLabel);

  gauge.append(heading, invulnerabilityMeter);
  root.append(gauge);
  (documentAdapter.head || root).append(style);

  return {
    gauge,
    invulnerabilityMeter,
    invulnerabilityFill,
    invulnerabilityLabel,
    style
  };
}

function removeGauge(gauge) {
  gauge?.gauge?.remove?.();
  gauge?.style?.remove?.();
}

function createStaminaDisplay(documentAdapter) {
  const bar = documentAdapter?.getElementById?.('stamina-fill')?.parentElement;
  const meta = bar?.nextElementSibling;
  if (!meta?.classList.contains('vital-meta')) return null;
  const segments = documentAdapter.createElement('span');
  segments.className = 'patch3-stamina-segments';
  segments.setAttribute('aria-hidden', 'true');
  const count = documentAdapter.createElement('span');
  count.className = 'patch3-stamina-count';
  const stance = documentAdapter.getElementById('stance-label');
  meta.insertBefore(count, stance);
  bar.append(segments);
  let displayedStages;

  return {
    update(stages) {
      if (displayedStages === stages) return;
      displayedStages = stages;
      const multiplier = STAMINA_MULTIPLIER ** stages;
      const progress = (multiplier - 1) / MAX_STAMINA_BONUS;
      bar.classList.toggle('patch3-stamina-expanded', stages > 0);
      bar.style.setProperty('--patch3-stamina-progress', String(progress));
      count.hidden = stages === 0;
      count.textContent = `ST +${ stages }段`;
      count.setAttribute('aria-label', `ST最大値 ${ stages }段階強化`);
      const additions = Array.from({ length: stages }, (_, index) => {
        const segment = documentAdapter.createElement('i');
        segment.style.left = `${ STAMINA_MULTIPLIER ** index / multiplier * 100 }%`;
        segment.style.right = `${ (1 - STAMINA_MULTIPLIER ** (index + 1) / multiplier) * 100 }%`;
        return segment;
      });
      segments.replaceChildren(...additions);
    },
    remove() {
      bar.classList.remove('patch3-stamina-expanded');
      bar.style.removeProperty('--patch3-stamina-progress');
      segments.remove();
      count.remove();
    }
  };
}

function isWitchRangedAttack(attacker, data) {
  return attacker?.isFinalBoss && data?.kind === 'magic' && data?.damageType === 'magic';
}

function rangedParryIsOpen(world, attacker, target, data, critical) {
  const witchRangedAttack = isWitchRangedAttack(attacker, data);
  return !critical && !world.finished && target === world.player && target?.player === true && target.hp > 0 &&
    attacker?.player === false && (Boolean(data?.projectile) || witchRangedAttack) &&
    target.state === 'parry' && target.time >= PARRY.start && target.time < PARRY.end;
}

function performRangedParry(world, state) {
  const player = world.player;
  world.staminaState?.observe();
  state.stages = Math.min(MAX_STAGES, state.stages + 1);
  player.maxStamina = state.baseMaxStamina * STAMINA_MULTIPLIER ** state.stages;
  player.stamina = player.maxStamina;
  world.staminaState?.observe();

  state.invulnerableUntil = world.clock + INVULNERABILITY_SECONDS;

  world.emit('parry', player, { ranged: true });
  world.emit('motionConfirmed', player, {
    motion: 'parry',
    result: '遠距離パリィ成功'
  });
  world.hitstop = Math.max(world.hitstop || 0, 0.065);
  world.say?.('遠距離パリィ成功');
  return true;
}

function impactSeconds(player, x, z, vx, vz, radius) {
  const dx = player.x - x;
  const dz = player.z - z;
  const gapSquared = dx * dx + dz * dz - radius * radius;
  if (gapSquared < 0) return 0;
  const speedSquared = vx * vx + vz * vz;
  const toward = dx * vx + dz * vz;
  const discriminant = toward * toward - speedSquared * gapSquared;
  if (speedSquared === 0 || toward <= 0 || discriminant <= 0) return Infinity;
  return (toward - Math.sqrt(discriminant)) / speedSquared;
}

function arrowImpact(world) {
  const player = world.player;
  let soonest = Infinity;
  for (const projectile of world.projectiles || []) {
    if (projectile.owner?.player !== false ||
      projectile.y <= player.y + 0.12 || projectile.y >= player.y + 1.95) continue;
    const impact = impactSeconds(player, projectile.x, projectile.z, projectile.vx, projectile.vz, 0.38);
    if (impact <= projectile.life - projectile.age) soonest = Math.min(soonest, impact);
  }
  return soonest;
}

function magicImpact(world, scene, samples) {
  if (!world.bossMode) return Infinity;
  const root = scene?.scene?.getObjectByName('boss-magic');
  if (!root) return Infinity;
  const player = world.player;
  let soonest = Infinity;
  for (const mesh of root.children) {
    const { x, y, z } = mesh.position;
    const [core, tail, glow] = mesh.children;
    const bolt = y === 1 && mesh.isGroup && mesh.children.length === 3 && core?.isMesh &&
      tail?.isMesh && tail.position.z === -0.48 && glow?.isSprite;
    const lightning = y === 0.045 && mesh.children.length === 6 && core?.scale.x === 1.05;
    if (!bolt && !lightning) continue;
    const clock = world.clock;
    let sample = samples.get(mesh);
    if (!sample) {
      sample = { x, z, clock, firstSeen: clock, vx: 0, vz: 0 };
      samples.set(mesh, sample);
    } else if (clock > sample.clock) {
      const elapsed = clock - sample.clock;
      Object.assign(sample, { x, z, clock, vx: (x - sample.x) / elapsed, vz: (z - sample.z) / elapsed });
    }
    if (Math.abs(player.y) >= 0.9) continue;
    if (bolt && (sample.vx || sample.vz)) {
      const radius = core.scale.x === 0.24 ? 0.57 : core.scale.x === 0.15 ? 0.52 : 0.55;
      soonest = Math.min(soonest, impactSeconds(player, x, z, sample.vx, sample.vz, radius));
    } else if (lightning && Math.hypot(x - player.x, z - player.z) < 1.37) {
      soonest = Math.min(soonest, Math.max(0, sample.firstSeen + 0.9 - SIMULATION_STEP_SECONDS - clock));
    }
  }
  return soonest;
}

function rangedParryCue(world, scene, samples) {
  const player = world.player;
  if (player.twoHand || !player.hasShield || SHIELDS[player.shield]?.noParry) return null;
  const remaining = Math.min(arrowImpact(world), magicImpact(world, scene, samples));
  if (remaining > CUE_SECONDS) return null;
  const step = SIMULATION_STEP_SECONDS;
  const contactTime = (Math.floor(remaining / step) + 1) * step;
  return {
    remaining,
    progress: 1 - remaining / CUE_SECONDS,
    orangeStart: 1 - (PARRY.end - step) / CUE_SECONDS,
    orangeEnd: 1 - (PARRY.start - step) / CUE_SECONDS,
    phase: contactTime >= PARRY.end ? 'wait' : contactTime < PARRY.start ? 'danger' : 'ready',
    canInput: world.available(player)
  };
}

function updateGauge(gauge, world, state, visible) {
  if (!gauge) return;
  const remaining = Math.max(0, Math.min(INVULNERABILITY_SECONDS, state.invulnerableUntil - world.clock));
  const invulnerable = visible && remaining > 0;
  gauge.gauge.hidden = !invulnerable;
  gauge.gauge.dataset.invulnerable = String(invulnerable);
  if (!invulnerable) return;
  gauge.invulnerabilityFill.style.width = `${ remaining / INVULNERABILITY_SECONDS * 100 }%`;
  gauge.invulnerabilityMeter.setAttribute('aria-valuenow', remaining.toFixed(2));
  gauge.invulnerabilityMeter.setAttribute('aria-valuetext', `無敵時間 残り${ remaining.toFixed(1) }秒`);
  gauge.invulnerabilityLabel.textContent = `無敵時間 ${ remaining.toFixed(1) }秒`;
}

function createTitleWorld(world) {
  const preview = new CombatWorld({
    ...world.options,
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
  card.id = 'patch3-title-preview';
  card.setAttribute('aria-label', 'スタート画面の遠距離パリィ表示テスト');
  const eyebrow = documentAdapter.createElement('span');
  eyebrow.className = 'patch3-preview-eyebrow';
  eyebrow.textContent = 'RANGED PARRY PREVIEW';
  const matchup = documentAdapter.createElement('div');
  matchup.className = 'patch3-preview-matchup';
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
  button.id = 'patch3-ranged-test-button';
  button.type = 'button';
  button.setAttribute('aria-label', '遠距離ゲージ表示テストを開始');
  const icon = documentAdapter.createElement('span');
  icon.textContent = '↗';
  const copy = documentAdapter.createElement('span');
  copy.className = 'patch3-test-copy';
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

  return () => {
    const index = navigation?.indexOf(button) ?? -1;
    if (index >= 0) navigation.splice(index, 1);
    card.remove();
    button.remove();
  };
}

export function installPatch3(worldOrContext = globalThis.window?.__ember, hud, options = {}) {
  const context = resolveContext(worldOrContext, hud);
  const world = context.world;
  const activeHud = context.hud;
  const documentAdapter = options.document || context.document;
  if (!world || !activeHud) {
    throw new TypeError('patch3 requires a CombatWorld and HUD instance');
  }
  if (world[PATCH_KEY]) return world[PATCH_KEY];

  const state = {
    stages: 0,
    baseMaxStamina: world.player.maxStamina,
    invulnerableUntil: 0,
    magicSamples: new WeakMap(),
    testPlayer: null
  };
  const gauge = createGauge(documentAdapter, activeHud);
  const staminaDisplay = createStaminaDisplay(documentAdapter);
  staminaDisplay?.update(0);
  const removeTitle = createTitlePreview(context.host, documentAdapter, state);
  const scene = context.host?.scene;
  let preview;
  let previewPlayer;
  const removeLayers = [
    installMethodLayer(world, 'hit', next => function (attacker, target, data, critical = false) {
      if (rangedParryIsOpen(this, attacker, target, data, critical)) {
        return performRangedParry(this, state);
      }
      return next.call(this, attacker, target, data, critical);
    }),
    installMethodLayer(world, 'invulnerable', next => function (combatant, parryAttacker) {
      const witchMelee = parryAttacker?.isFinalBoss && parryAttacker.data?.kind === 'magicMelee';
      const rangedProtection = combatant === this.player && this.clock < state.invulnerableUntil && combatant.hp > 0;
      return rangedProtection && !witchMelee || next.call(this, combatant, parryAttacker);
    }),
    installMethodLayer(world, 'reset', next => function (...args) {
      const result = next.apply(this, args);
      state.stages = 0;
      staminaDisplay?.update(0);
      state.baseMaxStamina = this.player.maxStamina;
      state.invulnerableUntil = 0;
      state.magicSamples = new WeakMap();
      state.testPlayer = null;
      return result;
    }),
    installMethodLayer(world, 'equip', next => function (combatant, changes) {
      if (combatant !== this.player || !changes.armorSet || !state.stages) {
        return next.call(this, combatant, changes);
      }
      const stamina = combatant.stamina;
      combatant.maxStamina = state.baseMaxStamina;
      try {
        const equipped = next.call(this, combatant, changes);
        if (equipped) state.baseMaxStamina = combatant.maxStamina;
        return equipped;
      } finally {
        combatant.maxStamina = state.baseMaxStamina * STAMINA_MULTIPLIER ** state.stages;
        combatant.stamina = Math.min(stamina, combatant.maxStamina);
      }
    }),
    installMethodLayer(activeHud, 'update', next => function (deltaTime, current, renderScene, active = true, rangedCue = null) {
      if (current !== world) return next.call(this, deltaTime, current, renderScene, active, rangedCue);
      const visible = active && world.player.hp > 0 && !world.finished &&
        world.enemyDrill?.mode !== 'preview' && world.knightDrill?.mode !== 'preview';
      const timingEnabled = state.testPlayer === world.player || this.parryGauge?.options?.parryGauge !== false;
      const cue = visible && timingEnabled ? rangedParryCue(world, renderScene, state.magicSamples) : null;
      const result = next.call(this, deltaTime, current, renderScene, active, cue);
      staminaDisplay?.update(state.stages);
      updateGauge(gauge, world, state, visible);
      return result;
    })
  ];
  if (removeTitle) {
    removeLayers.push(installMethodLayer(scene, 'update', next => function (dt, clock, input, title) {
      if (title && (this.world !== preview || previewPlayer !== world.player)) {
        previewPlayer = world.player;
        preview = createTitleWorld(world);
        this.bind(preview);
      } else if (!title && this.world === preview) {
        this.bind(world);
      }
      return next.call(this, dt, clock, input, title);
    }));
  }

  const patch = {
    get stages() {
      return state.stages;
    },
    get invulnerableUntil() {
      return state.invulnerableUntil;
    },
    uninstall() {
      if (world[PATCH_KEY] !== patch) return;
      for (const remove of removeLayers.reverse()) remove();
      removeTitle?.();
      if (preview && scene.world === preview) scene.bind(world);
      world.player.maxStamina = state.baseMaxStamina;
      world.player.stamina = Math.min(world.player.stamina, world.player.maxStamina);
      removeGauge(gauge);
      staminaDisplay?.remove();
      delete world[PATCH_KEY];
      if (globalThis.window?.__emberPatch3 === patch) delete globalThis.window.__emberPatch3;
    }
  };
  world[PATCH_KEY] = patch;
  return patch;
}

export function uninstallPatch3(worldOrContext = globalThis.window?.__ember) {
  const { world } = resolveContext(worldOrContext);
  const patch = world?.[PATCH_KEY];
  if (!patch) return false;
  patch.uninstall();
  return true;
}

export const patch3 = globalThis.window?.__ember
  ? installPatch3(globalThis.window.__ember)
  : null;

if (patch3 && globalThis.window) {
  globalThis.window.__emberPatch3 = patch3;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => patch3?.uninstall());
}

export default patch3;
