import * as THREE from 'three';
import { createPatch7LootPresentation } from './patch7.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { distance } from './src/core/math.js';
import { BOSS_PATTERNS } from './src/data/witch.js';
import { MagicEffects } from './src/render/magic-effects.js';
import { PATCH8_LINK_PARTS } from './src/data/patch8-link-parts.js';
import { PATCH8_GROUND_PARTS } from './src/data/patch8-ground-parts.js';
import { COMBO_BUTTONS } from './src/data/combo.js';
import { comboButtonLabel, createComboGauge } from './src/ui/combo-gauge.js';

const EPSILON = 1e-8;
const STAGES = 3;
const RHYTHMS = {
  longShortShort: [0.5, 0.25, 0.25],
  shortLongShort: [0.25, 0.5, 0.25],
  shortShortLong: [0.25, 0.25, 0.5]
};
const RHYTHM_IDS = Object.keys(RHYTHMS);
const BASIC_RHYTHM = [1];
const STAGE_SECONDS = 1.5;
const PREVIEW = 4.5;
const INPUT_SECONDS = STAGES * STAGE_SECONDS;
const INPUT_END = PREVIEW + INPUT_SECONDS;
const DEMONSTRATION_START = 0.1;
const DEMONSTRATION_SCALE = (PREVIEW - DEMONSTRATION_START) / INPUT_SECONDS;
const CAPACITY = 4;
const POISON_INTERVAL = 0.2;
const POISON_TICKS = 100;
const POISON_LIMIT = 12;
const DROP_COLOR = '#c6a7ff';
const FIRE_DROP_COLOR = '#ff9956';
const LANCE = { ...BOSS_PATTERNS.find(pattern => pattern.id === 'lance'), color: 0x83ff81 };
const MARK_LABELS = { blaze: '炎印', venom: '毒印', execution: '破印', rhythm: '拍印' };
const MARK_LIFETIME = 8;
const ACTIVE_FIELD_LIMIT = 18;

export const PATCH8_EFFECTS = Object.freeze({
  repeat_next: {
    name: '2連', cost: 2, trigger: 'repeat', count: 2,
    description: '自段と直後の段が成功すると、直後のパーツ効果を2回発動する。'
  },
  magic_a_twice: {
    name: '魔法A 双発', cost: 1, trigger: 'after',
    description: '武器攻撃力の35%の毒魔槍を2発放つ。有効命中ごとに毒を1スタック付ける。',
    apply: (combat, stage, count) => combat.launchLances(stage, count * 2, 0.35)
  },
  poison_double: {
    name: '毒増幅', cost: 1, trigger: 'modifier', multiplier: 2,
    description: 'そのコンボのパーツが付ける毒スタック数を2倍にする。'
  },
  poison_strike: {
    name: '毒牙', cost: 1, trigger: 'hit',
    description: '自段の基本攻撃が主対象に命中すると、毒を1スタック付ける。',
    apply: (combat, stage, count) => combat.applyPoison(stage.target, count * stage.patch8.poisonMultiplier)
  },
  followup: {
    name: '追撃', cost: 1, trigger: 'hit',
    description: '主対象への命中時に武器攻撃力の50%で1回追撃する。',
    apply: (combat, stage, count) => combat.extraAttack(stage, stage.target, count, 0.5, 'followup')
  },
  shockwave: {
    name: '衝撃波', cost: 2, trigger: 'hit',
    description: '主対象への命中時に、主対象の周囲3mの他の敵を武器攻撃力の35%で攻撃する。',
    apply: (combat, stage, count) => combat.shockwave(stage, count, 3, 0.35)
  },
  lifesteal: {
    name: '吸命', cost: 1, trigger: 'hit',
    description: '自段の最初の有効命中で、主対象に与えたダメージの25%をHPとして回復する。',
    apply: (_combat, { player }, count, damage) => {
      player.hp = Math.min(player.maxHp, player.hp + Math.round(damage * 0.25 * count));
    }
  },
  stamina_return: {
    name: '息継ぎ', cost: 1, trigger: 'after',
    description: '自段の攻撃後にスタミナを20回復する。',
    apply: (_combat, { player }, count) => {
      player.stamina = Math.min(player.maxStamina, player.stamina + 20 * count);
    }
  },
  guard_charge: {
    name: '備え', cost: 1, trigger: 'after',
    description: '次の直接被ダメージを25%軽減する。未使用分はコンボ終了から8秒で失効する。',
    apply: (combat, stage, count) => combat.addGuard(stage, count, 0.25, 8)
  },
  poise_break: {
    name: '体勢崩し', cost: 1, trigger: 'hit',
    description: '自段が主対象に命中すると、コンボ終了後に対象の体勢値を30削る。',
    apply: (_combat, stage, count) => { stage.patch8.poiseDamage += 30 * count; }
  },
  fire_execute: {
    name: '焼き切り', cost: 1, trigger: 'hit', element: 'fire',
    description: '自段の初回命中後、主対象のHPが35%以下なら、武器攻撃力の100%で炎の追撃を行う。',
    apply: (combat, stage, count) => {
      if (stage.target.hp > stage.target.maxHp * 0.35) return false;
      combat.extraAttack(stage, stage.target, count, 1, 'fire_execute');
    }
  },
  fire_chain: {
    name: '飛び火', cost: 2, trigger: 'hit', element: 'fire',
    description: '自段の初回命中で、3m以内の最も近い別の敵へ火が移る。最大2体に武器攻撃力の50%ずつ。',
    apply: (combat, stage, count) => combat.chainFire(stage, count, 3, 2, 0.5)
  },
  fire_charge: {
    name: '火纏い', cost: 1, trigger: 'after', element: 'fire',
    description: '自段の攻撃後、次の直接攻撃の命中1回のダメージが50%増える。8秒間有効。',
    apply: (combat, _stage, count) => combat.addFireCharge(count, 1.5, 8)
  },
  critical_power: {
    name: '断罪の刃', cost: 2, trigger: 'after',
    description: '自段の攻撃後、次に命中する致命の一撃のダメージが60%増える。',
    apply: (combat, _stage, count) => combat.addCriticalBuff('critical_power', { damageBonus: 0.6 }, count)
  },
  critical_drain: {
    name: '奪命の刻印', cost: 1, trigger: 'after',
    description: '自段の攻撃後、次の致命の一撃で主対象に与えた実ダメージの40%をHPとして回復する。',
    apply: (combat, _stage, count) => combat.addCriticalBuff('critical_drain', { healingRatio: 0.4 }, count)
  },
  critical_stance: {
    name: '処刑態勢', cost: 2, trigger: 'after',
    description: '自段の攻撃後12秒間、致命の一撃のダメージが25%増える。',
    apply: combat => combat.addCriticalBuff('critical_stance', { damageBonus: 0.25 }, 1, 12)
  },
  critical_momentum: {
    name: '戦意の残響', cost: 1, trigger: 'after',
    description: '自段の攻撃後12秒間、致命の一撃が命中するたびにスタミナを30回復する。',
    apply: combat => combat.addCriticalBuff('critical_momentum', { stamina: 30 }, 1, 12)
  },
  ...PATCH8_LINK_PARTS,
  ...PATCH8_GROUND_PARTS
});

function rhythmOf(part) {
  return part ? RHYTHMS[part.rhythmId] : BASIC_RHYTHM;
}

function rhythmText(part) {
  return rhythmOf(part).map(share => `${share * 100}%`).join(' / ');
}

function partButtonText(part) {
  return `${comboButtonLabel(part.button, true)} / ${comboButtonLabel(part.button, false)}`;
}

function chartFor(parts, effectOf) {
  const notes = parts.flatMap((part, stage) => {
    let time = PREVIEW + stage * STAGE_SECONDS;
    const button = part?.button ?? 'light';
    return rhythmOf(part).map((share, section) => {
      const duration = share * STAGE_SECONDS;
      const demonstrationTime = DEMONSTRATION_START + (time - PREVIEW) * DEMONSTRATION_SCALE;
      const note = { stage, section, button, time, duration, demonstrationTime, firstPress: null, result: null };
      time += duration;
      return note;
    });
  });
  return {
    notes, effects: parts.map(effectOf), previewSeconds: PREVIEW, inputSeconds: INPUT_SECONDS,
    elapsed: 0, started: false, activeNote: null, nextDemonstration: 0, nextCue: 0,
    presses: [], results: Array(STAGES).fill(null), ended: false
  };
}

function advanceChart(chart, dt, pressed, attackPressCounts, cue) {
  chart.elapsed = Math.min(INPUT_END, chart.elapsed + dt);
  const time = chart.elapsed + EPSILON;
  chart.started = time >= PREVIEW;
  chart.ended = time >= INPUT_END;
  while (chart.notes[chart.nextDemonstration]?.demonstrationTime <= time) {
    const index = chart.nextDemonstration++;
    cue(chart.notes[index].button, index, true);
  }
  while (chart.notes[chart.nextCue]?.time <= time) {
    const index = chart.nextCue++;
    cue(chart.notes[index].button, index, false);
  }
  for (const note of chart.notes) {
    if (note.result === null && time >= note.time + note.duration) note.result = note.firstPress?.success === true;
  }
  const note = chart.started && !chart.ended ? chart.notes.findLast(entry => entry.time <= time) : null;
  if (note) {
    for (const button of COMBO_BUTTONS) {
      const count = attackPressCounts?.[button] ?? Number(Boolean(pressed?.[button]));
      for (let index = 0; index < count; index++) {
        const success = !note.firstPress && note.button === button;
        const press = { time: chart.elapsed, button, success, index, count };
        note.firstPress ??= press;
        if (!success) {
          note.firstPress.success = false;
          note.result = false;
        }
        chart.presses.push(press);
      }
    }
  }
  chart.activeNote = note;
  for (let stage = 0; stage < STAGES; stage++) {
    const notes = chart.notes.filter(note => note.stage === stage);
    if (notes.every(note => note.result !== null)) chart.results[stage] = notes.every(note => note.result === true);
  }
}

function getEffect(effects, id) {
  const effect = Object.hasOwn(effects, id) ? effects[id] : null;
  return effect?.enabled === false ? null : effect;
}

const WAVE_DROP_GROUPS = Object.freeze({
  blaze: '炎連鎖',
  venom: '毒調合',
  execution: '致命連携',
  rhythm: '戦技連携',
  ground: '床範囲（AoE）',
  legacy: '既存パーツ'
});

const TRAINING_PARTS = [
  { effectId: 'repeat_next', rhythmId: 'longShortShort', button: 'light' },
  { effectId: 'magic_a_twice', rhythmId: 'shortLongShort', button: 'heavy' },
  { effectId: 'poison_double', rhythmId: 'shortShortLong', button: 'light' }
];

function createInventory(progression, options, random) {
  const { retention, grantStarterParts } = options;
  const effects = options.effects ?? PATCH8_EFFECTS;
  const saved = progression?.data.comboParts;
  const excludedWaveDrops = new Set(Array.isArray(saved?.excludedWaveDrops) ?
    saved.excludedWaveDrops.filter(id => typeof id === 'string') : []);
  const items = new Map();
  let migratedInputs = false;
  for (const item of Array.isArray(saved?.items) ? saved.items : []) {
    if (Number.isSafeInteger(item?.id) && item.id > 0 && typeof item.effectId === 'string' && !items.has(item.id)) {
      const rhythmId = Object.hasOwn(RHYTHMS, item.rhythmId) ? item.rhythmId : RHYTHM_IDS[(item.id - 1) % RHYTHM_IDS.length];
      const button = COMBO_BUTTONS.includes(item.button) ? item.button : COMBO_BUTTONS[(item.id - 1) % COMBO_BUTTONS.length];
      migratedInputs ||= rhythmId !== item.rhythmId || button !== item.button;
      items.set(item.id, { id: item.id, effectId: item.effectId, rhythmId, button });
    }
  }
  let nextId = 1;
  for (const id of items.keys()) nextId = Math.max(nextId, id + 1);
  function evictOldItems() {
    if (!retention || items.size <= retention.limit) return [];
    return retention.expiredIds([...items.keys()]).map(id => {
      const item = items.get(id);
      items.delete(id);
      return item;
    });
  }
  const evictedOnLoad = evictOldItems();
  let enabled = saved?.enabled !== false;
  const effectOf = item => getEffect(effects, item?.effectId);
  const dropEffectIds = () => Object.keys(effects).filter(id => effectOf({ effectId: id }) && effects[id].drop !== false);
  const dropGroupOf = id => Object.hasOwn(WAVE_DROP_GROUPS, effects[id].dropGroup) ? effects[id].dropGroup : 'legacy';
  const cost = slots => slots.reduce((total, id) => total + (effectOf(items.get(id))?.cost ?? 0), 0);
  const startingSlots = grantStarterParts && items.size === 0 ? TRAINING_PARTS.map(part => {
    if (!effectOf(part) || items.size >= (retention?.limit ?? STAGES)) return null;
    const id = nextId++;
    items.set(id, { id, ...part });
    return id;
  }) : null;
  const equipped = startingSlots ?? saved?.slots;
  let slots = Array(STAGES).fill(null);
  for (let index = 0; index < slots.length; index++) {
    const id = equipped?.[index];
    if (effectOf(items.get(id)) && !slots.includes(id)) slots[index] = id;
  }
  for (let index = slots.length - 1; cost(slots) > CAPACITY; index--) slots[index] = null;
  function save() {
    if (!progression) return;
    progression.data.comboParts = {
      slots: [...slots], items: [...items.values()], enabled, excludedWaveDrops: [...excludedWaveDrops]
    };
    progression.save();
  }
  function change(next) {
    if (cost(next) > CAPACITY) return false;
    slots = next;
    save();
    return true;
  }
  function setDropExclusions(ids, enabled) {
    if (!ids.length) return false;
    for (const id of ids) {
      if (enabled) excludedWaveDrops.delete(id);
      else excludedWaveDrops.add(id);
    }
    save();
    return true;
  }
  if (startingSlots?.some(Boolean) || saved && (migratedInputs || evictedOnLoad.length || JSON.stringify(saved.slots) !== JSON.stringify(slots))) save();
  return {
    effectOf,
    get items() { return [...items.values()]; },
    get slots() { return [...slots]; },
    get parts() { return slots.map(id => items.get(id) ?? null); },
    get cost() { return cost(slots); },
    get size() { return items.size; },
    get limit() { return retention?.limit; },
    get enabled() { return enabled; },
    setEnabled(value) { enabled = value; save(); },
    get waveDropOptions() {
      return dropEffectIds().map(id => {
        const group = dropGroupOf(id);
        return { id, name: effects[id].name, group, groupName: WAVE_DROP_GROUPS[group], enabled: !excludedWaveDrops.has(id) };
      });
    },
    setWaveDropEnabled(id, value) {
      return dropEffectIds().includes(id) && setDropExclusions([id], value);
    },
    setWaveDropGroupEnabled(group, value) {
      return setDropExclusions(dropEffectIds().filter(id => dropGroupOf(id) === group), value);
    },
    roll(waveMode) {
      const eligible = dropEffectIds().filter(id => !waveMode || !excludedWaveDrops.has(id));
      if (!eligible.length) return null;
      const choose = list => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
      return { id: nextId++, effectId: choose(eligible), rhythmId: choose(RHYTHM_IDS), button: choose(COMBO_BUTTONS) };
    },
    collect(part) {
      if (items.has(part.id)) return [];
      items.set(part.id, part);
      const evicted = evictOldItems();
      if (evicted.length) slots = slots.map(id => items.has(id) ? id : null);
      save();
      return evicted;
    },
    equip(index, id) {
      if (!Number.isInteger(index) || index < 0 || index >= slots.length || id !== null && !effectOf(items.get(id))) return false;
      const next = [...slots];
      const previous = id === null ? -1 : next.indexOf(id);
      if (previous !== -1) next[previous] = next[index];
      next[index] = id;
      return change(next);
    },
    swap(index, other) {
      if (![index, other].every(value => Number.isInteger(value) && value >= 0 && value < slots.length)) return false;
      const next = [...slots];
      [next[index], next[other]] = [next[other], next[index]];
      return change(next);
    }
  };
}

function planEffects(chart) {
  const stages = chart.effects.map((effect, stage) => ({ effect: chart.results[stage] ? effect : null, count: 1 }));
  const activations = [];
  for (const [index, { effect }] of stages.entries()) {
    const next = stages[index + 1];
    if (effect?.trigger === 'repeat' && next?.effect && next.effect.trigger !== 'repeat') {
      next.count = effect.count;
      activations.push({ effect, count: 1 });
    }
  }
  const poisonMultiplier = stages.reduce((total, { effect, count }) => (
    effect?.trigger === 'modifier' ? total * effect.multiplier ** count : total
  ), 1);
  activations.push(...stages.filter(({ effect }) => effect?.trigger === 'modifier'));
  return {
    stages: stages.filter((_, stage) => chart.results[stage]), activations, poisonMultiplier, poiseDamage: 0,
    contacted: new Set(), downed: new WeakSet()
  };
}

function makeLootModel(item) {
  const fire = item.element === 'fire';
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), new THREE.MeshStandardMaterial({
    color: item.rarityColor, metalness: 0.55, roughness: 0.3,
    emissive: fire ? '#df5019' : '#7c4bd6', emissiveIntensity: 0.6
  }));
  mesh.scale.set(1.15, 0.75, 1.15);
  return mesh;
}

export function installPatch8(context, options = {}) {
  if (context.patch8) return context.patch8;
  const { world, scene, input, hud, sound, progression = world.progression } = context;
  const combo = world.comboState;
  const doc = context.document ?? globalThis.document;
  const random = options.random ?? Math.random;
  const inventory = createInventory(progression, options, random);
  const removers = [];
  const drops = new Set();
  const seenDeaths = new Set();
  const poison = new Map();
  const marks = new Map();
  const fields = [];
  const guards = [];
  const fireCharges = [];
  const criticalBuffs = new Map();
  const effectNotices = [];
  const shots = [];
  let extraHit = null;
  let criticalContact = null;
  let poisonKill = null;
  let finishingSession = null;
  let patchedRecovery = false;
  let time = 0;
  let fx = null;
  let installed = true;
  const layer = (target, name, implementation) => {
    if (typeof target?.[name] === 'function') removers.push(installMethodLayer(target, name, implementation));
  };
  const active = () => inventory.enabled && (context.mode === undefined || context.mode === 'play') &&
    !world.equipmentFault && !world.equipmentPaused && !world.npcTeamBattle &&
    world.knightDrill?.mode !== 'preview' && world.enemyDrill?.mode !== 'preview';
  const training = () => world.testDrill || world.knightDrill || world.enemyDrill ||
    ['inputTest', 'blackKnight', 'knight'].includes(world.options?.mode);
  function partsForCombo(inTraining = false) {
    const parts = inventory.parts;
    if ((!options.grantStarterParts && !inTraining) || parts.some(Boolean)) return parts;
    return TRAINING_PARTS.map(part => inventory.effectOf(part) ? part : null);
  }
  const targetAlive = target => !world.finished && target.hp > 0 && target.state !== 'dead' &&
    target.faction !== 'player' && world.enemies.includes(target);
  const canHit = target => targetAlive(target) && !combo.session?.totals.get(target)?.lethal;
  const nearby = (center, radius) => world.enemies.filter(enemy => (
    enemy !== center && canHit(enemy) && distance(center, enemy) <= radius
  )).sort((first, second) => distance(center, first) - distance(center, second));
  const loot = createPatch7LootPresentation(context, {
    createModel: makeLootModel,
    getTerrainHeight: (x, z) => world.ground(x, z),
    popupPosition: { top: 'auto', bottom: '9vh', maxHeight: '65vh' },
    describeItem: item => {
      const effect = inventory.effectOf(item);
      return { name: effect.name, color: item.rarityColor, meta: 'コンボパーツ · 接触で取得',
        stats: [{ label: '入力', value: partButtonText(item) }, { label: 'リズム', value: rhythmText(item) },
          { label: '装備コスト', value: effect.cost }],
        effects: [effect.description] };
    }
  });

  function applyPoison(target, count) {
    if (!canHit(target)) return;
    let stacks = poison.get(target);
    if (!stacks) poison.set(target, stacks = []);
    while (count-- > 0 && stacks.length < POISON_LIMIT) stacks.push({ start: time, ticks: 0 });
  }

  function mark(enemy, group, count = 1) {
    if (!Object.hasOwn(MARK_LABELS, group) || count <= 0 || !canHit(enemy)) return;
    let current = marks.get(enemy);
    if (!current) marks.set(enemy, current = new Map());
    current.set(group, { count: Math.min(3, (current.get(group)?.count ?? 0) + count), expires: time + MARK_LIFETIME });
  }

  function spendMarks(enemy, group, count) {
    const current = marks.get(enemy);
    const entry = current?.get(group);
    if (!entry) return 0;
    const spent = Math.min(entry.count, count);
    entry.count -= spent;
    if (!entry.count) current.delete(group);
    if (!current.size) marks.delete(enemy);
    return spent;
  }

  function advanceMarks() {
    for (const [enemy, entries] of marks) {
      for (const [group, entry] of entries) {
        if (entry.expires <= time + EPSILON) entries.delete(group);
      }
      if (!entries.size || !targetAlive(enemy)) marks.delete(enemy);
    }
  }

  function createFieldVisual(field) {
    if (!scene?.scene) return null;
    const { x, y, z, radius, color } = field;
    const group = new THREE.Group();
    group.name = 'patch8-ground-field';
    const fill = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
    }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.91, radius, 40), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
    }));
    group.rotation.x = -Math.PI / 2;
    group.position.set(x, y + 0.045, z);
    group.add(fill, rim);
    scene.scene.add(group);
    return group;
  }

  function removeField(index) {
    const [field] = fields.splice(index, 1);
    field.visual?.removeFromParent();
    for (const mesh of field.visual?.children ?? []) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }

  function placeFields(session, count, definition) {
    const { player, target } = session;
    const { radius, lifetime, interval, layout, id } = definition;
    const origin = layout === 'player' ? player : target;
    const angle = Math.atan2(target.x - player.x, target.z - player.z);
    const spacing = radius * 1.38;
    const positions = layout === 'fan' ? [[0, 0], [spacing, spacing * 0.45], [-spacing, spacing * 0.45]] :
      layout === 'line' ? [[0, -spacing], [0, 0], [0, spacing]] : [[0, 0]];
    for (let cast = 0; cast < count; cast++) {
      for (const [side, forwardOffset] of positions) {
        const x = Math.max(-11.7, Math.min(11.7, origin.x + side * Math.cos(angle) + forwardOffset * Math.sin(angle)));
        const z = Math.max(-11.7, Math.min(11.7, origin.z - side * Math.sin(angle) + forwardOffset * Math.cos(angle)));
        const y = world.ground(x, z);
        if (fields.length >= ACTIVE_FIELD_LIMIT) removeField(0);
        const field = { ...definition, session, x, y, z, nextPulse: time + interval, expires: time + lifetime };
        field.visual = createFieldVisual(field);
        fields.push(field);
        world.emit('patch8Field', player, { effectId: id, x, y, z, radius, lifetime });
      }
    }
  }

  function advanceFields() {
    for (let index = 0; index < fields.length;) {
      const field = fields[index];
      const { session } = field;
      if (world.finished || session.player !== world.player || session.player.hp <= 0) {
        removeField(index);
        continue;
      }
      while (field.nextPulse <= time + EPSILON && field.nextPulse <= field.expires + EPSILON && !world.finished) {
        const targets = nearby(field, field.radius).filter(enemy => Math.abs(enemy.y - field.y) <= 0.7);
        field.nextPulse += field.interval;
        field.pulse(combat, session, field, targets);
        if (fields[index] !== field) break;
      }
      if (fields[index] !== field) continue;
      if (time + EPSILON >= field.expires) removeField(index);
      else {
        const fill = field.visual?.children[0];
        if (fill) fill.material.opacity = 0.12 + 0.20 * Math.max(0, 1 - (time + field.interval - field.nextPulse) / 0.2);
        index++;
      }
    }
  }

  function advancePoison() {
    for (const [enemy, stacks] of poison) {
      if (!targetAlive(enemy)) {
        poison.delete(enemy);
        continue;
      }
      if (!canHit(enemy)) continue;
      let damage = 0;
      const remaining = stacks.filter(stack => {
        const ticks = Math.min(POISON_TICKS, Math.floor((time - stack.start + EPSILON) / POISON_INTERVAL));
        damage += ticks - stack.ticks;
        stack.ticks = ticks;
        return ticks < POISON_TICKS;
      });
      if (remaining.length) poison.set(enemy, remaining);
      else poison.delete(enemy);
      if (!damage) continue;
      damage = Math.min(enemy.hp, damage);
      enemy.hp -= damage;
      world.emit('patch7Dot', enemy, { damage, element: 'poison', from: world.player.id, patch8: true });
      if (enemy.hp <= 0) {
        if (combo.session?.phase === 'executing' && combo.session.totals.has(enemy)) {
          const total = combo.session.totals.get(enemy);
          total.lethal = true;
          total.elementalDeath = 'poison';
          enemy.hp = 1;
        } else {
          poisonKill = enemy;
          try { world.kill(enemy, true); } finally { poisonKill = null; }
        }
      }
    }
  }

  function extraAttack(session, target, count, ratio, effectId) {
    const effect = inventory.effectOf({ effectId });
    const element = effect?.element;
    const isField = effect?.dropGroup === 'ground';
    const damageType = element ?? (effectId === 'magic_a_twice' ? 'magic' : 'normal');
    let hits = 0;
    for (let i = 0; i < count && canHit(target) && session.player === world.player && session.player.hp > 0; i++) {
      const detail = { session, target, effectId, hit: false };
      const previous = extraHit;
      const hitstop = world.hitstop;
      extraHit = detail;
      try {
        world.hit(session.player, target, {
          ar: world.weaponAR(session.player) * ratio, poise: 0, bleed: 0, staminaDamage: 12,
          kind: effectId === 'magic_a_twice' ? 'magic' : 'light',
          damageType, unparryable: true, unguardable: isField, continuous: true
        });
      } finally {
        extraHit = previous;
        if (isField) world.hitstop = hitstop;
      }
      if (detail.hit) {
        hits++;
        if (element === 'fire') fireImpact(target);
      }
    }
    return hits;
  }

  function fireImpact(target) {
    world.emit('element', target, { element: 'fire', visualOnly: true });
  }

  function chainFire(session, count, radius, jumps, ratio) {
    for (let cast = 0; cast < count; cast++) {
      let source = session.target;
      const visited = new Set([source]);
      for (let jump = 0; jump < jumps; jump++) {
        let next = null;
        let nearest = radius;
        for (const enemy of world.enemies) {
          if (visited.has(enemy) || !canHit(enemy)) continue;
          const gap = distance(source, enemy);
          if (gap > nearest || gap === nearest && next) continue;
          nearest = gap;
          next = enemy;
        }
        if (!next || !extraAttack(session, next, 1, ratio, 'fire_chain')) break;
        visited.add(next);
        source = next;
      }
    }
  }

  function spellEffects() {
    if (!fx && scene?.scene && doc?.createElement && globalThis.document) {
      fx = new MagicEffects(THREE, scene.scene);
      fx.root.name = 'patch8-combo-magic';
    }
    return fx;
  }

  function removeShot(index) {
    shots[index].visual?.removeFromParent();
    shots.splice(index, 1);
  }

  function launchLances(session, count, ratio) {
    for (let index = 0; index < count; index++) {
      const launch = time + index * 0.16;
      shots.push({ session, ratio, launch, impact: launch + 0.19, visual: null, origin: null });
    }
  }

  function advanceLances(dt) {
    fx?.update(dt);
    for (let index = 0; index < shots.length;) {
      const shot = shots[index];
      const { target, player, patch8 } = shot.session;
      if (!canHit(target) || player !== world.player || player.hp <= 0) {
        removeShot(index);
        continue;
      }
      if (time >= shot.launch - EPSILON && !shot.origin) {
        shot.origin = new THREE.Vector3(player.x, player.y + 1.05, player.z);
        shot.visual = spellEffects()?.bolt(LANCE) ?? null;
        if (shot.visual) {
          shot.visual.children[0].rotation.x = Math.PI / 2;
          shot.visual.children[0].scale.set(0.7, 0.62, 0.7);
        }
        world.emit('bossAttack', player, { pattern: 'lance', patch8Effect: 'magic_a_twice' });
      }
      if (shot.visual) {
        const destination = new THREE.Vector3(target.x, target.y + 1.1, target.z);
        const progress = Math.min(1, (time - shot.launch) / (shot.impact - shot.launch));
        shot.visual.position.copy(shot.origin).lerp(destination, progress);
        shot.visual.lookAt(destination.x, destination.y, destination.z);
      }
      if (time + EPSILON >= shot.impact) {
        removeShot(index);
        if (extraAttack(shot.session, target, 1, shot.ratio, 'magic_a_twice')) {
          fx?.burst(target.x, target.y + 1.05, target.z, LANCE.color, 9, 1.1);
          applyPoison(target, patch8.poisonMultiplier);
        }
      } else index++;
    }
  }

  function applyCriticalOnHit(player, damage) {
    let healing = 0;
    let stamina = 0;
    for (const [id, buff] of criticalBuffs) {
      healing += damage * (buff.healingRatio ?? 0);
      stamina += buff.stamina ?? 0;
      if (buff.hits !== null && --buff.hits === 0) criticalBuffs.delete(id);
    }
    if (healing) player.hp = Math.min(player.maxHp, player.hp + Math.round(healing));
    if (stamina) player.stamina = Math.min(player.maxStamina, player.stamina + stamina);
  }

  const combat = {
    applyPoison, extraAttack, launchLances, chainFire, placeFields, nearby, mark, spendMarks,
    markCount: (enemy, group) => marks.get(enemy)?.get(group)?.count ?? 0,
    markKinds: enemy => [...(marks.get(enemy)?.keys() ?? [])],
    poisonCount: enemy => poison.get(enemy)?.length ?? 0,
    overlappingFields(field, enemy) {
      const activeIds = new Set();
      for (const other of fields) {
        if (other.id !== field.id && other.expires >= time - EPSILON &&
          distance(other, enemy) <= other.radius && Math.abs(enemy.y - other.y) <= 0.7) activeIds.add(other.id);
      }
      return activeIds.size;
    },
    shockwave(session, count, radius, ratio) {
      spellEffects()?.ring(session.target.x, session.target.y + 0.12, session.target.z, 0xd2b5ff, radius);
      for (const target of world.enemies) {
        if (target !== session.target && distance(target, session.target) <= radius) {
          extraAttack(session, target, count, ratio, 'shockwave');
        }
      }
    },
    addGuard(session, count, reduction, duration) {
      for (let i = 0; i < count; i++) guards.push({ session, reduction, duration, expires: Infinity });
    },
    addFireCharge(count, multiplier, duration) {
      for (let i = 0; i < count; i++) fireCharges.push({ multiplier, expires: time + duration });
    },
    addCriticalBuff(id, modifiers, count, duration = null) {
      criticalBuffs.set(id, {
        ...modifiers,
        hits: duration === null ? (criticalBuffs.get(id)?.hits ?? 0) + count : null,
        expires: duration === null ? Infinity : time + duration
      });
    }
  };

  function announceEffect(player, effect, count) {
    const { name, description } = effect;
    effectNotices.push({ name, description, count, expires: time + 3 });
    world.emit('patch8EffectActivated', player, { name, description, count });
  }

  function trigger(session, type, damage = 0) {
    const { effect, count } = session.patch8.stages[session.strike - 1] ?? {};
    if (effect?.trigger === type && effect.apply(combat, session, count, damage) !== false) {
      announceEffect(session.player, effect, count);
    }
  }

  function addDrop(actor) {
    const part = inventory.roll(world.waveMode);
    if (!part) return;
    const x = Math.max(-11.7, Math.min(11.7, actor.x + 0.58));
    const z = Math.max(-11.7, Math.min(11.7, actor.z));
    const y = world.ground(x, z);
    const effect = inventory.effectOf(part);
    const rarityColor = effect.element === 'fire' ? FIRE_DROP_COLOR : DROP_COLOR;
    const visual = loot?.spawn({
      item: { ...part, name: effect.name, element: effect.element, rarityColor }, position: new THREE.Vector3(x, y, z)
    });
    drops.add({ part, x, y, z, visual, ready: time + 0.15 });
    world.emit('patch8Drop', world.player, { part, x, y, z });
  }

  function pickUp(drop) {
    if (!drops.delete(drop)) return;
    if (drop.visual) loot.remove(drop.visual);
    const evicted = inventory.collect(drop.part);
    world.emit('patch8Pickup', world.player, { part: drop.part, evicted });
    const lost = evicted.map(item => inventory.effectOf(item)?.name ?? '装備不可パーツ').join('・');
    world.say?.(`コンボパーツ取得 · ${inventory.effectOf(drop.part).name}${lost ? ` ／ 消失 · ${lost}` : ''}`);
  }

  function clearRuntime() {
    time = 0;
    loot?.clear();
    drops.clear();
    seenDeaths.clear();
    poison.clear();
    marks.clear();
    while (fields.length) removeField(fields.length - 1);
    guards.length = 0;
    fireCharges.length = 0;
    criticalBuffs.clear();
    effectNotices.length = 0;
    shots.length = 0;
    fx?.clear();
    view?.clearStatus();
  }

  function setEnabled(value) {
    if (!installed || inventory.enabled === !!value) return;
    if (!value) {
      removeCombatState();
    }
    inventory.setEnabled(!!value);
    view?.refresh();
  }

  function removeCombatState() {
    if (combo.session?.chart) combo.finish('interrupted');
    if (patchedRecovery) {
      combo.recoveryPlayer = null;
      combo.recoveryUntil = 0;
      patchedRecovery = false;
    }
    clearRuntime();
  }

  layer(combo, 'begin', next => function(target, segments) {
    if (!inventory.enabled) return next.call(this, target, segments);
    const chart = chartFor(partsForCombo(training()), inventory.effectOf);
    const sequence = chart.notes.filter(note => note.section === 0).map(note => note.button);
    this.session = {
      player: world.player, target, originalDuration: target.duration, phase: 'preview',
      get elapsed() { return chart.elapsed; },
      index: 0, segmentSeconds: STAGE_SECONDS, chart, sequence, allowPartialFinisher: true,
      results: Array(STAGES + 1).fill(null), totals: new Map(), strike: 0, hits: 0
    };
    target.duration = Math.max(target.duration, target.time + INPUT_END + 0.15);
    this.clearAttackInput();
    world.emit('comboStart', world.player, { target: target.id, sequence: [...sequence], rhythm: true });
  });

  layer(combo, 'inputDuration', next => function() {
    return this.session?.chart ? INPUT_END : next.call(this);
  });

  layer(combo, 'advanceInput', next => function(dt, pressed, attackPressCounts) {
    const { session } = this;
    const chart = session.chart;
    if (!chart) return next.call(this, dt, pressed, attackPressCounts);
    advanceChart(chart, dt, pressed, attackPressCounts, (button, index, demonstration) => {
      world.emit('comboCue', session.player, { button, index, demonstration });
    });
    if (chart.started) session.phase = 'segments';
    session.index = Math.min(STAGES - 1, Math.max(0, Math.floor((chart.elapsed - PREVIEW) / STAGE_SECONDS)));
    for (const [index, result] of chart.results.entries()) {
      if (result === null || session.results[index] !== null) continue;
      session.results[index] = result;
      world.emit('comboInput', session.player, { index, success: result });
    }
    if (chart.ended) {
      session.results[STAGES] = chart.results.every(Boolean) || chart.effects.some((effect, stage) => effect && chart.results[stage]);
      session.patch8 = planEffects(chart);
      for (const { effect, count } of session.patch8.activations) announceEffect(session.player, effect, count);
      this.execute();
    }
  });

  layer(combo, 'contact', next => function(session, lastContact) {
    if (!session.patch8) return next.call(this, session, lastContact);
    const { target, strike } = session;
    const hp = target.hp;
    const total = session.totals.get(target)?.damage ?? 0;
    const valid = canHit(target) && !session.patch8.contacted.has(strike);
    const result = next.call(this, session, lastContact);
    const damage = Math.min(hp, (session.totals.get(target)?.damage ?? 0) - total);
    if (this.session === session && valid && damage > 0) {
      session.patch8.contacted.add(strike);
      trigger(session, 'hit', damage);
    }
    return result;
  });

  layer(combo, 'nextStrike', next => function() {
    const { session } = this;
    if (session?.patch8 && session.strike > 0 && !session.finalCritical && this.valid()) trigger(session, 'after');
    return next.call(this);
  });

  layer(combo, 'knockDown', next => function(enemy, player) {
    this.session?.patch8?.downed.add(enemy);
    return next.call(this, enemy, player);
  });

  layer(combo, 'continueAfter', next => function(session) {
    if (!session.chart && !inventory.enabled) return next.call(this, session);
  });

  layer(combo, 'grantRecovery', next => function(player) {
    patchedRecovery = !!this.session?.chart;
    return next.call(this, player);
  });

  layer(combo, 'finish', next => function(reason = 'complete') {
    const { session } = this;
    if (!session?.chart) return next.call(this, reason);
    if (reason !== 'complete') {
      for (let index = shots.length - 1; index >= 0; index--) {
        if (shots[index].session === session) removeShot(index);
      }
    }
    const previous = finishingSession;
    finishingSession = session;
    let result;
    try { result = next.call(this, reason); } finally { finishingSession = previous; }
    for (const guard of guards) {
      if (guard.session === session) {
        guard.expires = time + guard.duration;
        guard.session = null;
      }
    }
    const poiseDamage = session.patch8?.poiseDamage;
    if (reason === 'complete' && poiseDamage && targetAlive(session.target)) {
      const { target } = session;
      target.poise = Math.max(0, target.poise - poiseDamage);
      target.poiseTimer = 4;
      if (target.poise === 0 && target.state !== 'victim') {
        world.setState(target, 'stagger', 0.55);
        target.poise = target.maxPoise;
      }
    }
    return result;
  });

  layer(world, 'resolveHit', next => function(attacker, target, data, critical) {
    const applies = critical && criticalBuffs.size && attacker === this.player && attacker.state === 'critical' &&
      attacker.data.target === target && data.kind === 'critical' && canHit(target);
    if (!applies) return next.call(this, attacker, target, data, critical);
    const contact = { target, health: target.hp, damage: 0 };
    const previous = criticalContact;
    criticalContact = contact;
    try {
      const result = next.call(this, attacker, target, data, critical);
      if (contact.damage > 0) applyCriticalOnHit(attacker, Math.min(contact.health, contact.damage));
      return result;
    } finally {
      criticalContact = previous;
    }
  });

  layer(world, 'modifyDirectDamage', next => function(attacker, target, amount) {
    let damage = next.call(this, attacker, target, amount);
    if (!damage) return damage;
    if (target === this.player && guards.length) {
      return Math.max(0, Math.round(damage * (1 - guards.shift().reduction)));
    }
    if (attacker === this.player && target !== this.player && !extraHit && fireCharges.length && canHit(target)) {
      const { multiplier } = fireCharges.shift();
      fireImpact(target);
      damage = Math.round(damage * multiplier);
    }
    if (attacker === this.player && criticalContact?.target === target) {
      let multiplier = 1;
      for (const buff of criticalBuffs.values()) multiplier += buff.damageBonus ?? 0;
      damage = Math.round(damage * multiplier);
      criticalContact.damage = damage;
    }
    return damage;
  });

  layer(world, 'invulnerable', next => function(actor, ...args) {
    if (extraHit?.target === actor && actor.state === 'victim' && actor.data.kind === 'riposte' &&
      actor.data.attacker === extraHit.session.player) {
      const { session, effectId } = extraHit;
      const catchesDowned = effectId === 'fire_chain' || Boolean(inventory.effectOf({ effectId })?.dropGroup);
      if (session.target === actor || catchesDowned && session.patch8.downed.has(actor)) return false;
    }
    return next.call(this, actor, ...args);
  });

  layer(world, 'say', next => function(message, ...args) {
    const text = combo.session?.chart && message.startsWith('パリィ成功 — 外縁') ?
      'パリィ成功 — 円形ゲージに表示されたボタンを押す' : message;
    return next.call(this, text, ...args);
  });

  layer(world, 'emit', next => function(type, actor = this.player, extra = {}) {
    if (type === 'hit' && extraHit?.target === actor && extra.from === this.player.id && extra.damage > 0) {
      const { session, effectId } = extraHit;
      extraHit.hit = true;
      extra = { ...extra, patch8Effect: effectId };
      if (combo.session === session) combo.recordDamage(actor, extra.damage);
    }
    if (type === 'death' && inventory.enabled) {
      poison.delete(actor);
      marks.delete(actor);
      if (actor === this.player) clearRuntime();
      else if (active() && !training() && !actor.summonOwner && !seenDeaths.has(actor)) {
        seenDeaths.add(actor);
        if ((seenDeaths.size === 1 && inventory.size === 0) || random() < (options.dropChance ?? 0.25)) addDrop(actor);
      }
      if (poisonKill === actor) extra = { ...extra, elementalDeath: 'poison' };
    }
    if (type === 'victory' && inventory.enabled) {
      while (fields.length) removeField(fields.length - 1);
      for (const drop of drops) pickUp(drop);
    }
    return next.call(this, type, actor, extra);
  });

  layer(world, 'kill', next => function(actor, ...args) {
    const element = finishingSession?.totals.get(actor)?.elementalDeath;
    if (!element) return next.call(this, actor, ...args);
    const previous = poisonKill;
    poisonKill = actor;
    try { return next.call(this, actor, ...args); } finally { poisonKill = previous; }
  });

  layer(world, 'step', next => function(dt, ...args) {
    const running = active() && !this.finished && this.player.hp > 0 && Number.isFinite(dt) && dt > 0;
    if (running) {
      time += dt;
      advanceMarks();
      while (guards[0]?.expires <= time + EPSILON) guards.shift();
      while (fireCharges[0]?.expires <= time + EPSILON) fireCharges.shift();
      while (effectNotices[0]?.expires <= time + EPSILON) effectNotices.shift();
      for (const [id, buff] of criticalBuffs) {
        if (buff.expires <= time + EPSILON) criticalBuffs.delete(id);
      }
    }
    const result = next.call(this, dt, ...args);
    if (running && this.player.hp > 0) {
      advanceLances(dt);
      advanceFields();
      advancePoison();
      if (!this.finished) {
        for (const drop of drops) {
          if (time >= drop.ready && distance(this.player, drop) <= 0.9 && Math.abs(this.player.y - drop.y) <= 1) pickUp(drop);
        }
      }
    }
    return result;
  });

  layer(world, 'reset', next => function(...args) {
    patchedRecovery = false;
    clearRuntime();
    return next.apply(this, args);
  });
  layer(scene, 'update', next => function(dt, ...args) {
    const result = next.call(this, dt, ...args);
    loot?.update(active() ? Math.min(0.1, Math.max(0, dt)) : 0, { blocked: !active() || world.finished });
    return result;
  });
  layer(hud?.comboGauge, 'update', next => function(session, config, visible) {
    return next.call(this, session, config, visible && (!session?.chart || active()));
  });
  layer(hud, 'update', next => function(dt, currentWorld, currentScene, visible = true, ...args) {
    const result = next.call(this, dt, currentWorld, currentScene, visible, ...args);
    if (view) {
      const show = visible && active() && !world.finished;
      const buffs = [];
      if (show) {
        if (guards.length) buffs.push(`備え ×${guards.length}`);
        if (fireCharges.length) buffs.push(`火纏い ×${fireCharges.length}`);
        for (const [id, buff] of criticalBuffs) {
          const name = inventory.effectOf({ effectId: id }).name;
          buffs.push(buff.hits === null ? `${name} ${Math.ceil(buff.expires - time)}秒` : `${name} ×${buff.hits}`);
        }
      }
      view.drawBattle(show ? poison : null, show ? marks : null, this.enemyEls, buffs, show ? effectNotices : []);
    }
    return result;
  });
  layer(input, 'poll', next => function(...args) {
    const frame = next.apply(this, args);
    view?.practice(frame);
    return frame;
  });

  const view = createPatch8View(doc, context, inventory, setEnabled, partsForCombo);
  const api = {
    get button() { return view?.button; },
    get enabled() { return inventory.enabled; },
    get items() { return inventory.items.map(item => ({ ...item })); },
    get slots() { return inventory.slots; },
    get waveDropOptions() { return inventory.waveDropOptions; },
    get drops() { return [...drops].map(({ part, x, y, z }) => ({ part: { ...part }, x, y, z })); },
    get groundFields() { return fields.map(({ id, x, y, z, radius }) => ({ id, x, y, z, radius })); },
    marksOn(actor) { return Object.fromEntries([...(marks.get(actor) ?? [])].map(([id, entry]) => [id, entry.count])); },
    poisonStacks(actor) { return poison.get(actor)?.length ?? 0; },
    equip(index, id) {
      const changed = inventory.equip(index, id);
      if (changed) view?.refresh();
      return changed;
    },
    setEnabled,
    setWaveDropEnabled(id, value) { return inventory.setWaveDropEnabled(id, value); },
    setWaveDropGroupEnabled(group, value) { return inventory.setWaveDropGroupEnabled(group, value); },
    refreshWaveDropMenu() { view?.refreshWaveDropMenu(); },
    uninstall() {
      if (!installed) return;
      removeCombatState();
      installed = false;
      for (const remove of removers.reverse()) remove();
      loot?.dispose();
      fx?.dispose();
      view?.dispose();
      if (context.patch8 === api) delete context.patch8;
    }
  };
  context.patch8 = api;
  return api;
}

function createPatch8View(doc, context, inventory, setEnabled, partsForCombo) {
  const title = doc?.getElementById?.('progression-button');
  const hud = doc?.getElementById?.('hud');
  if (!title || !hud || !context.openDialog) return null;
  const pauseDialog = doc.getElementById('pause-dialog');
  const waveDrops = pauseDialog ? doc.createElement('fieldset') : null;
  const dropChoices = waveDrops ? doc.createElement('div') : null;
  if (waveDrops) {
    waveDrops.id = 'patch8-wave-drops';
    waveDrops.hidden = true;
    const legend = doc.createElement('legend');
    legend.textContent = 'コンボパーツのドロップ';
    dropChoices.className = 'patch8-drop-choices';
    waveDrops.append(legend, dropChoices);
    pauseDialog.append(waveDrops);
  }
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'progression-button';
  button.id = 'patch8-equipment-button';
  button.textContent = 'コンボ装備 ↗';
  title.after(button);
  const dialog = doc.createElement('dialog');
  dialog.className = 'panel-dialog';
  dialog.id = 'patch8-equipment';
  dialog.setAttribute('aria-labelledby', 'patch8-heading');
  dialog.innerHTML = `
    <div class="dialog-heading">
      <h2 id="patch8-heading">コンボ装備</h2>
      <button type="button" class="close-dialog" aria-label="閉じる">×</button>
    </div>
    <button type="button" id="patch8-toggle"></button>
    <section id="patch8-loadout">
      <p id="patch8-cost"></p>
      <div id="patch8-slots"></div>
      <p id="patch8-error" role="status"></p>
      <p id="patch8-demo" hidden>装備が空欄のため、試奏と戦闘でテスト用パーツを使います。</p>
      <div id="patch8-practice"></div>
      <button type="button" class="compact" id="patch8-try">この譜面を試奏</button>
    </section>`;
  title.closest('#title-screen')?.after(dialog);
  if (!dialog.isConnected) doc.body.append(dialog);
  const style = doc.createElement('style');
  style.textContent = `
    #patch8-wave-drops{margin:15px 0 0;padding:6px 8px 8px;border:1px solid #665676;min-width:0;text-align:left}
    #patch8-wave-drops[hidden]{display:none}
    #patch8-wave-drops legend{padding:0 4px;color:#eadaff;font-size:13px}
    .patch8-drop-choices{display:grid;gap:6px;max-height:min(42vh,350px);overflow:auto;scrollbar-gutter:stable}
    .patch8-drop-group{border:1px solid #665676;border-radius:4px;padding:5px 6px;background:#262031}
    .patch8-drop-group-header{display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap}
    .patch8-drop-group-header h3{margin:0;color:#eadaff;font-size:12px}
    .patch8-drop-actions{display:flex;gap:3px}
    .patch8-drop-actions button{min-height:26px;padding:3px 6px;color:#eee4fa;border:1px solid #665676;border-radius:3px;font-size:11px;white-space:nowrap}
    .patch8-drop-actions button:hover,.patch8-drop-actions button:focus-visible{background:#4a395d;border-color:#c6a7ff}
    .patch8-drop-group summary{padding:3px 2px;color:#e0c9f6;font-size:11px;cursor:pointer}
    .patch8-drop-items{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px}
    .patch8-drop-items[hidden]{display:none}
    .patch8-drop-choices label{display:flex;align-items:center;gap:5px;min-height:27px;padding:2px 4px;color:#eee4fa;font-size:12px;line-height:1.3;cursor:pointer}
    .patch8-drop-choices label:focus-within{outline:1px solid #c6a7ff;outline-offset:-1px;background:#362b46}
    .patch8-drop-group summary:focus-visible{outline:1px solid #c6a7ff;outline-offset:-1px}
    .patch8-drop-choices input{flex:none;margin:0;accent-color:#ad85e5;cursor:pointer}
    #patch8-equipment-button{margin:10px 0 0}
    #patch8-equipment{width:min(640px,calc(100vw - 24px));max-height:90vh;overflow:auto}
    #patch8-toggle,#patch8-try,.patch8-swap{padding:6px 10px;color:inherit}
    #patch8-slots{display:grid;gap:12px;margin:12px 0}
    .patch8-slot{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;gap:5px;align-items:center}
    .patch8-slot select{min-width:0;width:100%;padding:5px;background:#211d29;color:#eee4fa}
    .patch8-slot small{grid-column:2/-1;color:#d8c7e5;line-height:1.35}
    #patch8-error{color:#ffb092}
    #patch8-buffs[hidden],#patch8-loadout[hidden]{display:none}
    #patch8-buffs{position:absolute;left:50%;bottom:19%;transform:translateX(-50%);max-width:85vw;padding:4px 9px;background:#181022dd;color:#dfc5ff;border:1px solid #9c72cd;border-radius:4px;font-size:12px;text-align:center;pointer-events:none}
    #patch8-effect{position:absolute;z-index:4;left:50%;bottom:calc(50% + 138px);transform:translateX(-50%);width:max-content;max-width:min(420px,90vw);padding:6px 10px;background:#181022eb;color:#f4e8ff;border:1px solid #9c72cd;border-radius:4px;text-align:center;pointer-events:none}
    #patch8-effect strong,#patch8-effect small{display:block}
    #patch8-effect small{margin-top:2px;color:#dfc5ff;font-size:12px}
    .patch8-poison{position:absolute;left:50%;top:-13px;transform:translateX(-50%);font:bold 10px/1 sans-serif;color:#a6ffac;text-shadow:0 1px 3px #000;white-space:nowrap}
    .patch8-marks{position:absolute;left:50%;top:-25px;transform:translateX(-50%);font:bold 10px/1 sans-serif;color:#f7d494;text-shadow:0 1px 3px #000;white-space:nowrap}
  `;
  doc.head.append(style);
  const buffs = doc.createElement('div');
  buffs.id = 'patch8-buffs';
  buffs.hidden = true;
  hud.append(buffs);
  const effectNotice = doc.createElement('div');
  effectNotice.id = 'patch8-effect';
  effectNotice.setAttribute('role', 'status');
  effectNotice.hidden = true;
  const effectNames = doc.createElement('strong');
  const effectDescription = doc.createElement('small');
  effectNotice.append(effectNames, effectDescription);
  hud.append(effectNotice);
  const trialGauge = createComboGauge(doc, context.input, dialog.querySelector('#patch8-practice'));
  const panel = dialog.querySelector('#patch8-loadout');
  const toggle = dialog.querySelector('#patch8-toggle');
  const cost = dialog.querySelector('#patch8-cost');
  const error = dialog.querySelector('#patch8-error');
  const demo = dialog.querySelector('#patch8-demo');
  const slotList = dialog.querySelector('#patch8-slots');
  const poisonedLabels = new Map();
  const markLabels = new Map();
  let trial = null;
  let trialTime = 0;
  const now = () => doc.defaultView.performance.now() / 1000;
  const rows = Array.from({ length: STAGES }, (_, index) => {
    const row = doc.createElement('div');
    row.className = 'patch8-slot';
    const label = doc.createElement('label');
    const select = doc.createElement('select');
    const summary = doc.createElement('small');
    const letter = 'ABC'[index];
    label.textContent = `パーツ${letter}`;
    label.htmlFor = select.id = `patch8-slot-${index}`;
    const createSwap = (delta, name, arrow) => {
      const swap = doc.createElement('button');
      swap.type = 'button';
      swap.className = 'patch8-swap';
      swap.textContent = arrow;
      swap.setAttribute('aria-label', `パーツ${letter}を${name}へ移動`);
      swap.disabled = index + delta < 0 || index + delta >= STAGES;
      swap.onclick = () => { inventory.swap(index, index + delta); refresh(); };
      return swap;
    };
    row.append(label, select, createSwap(-1, '上', '↑'), createSwap(1, '下', '↓'), summary);
    slotList.append(row);
    select.onchange = () => {
      const accepted = inventory.equip(index, select.value ? Number(select.value) : null);
      refresh();
      if (!accepted) error.textContent = `装備コストが${CAPACITY}を超えています。`;
    };
    return { select, summary };
  });

  function refresh() {
    panel.hidden = !inventory.enabled;
    toggle.textContent = inventory.enabled ? '元のコンボに戻す' : 'コンボビルドを有効にする';
    const parts = inventory.parts;
    const previewParts = partsForCombo();
    const items = inventory.items;
    const slots = inventory.slots;
    const possession = inventory.limit ? `${items.length} / ${inventory.limit}` : items.length;
    cost.textContent = `装備コスト ${inventory.cost} / ${CAPACITY} · 所持 ${possession}`;
    error.textContent = context.progression?.saveError ? 'コンボ装備を保存できませんでした。' : '';
    trial = null;
    for (const [index, { select, summary }] of rows.entries()) {
      const part = parts[index];
      const effect = inventory.effectOf(part);
      const options = [new Option('空欄 · 基本攻撃', '')];
      for (const item of items) {
        const found = inventory.effectOf(item);
        const name = found ? `${found.name} · ${partButtonText(item)} · ${rhythmText(item)} · コスト${found.cost}` : '装備不可';
        const option = new Option(`${name} (#${item.id})`, String(item.id));
        option.disabled = !found;
        options.push(option);
      }
      select.replaceChildren(...options);
      select.value = slots[index] ?? '';
      const next = inventory.effectOf(parts[index + 1]);
      const ineffective = effect?.trigger === 'repeat' && (!next || next.trigger === 'repeat');
      summary.textContent = effect ?
        `${effect.description}${ineffective ? ' 直後に発動先がありません。' : ''}` : '';
    }
    demo.hidden = parts.some(Boolean) || !previewParts.some(Boolean);
    trialGauge.update({ chart: chartFor(previewParts, inventory.effectOf), phase: 'layout' }, null, true);
  }

  toggle.onclick = () => setEnabled(!inventory.enabled);
  button.onclick = () => {
    refresh();
    context.openDialog(dialog.id);
  };
  dialog.querySelector('.close-dialog').onclick = () => context.closeDialog();
  dialog.addEventListener('cancel', event => { event.preventDefault(); context.closeDialog(); });
  dialog.querySelector('#patch8-try').onclick = () => {
    trial = chartFor(partsForCombo(), inventory.effectOf);
    trialTime = now();
    context.sound?.unlock?.().catch(() => {});
    trialGauge.update({ chart: trial }, null, true);
  };

  function clearStatus() {
    buffs.hidden = true;
    effectNotice.hidden = true;
    for (const labels of [poisonedLabels, markLabels]) {
      for (const label of labels.values()) label.remove();
      labels.clear();
    }
  }

  function drawEnemyLabels(values, labels, enemyEls, className, textFor) {
    for (const [actor, label] of labels) {
      if (!values?.has(actor) || label.parentNode !== enemyEls?.get(actor.id)) {
        label.remove();
        labels.delete(actor);
      }
    }
    for (const [actor, value] of values ?? []) {
      const mount = enemyEls?.get(actor.id);
      if (!mount) continue;
      let label = labels.get(actor);
      if (!label) {
        label = doc.createElement('span');
        label.className = className;
        mount.append(label);
        labels.set(actor, label);
      }
      const text = textFor(value);
      if (label.textContent !== text) label.textContent = text;
    }
  }

  function makeWaveDropGroup(group, options, expanded) {
    const name = WAVE_DROP_GROUPS[group];
    const section = doc.createElement('section');
    section.className = 'patch8-drop-group';
    section.dataset.dropGroup = group;
    const header = doc.createElement('div');
    header.className = 'patch8-drop-group-header';
    const title = doc.createElement('h3');
    title.textContent = name;
    const actions = doc.createElement('div');
    actions.className = 'patch8-drop-actions';
    const details = doc.createElement('details');
    details.open = expanded;
    const summary = doc.createElement('summary');
    summary.dataset.dialogControl = '';
    const items = doc.createElement('div');
    items.className = 'patch8-drop-items';
    items.hidden = !details.open;
    details.addEventListener('toggle', () => { items.hidden = !details.open; });
    const checks = options.map(({ id, name, enabled }) => {
      const label = doc.createElement('label');
      const check = doc.createElement('input');
      check.type = 'checkbox';
      check.dataset.dialogControl = '';
      check.checked = enabled;
      check.addEventListener('change', () => {
        inventory.setWaveDropEnabled(id, check.checked);
        updateSummary();
      });
      label.append(check, name);
      items.append(label);
      return check;
    });
    const updateSummary = () => {
      const count = checks.filter(check => check.checked).length;
      summary.textContent = `個別に選ぶ（${count}/${checks.length}種）`;
      summary.setAttribute('aria-label', `${name}を個別に選ぶ（${count}/${checks.length}種）`);
    };
    for (const [enabled, text] of [[true, '一括オン'], [false, '一括オフ']]) {
      const toggle = doc.createElement('button');
      toggle.type = 'button';
      toggle.textContent = text;
      toggle.setAttribute('aria-label', `${name}を${text}`);
      toggle.addEventListener('click', () => {
        if (!inventory.setWaveDropGroupEnabled(group, enabled)) return;
        for (const check of checks) check.checked = enabled;
        updateSummary();
      });
      actions.append(toggle);
    }
    updateSummary();
    header.append(title, actions);
    details.append(summary, items);
    section.append(header, details);
    return section;
  }

  return {
    button, refresh, clearStatus,
    refreshWaveDropMenu() {
      if (!waveDrops) return;
      waveDrops.hidden = !context.world.waveMode || !inventory.enabled;
      if (waveDrops.hidden) return;
      const expanded = new Set([...dropChoices.querySelectorAll('details[open]')].map(details => details.parentElement.dataset.dropGroup));
      const options = inventory.waveDropOptions;
      const groups = Object.keys(WAVE_DROP_GROUPS).flatMap(group => {
        const members = options.filter(option => option.group === group);
        return members.length ? [makeWaveDropGroup(group, members, expanded.has(group))] : [];
      });
      dropChoices.replaceChildren(...groups);
    },
    practice(frame) {
      if (!dialog.open) trial = null;
      if (!trial || trial.ended) return;
      const current = now();
      advanceChart(trial, Math.max(0, current - trialTime), frame.pressed, frame.attackPressCounts, (button, index, demonstration) => {
        context.sound?.play({ type: 'comboCue', button, index, demonstration });
      });
      trialTime = current;
      trialGauge.update({ chart: trial }, null, true);
    },
    drawBattle(poison, marks, enemyEls, activeBuffs, effects) {
      buffs.hidden = activeBuffs.length === 0;
      buffs.textContent = activeBuffs.join(' · ');
      effectNotice.hidden = effects.length === 0;
      if (!effectNotice.hidden) {
        const names = effects.map(({ name, count }) => count > 1 ? `${name} ×${count}` : name).join(' · ');
        const title = `発動 ${names}`;
        const description = effects.at(-1).description;
        if (effectNames.textContent !== title) effectNames.textContent = title;
        if (effectDescription.textContent !== description) effectDescription.textContent = description;
      }
      drawEnemyLabels(poison, poisonedLabels, enemyEls, 'patch8-poison', stacks => `毒 ×${stacks.length}`);
      drawEnemyLabels(marks, markLabels, enemyEls, 'patch8-marks', entries => [...entries].map(
        ([id, entry]) => `${MARK_LABELS[id]} ${entry.count}`
      ).join(' · '));
    },
    dispose() {
      if (dialog.open) context.closeDialog();
      clearStatus();
      waveDrops?.remove();
      for (const node of [button, dialog, buffs, effectNotice, style]) node.remove();
    }
  };
}
