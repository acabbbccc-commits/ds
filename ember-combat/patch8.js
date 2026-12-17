import * as THREE from 'three';
import { createPatch7LootPresentation } from './patch7.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { distance } from './src/core/math.js';
import { BOSS_PATTERNS } from './src/data/witch.js';
import { MagicEffects } from './src/render/magic-effects.js';
import { createPatch8MarkEffects } from './src/render/patch8-mark-effects.js';
import { createPatch8PoisonEffects } from './src/render/patch8-poison-effects.js';
import { PATCH8_LINK_PARTS } from './src/data/patch8-link-parts.js';
import { PATCH8_MARKS } from './src/data/patch8-marks.js';
import { PATCH8_GROUND_PARTS } from './src/data/patch8-ground-parts.js';
import { PATCH8_ATTACK_PARTS, releaseAttackEchoes } from './src/data/patch8-attack-parts.js';
import { PATCH8_SUMMONER_PARTS, SUMMONER_DROP_GROUP } from './src/data/patch8-summoner-parts.js';
import { PATCH8_SYNERGIES } from './src/data/patch8-synergies.js';
import { COMBO_BUTTONS } from './src/data/combo.js';
import { comboButtonLabel, createComboGauge } from './src/ui/combo-gauge.js';
import { createPartDamageDisplay, partDamageColor } from './src/ui/patch8-part-damage.js';
import { createWaveSynergyMenu } from './src/ui/patch8-wave-synergy.js';
import { createWaveShopMenu } from './src/ui/patch8-wave-shop.js';

export { PATCH8_SUMMONER_PARTS };

const TIME_EPSILON = 1e-8;
const COMBO_STAGE_COUNT = 3;
const COMBO_ROUND_COUNT = 3;
const RHYTHMS = {
  longShortShort: [0.5, 0.25, 0.25],
  shortLongShort: [0.25, 0.5, 0.25],
  shortShortLong: [0.25, 0.25, 0.5]
};
const RHYTHM_IDS = Object.keys(RHYTHMS);
const SYNERGY_BUTTONS = ['light', 'heavy', 'light'];
const SINGLE_NOTE_RHYTHM = [1];
const RHYTHM_STAGE_SECONDS = 1.5;
const RHYTHM_PREVIEW_SECONDS = 4.5;
const RHYTHM_INPUT_SECONDS = COMBO_STAGE_COUNT * RHYTHM_STAGE_SECONDS;
const DEMONSTRATION_START_SECONDS = 0.1;
const DEMONSTRATION_TIME_SCALE = (RHYTHM_PREVIEW_SECONDS - DEMONSTRATION_START_SECONDS) / RHYTHM_INPUT_SECONDS;
const LOADOUT_COST_LIMIT = 4;
const WAVE_GOLD = 10;
const PART_PRICE = 10;
const SHOP_SIZE = 3;
const UPGRADE_PRICES = [10, 20];
const partLevel = part => Number.isInteger(part?.level) && part.level >= 1 && part.level <= UPGRADE_PRICES.length + 1 ? part.level : 1;
const partBonus = part => (partLevel(part) - 1) * 20;
const POISON_TICK_SECONDS = 0.2;
const POISON_TICKS = 100;
const POISON_STACK_LIMIT = 12;
const DROP_COLOR = '#c6a7ff';
const FIRE_DROP_COLOR = '#ff9956';
const DROP_BOUND = 11.7;
const DROP_OFFSET = 1.2;
const LANCE = { ...BOSS_PATTERNS.find(pattern => pattern.id === 'lance'), color: 0x83ff81 };
const MARK_LIFETIME = 8;
const ACTIVE_FIELD_LIMIT = 18;
const FIELD_HEIGHT = 0.7;
const inField = (field, actor) => distance(field, actor) <= field.radius && Math.abs(actor.y - field.y) <= FIELD_HEIGHT;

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
    apply: (combat, stage, count) => combat.applyPoison(stage.target, count * stage.patch8.poisonMultiplier, 'poison_strike')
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
  ...PATCH8_GROUND_PARTS,
  ...PATCH8_ATTACK_PARTS
});

function getRhythmShares(part) {
  return part ? RHYTHMS[part.rhythmId] : SINGLE_NOTE_RHYTHM;
}

function formatRhythmShares(part) {
  return getRhythmShares(part).map(share => `${share * 100}%`).join(' / ');
}

function formatPartButtonLabels(part) {
  return `${comboButtonLabel(part.button, true)} / ${comboButtonLabel(part.button, false)}`;
}

function createRhythmChart(parts, effectsOf, showDemonstration = true) {
  const previewSeconds = showDemonstration ? RHYTHM_PREVIEW_SECONDS : 0;
  const notes = parts.flatMap((part, stage) => {
    let time = previewSeconds + stage * RHYTHM_STAGE_SECONDS;
    const button = part?.button ?? 'light';
    return getRhythmShares(part).map((share, section) => {
      const duration = share * RHYTHM_STAGE_SECONDS;
      const demonstrationTime = DEMONSTRATION_START_SECONDS + (time - previewSeconds) * DEMONSTRATION_TIME_SCALE;
      const note = { stage, section, button, time, duration, demonstrationTime, firstPress: null, result: null };
      time += duration;
      return note;
    });
  });
  const stageEffects = parts.map(effectsOf);
  return {
    notes, effects: stageEffects.map(([effect]) => effect ?? null), stageEffects, parts,
    previewSeconds, inputSeconds: RHYTHM_INPUT_SECONDS,
    elapsed: 0, started: !showDemonstration, activeNote: showDemonstration ? null : notes[0],
    nextDemonstration: showDemonstration ? 0 : notes.length, nextCue: 0,
    presses: [], results: Array(COMBO_STAGE_COUNT).fill(null), ended: false
  };
}

function advanceRhythmChart(chart, dt, pressed, attackPressCounts, cue) {
  const duration = chart.previewSeconds + chart.inputSeconds;
  chart.elapsed = Math.min(duration, chart.elapsed + dt);
  const time = chart.elapsed + TIME_EPSILON;
  chart.started = time >= chart.previewSeconds;
  chart.ended = time >= duration;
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
  for (let stage = 0; stage < COMBO_STAGE_COUNT; stage++) {
    const notes = chart.notes.filter(note => note.stage === stage);
    if (notes.every(note => note.result !== null)) chart.results[stage] = notes.every(note => note.result === true);
  }
}

function getEnabledEffect(effects, id) {
  const effect = Object.hasOwn(effects, id) ? effects[id] : null;
  return effect?.enabled === false ? null : effect;
}

function formatEffectNames(effects) {
  return effects.map(({ name }) => name).join(' ＋ ');
}

function formatEffectDescription(effect, effectCount) {
  return effectCount > 1 ? `${effect.name}：${effect.description}` : effect.description;
}

const WAVE_DROP_GROUPS = Object.freeze({
  blaze: '炎連鎖',
  venom: '毒調合',
  execution: '致命連携',
  rhythm: '戦技連携',
  ground: '床範囲（AoE）',
  cadence: '連撃',
  echo: '残響撃',
  formation: '隊列崩し',
  [SUMMONER_DROP_GROUP]: 'サモナー専用',
  legacy: '既存パーツ'
});

const STARTER_PARTS = [
  { effectId: 'repeat_next', rhythmId: 'longShortShort', button: 'light' },
  { effectId: 'magic_a_twice', rhythmId: 'shortLongShort', button: 'heavy' },
  { effectId: 'poison_double', rhythmId: 'shortShortLong', button: 'light' }
];

function matchesStarterPart(item, part) {
  return item?.effectId === part.effectId && item.rhythmId === part.rhythmId && item.button === part.button;
}

function createComboPartInventory(progression, options, random, isSummoner, waveDropTestGroups) {
  const { retention, grantStarterParts, partEffects } = options;
  const effects = { ...(options.effects ?? PATCH8_EFFECTS), ...PATCH8_SUMMONER_PARTS };
  const effectIds = new Map(Object.entries(effects).map(([id, effect]) => [effect, id]));
  const preparePart = (part, candidateIds) => partEffects?.prepare(part, effects, candidateIds) ?? part;
  const effectOf = item => getEnabledEffect(effects, item?.effectId);
  const effectsOf = item => {
    const effect = effectOf(item);
    return effect ? [effect, ...(partEffects?.additional(item, effects) ?? [])] : [];
  };
  const dropGroups = { ...WAVE_DROP_GROUPS, ...options.dropGroups };
  const saved = progression?.data.comboParts;
  let gold = Number.isSafeInteger(saved?.gold) && saved.gold > 0 ? saved.gold : 0;
  const excludedWaveDrops = new Set(Array.isArray(saved?.excludedWaveDrops) ?
    saved.excludedWaveDrops.filter(id => typeof id === 'string') : []);
  const drawnWaveEffects = new Set();
  let lastWaveEffect = null;
  const items = new Map();
  let migratedParts = false;
  for (const item of Array.isArray(saved?.items) ? saved.items : []) {
    if (Number.isSafeInteger(item?.id) && item.id > 0 && typeof item.effectId === 'string' && !items.has(item.id)) {
      const rhythmId = Object.hasOwn(RHYTHMS, item.rhythmId) ? item.rhythmId : RHYTHM_IDS[(item.id - 1) % RHYTHM_IDS.length];
      const button = COMBO_BUTTONS.includes(item.button) ? item.button : COMBO_BUTTONS[(item.id - 1) % COMBO_BUTTONS.length];
      migratedParts ||= rhythmId !== item.rhythmId || button !== item.button;
      const part = { ...item, rhythmId, button };
      if (item.level !== undefined) part.level = partLevel(item);
      items.set(item.id, part);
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
  for (const [id, item] of items) {
    const part = preparePart(item);
    if (part === item) continue;
    items.set(id, part);
    migratedParts = true;
  }
  let enabled = saved?.enabled !== false;
  const dropEffectIds = () => {
    const summoner = isSummoner();
    return Object.keys(effects).filter(id => {
      const effect = effectOf({ effectId: id });
      return effect && effect.drop !== false && (!effect.summonerOnly || summoner);
    });
  };
  const dropGroupOf = id => Object.hasOwn(dropGroups, effects[id].dropGroup) ? effects[id].dropGroup : 'legacy';
  const activeTestGroups = () => waveDropTestGroups().filter(group => Object.hasOwn(dropGroups, group));
  const choose = list => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

  function waveDropOptions() {
    return dropEffectIds().map(id => {
      const group = dropGroupOf(id);
      return { id, name: effects[id].name, group, groupName: dropGroups[group], enabled: !excludedWaveDrops.has(id) };
    });
  }

  function rollPart(effectId, candidateIds) {
    return preparePart({ id: nextId++, effectId, rhythmId: choose(RHYTHM_IDS), button: choose(COMBO_BUTTONS) }, candidateIds);
  }

  function rollWaveOffers() {
    const groups = activeTestGroups();
    const pool = dropEffectIds().filter(id => groups.length ? groups.includes(dropGroupOf(id)) : !excludedWaveDrops.has(id));
    const stock = new Set();
    while (stock.size < Math.min(SHOP_SIZE, pool.length)) {
      const available = pool.filter(id => !stock.has(id));
      let remaining = available.filter(id => !drawnWaveEffects.has(id));
      if (!remaining.length) {
        drawnWaveEffects.clear();
        remaining = available.length > 1 ? available.filter(id => id !== lastWaveEffect) : available;
      }
      lastWaveEffect = choose(remaining);
      drawnWaveEffects.add(lastWaveEffect);
      stock.add(lastWaveEffect);
    }
    return [...stock].map(id => rollPart(id, groups.length ? pool : undefined));
  }

  const cost = slots => slots.reduce((total, id) => total + (effectOf(items.get(id))?.cost ?? 0), 0);
  const grant = grantStarterParts && !items.size;
  const slots = Array(COMBO_STAGE_COUNT).fill(null);
  for (const [index, part] of STARTER_PARTS.entries()) {
    if (grant) {
      if (!effectOf(part) || items.size >= (retention?.limit ?? COMBO_STAGE_COUNT)) continue;
      const id = nextId++;
      items.set(id, preparePart({ id, ...part }));
      slots[index] = id;
    } else {
      const id = saved?.slots?.[index];
      if (effectOf(items.get(id)) && !slots.includes(id)) slots[index] = id;
    }
  }
  for (let index = slots.length - 1; cost(slots) > LOADOUT_COST_LIMIT; index--) slots[index] = null;
  const set = { slots };
  if (retention && grantStarterParts) {
    if (grant) set.starterParts = slots.map(id => items.get(id) ?? null);
    else if (saved?.starterParts === null) set.starterParts = null;
    else if (Array.isArray(saved?.starterParts)) {
      set.starterParts = STARTER_PARTS.map((part, index) => {
        const original = saved.starterParts[index];
        return matchesStarterPart(original, part) ? original : null;
      });
    } else if (slots.some(id => id !== null) && STARTER_PARTS.every((part, index) =>
      slots[index] === null ? !items.has(index + 1) :
        slots[index] === index + 1 && matchesStarterPart(items.get(index + 1), part))) {
      set.starterParts = STARTER_PARTS.map((part, index) => items.get(index + 1) ?? preparePart(part));
    }
  }
  function partsInSet({ slots, starterParts }) {
    let remaining = LOADOUT_COST_LIMIT - cost(slots);
    return slots.map((id, index) => {
      if (id !== null) return items.get(id);
      const part = starterParts?.[index];
      const effect = effectOf(part);
      if (!effect || effect.cost > remaining) return null;
      remaining -= effect.cost;
      return part;
    });
  }
  function save() {
    if (!progression) return;
    progression.data.comboParts = {
      ...set, slots: [...set.slots], items: [...items.values()], enabled, gold, excludedWaveDrops: [...excludedWaveDrops]
    };
    progression.save();
  }
  function change(next) {
    if (cost(next) > LOADOUT_COST_LIMIT) return false;
    if (set.starterParts) set.starterParts = null;
    set.slots = next;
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
  const validSlot = index => Number.isInteger(index) && index >= 0 && index < COMBO_STAGE_COUNT;
  const usable = part => {
    const effect = effectOf(part);
    return effect && (!effect.summonerOnly || isSummoner());
  };
  const reserves = () => [...items.values()].filter(item => !set.slots.includes(item.id));
  const eviction = () => retention && items.size >= retention.limit ? reserves()[0] : null;
  const upgradePrice = part => usable(part) && items.get(part.id) === part ? UPGRADE_PRICES[partLevel(part) - 1] ?? null : null;
  function shopPart(part) {
    if (!part) return null;
    const effects = effectsOf(part);
    return {
      ...part, name: formatEffectNames(effects) + (usable(part) ? '' : '（サモナー専用）'),
      description: effects.map(effect => formatEffectDescription(effect, effects.length)).join(' '),
      cost: effects[0].cost, button: formatPartButtonLabels(part), rhythm: formatRhythmShares(part),
      level: partLevel(part), bonus: partBonus(part), upgradePrice: upgradePrice(part)
    };
  }
  function replaceSlot(index, part, purchase = false) {
    if (!validSlot(index) || (part && (!usable(part) || set.slots.includes(part.id)))) return false;
    const current = partsInSet(set);
    if (!part && !current[index]) return false;
    current[index] = part;
    if (current.reduce((total, item) => total + (effectOf(item)?.cost ?? 0), 0) > LOADOUT_COST_LIMIT) return false;
    if (purchase) {
      if (gold < PART_PRICE || items.has(part.id)) return false;
      const expired = eviction();
      if (expired) items.delete(expired.id);
      gold -= PART_PRICE;
      items.set(part.id, part);
    }
    if (set.starterParts) set.starterParts[index] = null;
    set.slots[index] = part?.id ?? null;
    save();
    return true;
  }
  if (grant && items.size || saved && (migratedParts || evictedOnLoad.length || saved.followupSets || saved.equipOrder ||
    JSON.stringify(saved.slots) !== JSON.stringify(set.slots) ||
    JSON.stringify(saved.starterParts) !== JSON.stringify(set.starterParts))) save();
  return {
    effectOf, effectsOf, preparePart,
    idOfEffect: effect => effectIds.get(effect),
    get items() { return [...items.values()]; },
    get loadouts() { return [[...set.slots]]; },
    parts() { return partsInSet(set); },
    cost: () => partsInSet(set).reduce((total, part) => total + (effectOf(part)?.cost ?? 0), 0),
    get size() { return items.size; },
    get limit() { return retention?.limit; },
    get enabled() { return enabled; },
    setEnabled(value) { enabled = value; save(); },
    get waveDropOptions() { return waveDropOptions(); },
    get waveDropGroups() { return Object.keys(dropGroups); },
    get activeWaveDropTests() { return activeTestGroups().map(group => dropGroups[group]); },
    exportWaveDropTable() {
      return JSON.stringify({ version: 1, drawMode: 'without-replacement', entries: waveDropOptions() }, null, 2);
    },
    resetWaveDropCycle() {
      drawnWaveEffects.clear();
      lastWaveEffect = null;
    },
    setWaveDropEnabled(id, value) {
      return dropEffectIds().includes(id) && setDropExclusions([id], value);
    },
    setWaveDropGroupEnabled(group, value) {
      return setDropExclusions(dropEffectIds().filter(id => dropGroupOf(id) === group), value);
    },
    get gold() { return gold; },
    addGold(amount) {
      gold = Math.min(Number.MAX_SAFE_INTEGER, gold + amount);
      save();
    },
    rollWaveOffers,
    shopStock(offers) {
      const expired = eviction();
      return {
        gold, cost: this.cost(), costLimit: LOADOUT_COST_LIMIT, slots: this.parts().map(shopPart),
        offers: offers.map(part => ({ ...shopPart(part), price: PART_PRICE })),
        reserves: reserves().filter(usable).map(shopPart),
        eviction: expired ? formatEffectNames(effectsOf(expired)) || '装備不可パーツ' : null,
        saveError: Boolean(progression?.saveError)
      };
    },
    buy(part, index) { return replaceSlot(index, part, true); },
    swapReserve(id, index) { return items.has(id) && replaceSlot(index, items.get(id)); },
    unequip(index) { return replaceSlot(index, null); },
    upgrade(index) {
      if (!validSlot(index)) return false;
      const part = items.get(set.slots[index]);
      const price = upgradePrice(part);
      if (price === null || gold < price) return false;
      gold -= price;
      part.level = partLevel(part) + 1;
      save();
      return true;
    },
    roll() {
      const ids = dropEffectIds();
      return ids.length ? rollPart(choose(ids)) : null;
    },
    collect(part) {
      if (items.has(part.id)) return [];
      items.set(part.id, part);
      const evicted = evictOldItems();
      if (evicted.length) set.slots = set.slots.map(id => items.has(id) ? id : null);
      save();
      return evicted;
    },
    equip(index, id, round = 0) {
      if (round !== 0 || !validSlot(index) || id !== null && !effectOf(items.get(id))) return false;
      const next = [...set.slots];
      const previous = id === null ? -1 : next.indexOf(id);
      if (previous !== -1) next[previous] = next[index];
      next[index] = id;
      return change(next);
    },
    swap(index, other) {
      if (!validSlot(index) || !validSlot(other)) return false;
      const next = [...set.slots];
      if (next[index] === next[other]) return false;
      [next[index], next[other]] = [next[other], next[index]];
      return change(next);
    }
  };
}

function planComboPartEffects(chart, perfect) {
  const stages = chart.stageEffects.map((effects, stage) => chart.results[stage] ?
    effects.filter(effect => perfect || effect.trigger !== 'summoning').map(effect => ({ effect, count: 1 })) : []);
  const activations = [];
  for (const [index, entries] of stages.entries()) {
    const next = stages[index + 1]?.filter(({ effect }) => effect.trigger !== 'repeat');
    if (!next?.length) continue;
    for (const entry of entries) {
      if (entry.effect.trigger !== 'repeat') continue;
      for (const activation of next) activation.count *= entry.effect.count;
      activations.push(entry);
    }
  }
  const allEffects = stages.flat();
  const modifiers = allEffects.filter(({ effect }) => effect.trigger === 'modifier');
  const poisonMultiplier = modifiers.reduce((total, { effect, count }) => total * effect.multiplier ** count, 1);
  activations.push(...modifiers);
  const summoningActivations = allEffects.filter(({ effect }) => effect.trigger === 'summoning');
  const summoning = {};
  for (const { effect, count } of summoningActivations) {
    const { roster, ...bonuses } = effect.summoning;
    if (roster) summoning.roster = [...new Set([...(summoning.roster ?? []), ...roster])];
    for (const [stat, bonus] of Object.entries(bonuses)) {
      summoning[stat] = (summoning[stat] ?? 0) + bonus * count;
    }
  }
  return {
    stages: stages.filter((_, stage) => chart.results[stage]), activations, poisonMultiplier, poiseDamage: 0,
    strikeParts: chart.parts.filter((_, stage) => chart.results[stage]),
    contacted: new Set(), downed: new WeakSet(), echoes: [], formationHits: new Set(), summoning, summoningActivations
  };
}

function findNextChartPartWithEffects({ chart, patch8, strike: currentStrike, finalCritical }) {
  if (finalCritical) return null;
  let strike = 0;
  for (const [stage, effects] of chart.stageEffects.entries()) {
    if (!patch8) {
      if (effects.length && stage >= (chart.activeNote?.stage ?? 0) &&
        !chart.notes.some(note => note.stage === stage && note.result === false)) return { stage, effects };
      continue;
    }
    if (!chart.results[stage]) continue;
    const activations = patch8.stages[strike++];
    if (strike >= currentStrike && activations.some(({ effect }) => effect.trigger === 'after' ||
      effect.trigger === 'hit' && !patch8.contacted.has(strike))) return { stage, effects };
  }
  return null;
}

function createComboPartDropModel(item) {
  if (item.gold) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 32), new THREE.MeshStandardMaterial({
      color: item.rarityColor, metalness: 0.65, roughness: 0.28, emissive: '#c57508', emissiveIntensity: 0.65
    }));
    for (const side of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.022, 6, 32), new THREE.MeshBasicMaterial({ color: '#ffe298' }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = side * 0.035;
      coin.add(rim);
    }
    coin.rotation.x = Math.PI * 0.4;
    return coin;
  }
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
  const dropChance = options.dropChance ?? 1;
  const isSummoner = () => world.player?.summonerPlayer === true;
  const inventory = createComboPartInventory(progression, options, random, isSummoner,
    () => world.waveMode ? world.options?.waveDropTestGroups ?? [] : []);
  let demoParts;
  const removers = [];
  const drops = new Set();
  const seenDeaths = new Set();
  const damageByEffect = new Map();
  const poison = new Map();
  let poisonLimits = new WeakMap();
  let poisonBonusUntil = 0;
  let weakenedUntil = new WeakMap();
  let deathDetonations = new WeakMap();
  const marks = new Map();
  const markEffects = createPatch8MarkEffects(scene?.scene);
  const poisonEffects = createPatch8PoisonEffects(scene?.scene);
  const partVisuals = options.createPartEffects?.(scene);
  const poisonCue = (id, target, visual) => poisonEffects?.play(id, target, visual);
  const fields = [];
  const guards = [];
  const fireCharges = [];
  const criticalBuffs = new Map();
  const armedEffects = new Map();
  const battlePulses = new Map();
  const exhaustedEffects = new Set();
  const effectNotices = [];
  const shots = [];
  let extraHit = null;
  let damageContact = null;
  let elementalKill = null;
  let finishingSession = null;
  let patchedRecovery = false;
  let time = 0;
  let fx = null;
  let installed = true;
  let waveSynergy = null;
  let waveShop = null;
  let earnedGold = 0;
  const regularWave = () => world.waveMode && !world.bossMode;
  const layer = (target, name, implementation) => {
    if (typeof target?.[name] === 'function') removers.push(installMethodLayer(target, name, implementation));
  };
  const active = () => inventory.enabled && (context.mode === undefined || context.mode === 'play') &&
    !world.equipmentFault && !world.equipmentPaused && !world.npcTeamBattle &&
    world.knightDrill?.mode !== 'preview' && world.enemyDrill?.mode !== 'preview';
  const training = () => world.testDrill || world.knightDrill || world.enemyDrill ||
    ['inputTest', 'blackKnight', 'knight'].includes(world.options?.mode);
  function partsForCombo(inTraining = false) {
    const parts = inventory.parts();
    if ((!options.grantStarterParts && !inTraining) || parts.some(Boolean)) return parts;
    return demoParts ??= STARTER_PARTS.map(part =>
      inventory.effectOf(part) ? inventory.preparePart(part) : null);
  }

  function battleParts() {
    if (world.waveMode && waveSynergy) return waveSynergy.parts;
    const summoner = isSummoner();
    const parts = regularWave() ? inventory.parts() : partsForCombo(training());
    return parts.map(part => !summoner && inventory.effectOf(part)?.summonerOnly ? null : part);
  }

  function upcomingPart() {
    const { session } = combo;
    if (session) return session.chart ? findNextChartPartWithEffects(session) : null;
    const parts = battleParts();
    const stage = parts.findIndex(Boolean);
    return stage < 0 ? null : { stage, effects: inventory.effectsOf(parts[stage]) };
  }

  function waveSynergyOptions() {
    if (!world.waveMode || world.finished || !inventory.enabled) return [];
    const summoner = isSummoner();
    return PATCH8_SYNERGIES.flatMap(({ id, name, sets }) => {
      const available = sets.flatMap(({ hint, effectIds, buttons = SYNERGY_BUTTONS }) => {
        const effects = effectIds.map(effectId => inventory.effectOf({ effectId }));
        if (effects.some(effect => !effect || effect.summonerOnly && !summoner)) return [];
        const cost = effects.reduce((total, effect) => total + effect.cost, 0);
        if (cost > LOADOUT_COST_LIMIT) return [];
        const parts = effectIds.map((effectId, index) => ({
          effectId, rhythmId: RHYTHM_IDS[index], button: buttons[index]
        }));
        const names = effects.map(effect => effect.name);
        return [{ hint, cost, parts, names }];
      });
      return available.length ? [{ id, name, sets: available }] : [];
    });
  }

  function equipWaveSynergy(id, firstSet = 0) {
    if (!installed || context.mode !== undefined && context.mode !== 'pause') return false;
    const group = waveSynergyOptions().find(group => group.id === id);
    if (!group?.sets[firstSet] || !Number.isInteger(firstSet)) return false;
    const { parts } = group.sets[firstSet];
    waveSynergy = { id, firstSet, parts: Array.from({ length: COMBO_STAGE_COUNT }, (_, index) => parts[index] ?? null) };
    return true;
  }

  const targetAlive = target => !world.finished && target.hp > 0 && target.state !== 'dead' &&
    target.faction !== 'player' && world.enemies.includes(target);
  const canHit = target => targetAlive(target) && !combo.session?.totals.get(target)?.lethal;
  const livingEnemies = () => world.enemies.filter(canHit);
  const nearby = (center, radius) => world.enemies.filter(enemy => (
    enemy !== center && canHit(enemy) && distance(center, enemy) <= radius
  )).sort((first, second) => distance(center, first) - distance(center, second));
  const loot = createPatch7LootPresentation(context, {
    createModel: createComboPartDropModel,
    getTerrainHeight: (x, z) => world.ground(x, z),
    popupPosition: { top: 'auto', bottom: '9vh', maxHeight: '65vh' },
    describeItem: item => {
      if (item.gold) return {
        name: item.name, color: item.rarityColor, meta: '接触またはウェーブクリアで取得',
        effects: ['ウェーブクリア後にコンボパーツを購入・強化できます。']
      };
      const effects = inventory.effectsOf(item);
      const pickup = world.outcome === 'victory' ? '勝利時に自動取得済み' : '接触で取得';
      return { name: formatEffectNames(effects), color: item.rarityColor, meta: `コンボパーツ · ${pickup}`,
        stats: [{ label: '入力', value: formatPartButtonLabels(item) }, { label: 'リズム', value: formatRhythmShares(item) },
          { label: '装備コスト', value: effects[0].cost }],
        effects: effects.map(effect => formatEffectDescription(effect, effects.length)) };
    }
  });

  function recordPartDamage(target, effectId, damage) {
    if (!effectId || !(damage > 0)) return;
    damageByEffect.set(effectId, (damageByEffect.get(effectId) ?? 0) + damage);
    const color = partDamageColor([...damageByEffect.keys()].indexOf(effectId));
    world.emit('patch8PartDamage', target, { damage, color, effectId });
  }

  function partDamageLabel(effectId) {
    return `コンボパーツ・${inventory.effectOf({ effectId })?.name ?? effectId}`;
  }

  function poisonCapacity(target, stacks) {
    const limit = poisonLimits.get(target);
    const maxStacks = limit?.expires > time ? limit.count : POISON_STACK_LIMIT;
    return Math.max(0, maxStacks - stacks.length);
  }

  function applyPoison(target, count, effectId, { damage = 1, ticks = POISON_TICKS, visual } = {}) {
    if (count <= 0 || !canHit(target)) return false;
    let stacks = poison.get(target);
    if (!stacks) poison.set(target, stacks = []);
    const added = Math.min(count + Number(poisonBonusUntil > time), poisonCapacity(target, stacks));
    for (let index = 0; index < added; index++) {
      stacks.push({ start: time, ticks: 0, effectId, damage, tickInterval: POISON_TICK_SECONDS, maxTicks: ticks, baseTicks: ticks });
    }
    if (added > 0 && visual !== false) poisonCue(effectId, target, visual);
    return added > 0;
  }

  function copyPoison(target, copies, effectId) {
    const stacks = poison.get(target);
    if (!stacks?.length || !canHit(target)) return;
    const originalCount = stacks.length;
    const added = Math.min(originalCount * copies, poisonCapacity(target, stacks));
    for (let index = 0; index < added; index++) {
      stacks.push({ ...stacks[index % originalCount], effectId });
    }
  }

  function speedUpPoison(target, interval) {
    if (!canHit(target)) return false;
    let affected = false;
    for (const stack of poison.get(target) ?? []) {
      if (stack.tickInterval <= interval) continue;
      const elapsedTicks = (time - stack.start) / stack.tickInterval;
      stack.start = time - elapsedTicks * interval;
      stack.tickInterval = interval;
      affected = true;
    }
    return affected;
  }

  function extendPoison(target, bonusTicks) {
    if (!canHit(target)) return false;
    let affected = false;
    for (const stack of poison.get(target) ?? []) {
      const maxTicks = stack.baseTicks + bonusTicks;
      if (stack.maxTicks >= maxTicks) continue;
      stack.maxTicks = maxTicks;
      affected = true;
    }
    return affected;
  }

  function mark(enemy, group, count = 1) {
    if (!Object.hasOwn(PATCH8_MARKS, group) || count <= 0 || !canHit(enemy)) return;
    let current = marks.get(enemy);
    if (!current) marks.set(enemy, current = new Map());
    current.set(group, {
      count: Math.min(3, (current.get(group)?.count ?? 0) + count), expires: time + MARK_LIFETIME, appliedAt: time
    });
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
        if (entry.expires <= time + TIME_EPSILON) entries.delete(group);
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
    const decorate = field.decorate ?? partVisuals?.field(field.id);
    if (decorate) {
      const decoration = new THREE.Group();
      decoration.rotation.x = Math.PI / 2;
      decoration.position.z = 0.015;
      group.add(decoration);
      field.updateVisual = decorate(decoration, field);
      field.updateVisual(0, 0);
    }
    scene.scene.add(group);
    return group;
  }

  function removeField(index) {
    const [field] = fields.splice(index, 1);
    field.visual?.removeFromParent();
    field.visual?.traverse(object => {
      object.geometry?.dispose();
      object.material?.dispose();
    });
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
        const field = {
          ...definition, session, x, y, z, created: time,
          nextPulse: definition.pulse ? time + interval : Infinity, expires: time + lifetime
        };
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
      while (field.nextPulse <= time + TIME_EPSILON && field.nextPulse <= field.expires + TIME_EPSILON && !world.finished) {
        const targets = nearby(field, field.radius).filter(enemy => inField(field, enemy));
        field.lastPulse = field.nextPulse;
        field.nextPulse += field.interval;
        field.pulse(combat, session, field, targets);
        partVisuals?.play(field.id, field, { phase: 'pulse', from: session.player });
        if (fields[index] !== field) break;
      }
      if (fields[index] !== field) continue;
      if (world.finished || time + TIME_EPSILON >= field.expires) removeField(index);
      else {
        const fill = field.visual?.children[0];
        if (fill && field.pulse) fill.material.opacity = 0.12 + 0.20 * Math.max(0, 1 - (time + field.interval - field.nextPulse) / 0.2);
        const lastFlash = Math.max(field.lastPulse ?? -Infinity, field.lastContact ?? -Infinity);
        field.updateVisual?.(time - field.created, Math.max(0, 1 - (time - lastFlash) / 0.22));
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
      const ticksByEffect = new Map();
      const remaining = stacks.filter(stack => {
        const ticks = Math.min(stack.maxTicks, Math.floor((time - stack.start + TIME_EPSILON) / stack.tickInterval));
        const amount = Math.max(0, ticks - stack.ticks) * stack.damage;
        const availableHp = enemy.hp - damage;
        const applied = Math.min(availableHp, amount);
        const effectId = stack.effectId || null;
        if (amount > 0) recordPoisonDamage(enemy, effectId, amount, availableHp);
        if (applied > 0) {
          ticksByEffect.set(effectId, (ticksByEffect.get(effectId) ?? 0) + applied);
        }
        damage += applied;
        stack.ticks = Math.max(ticks, stack.ticks);
        return stack.ticks < stack.maxTicks;
      });
      if (remaining.length) poison.set(enemy, remaining);
      else poison.delete(enemy);
      if (damage) {
        for (const [effectId, amount] of ticksByEffect) recordPartDamage(enemy, effectId, amount);
        dealPoisonDamage(enemy, damage, null, ticksByEffect.get(null) ?? 0);
      }
    }
  }

  function recordPoisonDamage(enemy, effectId, amount, availableHp) {
    const label = effectId ? partDamageLabel(effectId) : '毒（継続）';
    world.battleDamage?.record(world.player, enemy, amount, label, undefined, availableHp);
  }

  function dealPoisonDamage(enemy, amount, effectId, popupDamage = 0) {
    const damage = Math.min(enemy.hp, amount);
    enemy.hp -= damage;
    recordPartDamage(enemy, effectId, damage);
    world.emit('patch7Dot', enemy, {
      damage, element: 'poison', from: world.player.id, patch8: true, popupDamage,
      ...(effectId && { patch8Effect: effectId })
    });
    if (enemy.hp > 0) return;
    if (combo.session?.phase === 'executing' && combo.session.totals.has(enemy)) {
      const total = combo.session.totals.get(enemy);
      total.lethal = true;
      total.elementalDeath = 'poison';
      enemy.hp = 1;
    } else {
      const previous = elementalKill;
      elementalKill = { target: enemy, element: 'poison' };
      try { world.kill(enemy, true, { damageOverTime: true }); } finally { elementalKill = previous; }
    }
  }

  function advancePoisonDamage(enemy, limit, ticks, effectId, consume = false) {
    const stacks = poison.get(enemy);
    if (!stacks?.length || !canHit(enemy)) return false;
    let damage = 0;
    for (const stack of stacks.slice(0, limit)) {
      const added = Math.min(ticks, stack.maxTicks - stack.ticks);
      stack.ticks = consume ? stack.maxTicks : stack.ticks + added;
      damage += added * stack.damage;
    }
    const remaining = stacks.filter(stack => stack.ticks < stack.maxTicks);
    if (remaining.length) poison.set(enemy, remaining);
    else poison.delete(enemy);
    if (damage) {
      recordPoisonDamage(enemy, effectId, damage);
      dealPoisonDamage(enemy, damage, effectId);
    }
    return damage > 0;
  }

  function fieldFor(actor, callback) {
    return fields.find(field => field[callback] && field.charges > 0 && field.expires + TIME_EPSILON >= time && inField(field, actor));
  }

  function spendFieldCharge(field, target) {
    field.charges--;
    field.lastContact = time;
    field.updateVisual?.(time - field.created, 1);
    world.emit('patch8FieldContact', target, { effectId: field.id, remaining: field.charges });
  }

  function pullTowardField(enemy, field, amount) {
    if (!canHit(enemy) || enemy.bossName || ['victim', 'parried', 'critical'].includes(enemy.state)) return;
    const gap = distance(enemy, field);
    if (gap <= 0.45) return;
    const fraction = Math.min(amount, gap - 0.45) / gap;
    const x = enemy.x + (field.x - enemy.x) * fraction;
    const z = enemy.z + (field.z - enemy.z) * fraction;
    const y = world.ground(x, z);
    if (Math.abs(y - world.ground(enemy.x, enemy.z)) <= FIELD_HEIGHT) Object.assign(enemy, { x, z });
  }

  function extendNearbyFields(source) {
    for (const field of fields) {
      if (!field.extendable || field.extended || field.expires + TIME_EPSILON < time ||
        Math.abs(field.y - source.y) > FIELD_HEIGHT || distance(field, source) > field.radius + source.radius) continue;
      field.expires += field.interval;
      field.extended = true;
      world.emit('patch8FieldExtended', source.session.player, { effectId: field.id, sourceId: source.id });
    }
  }

  function refreshMarks(enemy) {
    if (!canHit(enemy)) return;
    for (const entry of marks.get(enemy)?.values() ?? []) entry.expires = time + MARK_LIFETIME;
  }

  function noteFieldDeath(actor) {
    for (const field of fields) {
      if (field.onDeath && field.expires + TIME_EPSILON >= time && inField(field, actor)) {
        field.onDeath(field, actor);
      }
    }
  }

  function extraAttack(session, target, count, ratio, effectId, { attackPower, poise = 0 } = {}) {
    const effect = inventory.effectOf({ effectId });
    const element = effect?.element;
    const isField = effect?.dropGroup === 'ground' || effect?.area === true;
    const damageType = element ?? (effectId === 'magic_a_twice' ? 'magic' : 'normal');
    const damageReportSource = effectId ? partDamageLabel(effectId) : undefined;
    let hits = 0;
    for (let i = 0; i < count && canHit(target) && session.player === world.player && session.player.hp > 0; i++) {
      const health = target.hp;
      const detail = { session, target, effectId, element };
      const previous = extraHit;
      const hitstop = world.hitstop;
      const focus = effect?.dropGroup === 'magicCombo' && fieldFor(target, 'spellMultiplier');
      extraHit = detail;
      try {
        world.hit(session.player, target, {
          ar: (attackPower ?? world.weaponAR(session.player)) * ratio * (focus ? focus.spellMultiplier : 1),
          poise: target.state === 'victim' || combo.session?.target === target ? 0 : poise, bleed: 0, staminaDamage: 12,
          kind: damageType === 'magic' ? 'magic' : 'light',
          damageType, damageReportSource, unparryable: true, unguardable: isField, continuous: true
        });
      } finally {
        extraHit = previous;
        if (isField) world.hitstop = hitstop;
      }
      recordPartDamage(target, effectId, Math.min(health, detail.damage ?? health - target.hp));
      if (detail.damage) {
        hits++;
        if (focus && fields.includes(focus)) spendFieldCharge(focus, target);
        if (element === 'fire') fireImpact(target);
      }
    }
    if (hits && !isField) {
      partVisuals?.play(effectId, target, {
        phase: 'impact', player: session.player, from: target === session.target ? session.player : session.target
      });
    }
    return hits;
  }

  function fireImpact(target) {
    world.emit('element', target, { element: 'fire', visualOnly: true, patch8: true });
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
        partVisuals?.play('fire_chain', next, { phase: 'jump', from: source });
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
      if (time >= shot.launch - TIME_EPSILON && !shot.origin) {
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
      if (time + TIME_EPSILON >= shot.impact) {
        removeShot(index);
        if (extraAttack(shot.session, target, 1, shot.ratio, 'magic_a_twice')) {
          fx?.burst(target.x, target.y + 1.05, target.z, LANCE.color, 9, 1.1);
          applyPoison(target, patch8.poisonMultiplier, 'magic_a_twice');
        }
      } else index++;
    }
  }

  function applyCriticalOnHit(player, target, damage) {
    let healing = 0;
    let stamina = 0;
    for (const [id, buff] of criticalBuffs) {
      healing += damage * (buff.healingRatio ?? 0);
      stamina += buff.stamina ?? 0;
      partVisuals?.play(id, target, { phase: 'critical', player, from: player });
      if (buff.hits !== null && --buff.hits === 0) criticalBuffs.delete(id);
    }
    if (healing) player.hp = Math.min(player.maxHp, player.hp + Math.round(healing));
    if (stamina) player.stamina = Math.min(player.maxStamina, player.stamina + stamina);
  }

  const combat = {
    applyPoison, extraAttack, launchLances, chainFire, placeFields, nearby, mark, spendMarks, spellEffects,
    advancePoisonDamage, pullTowardField, extendNearbyFields, refreshMarks,
    speedUpPoison, extendPoison, copyPoison, livingEnemies, poisonCue,
    randomEnemy(enemies) { return enemies[Math.min(enemies.length - 1, Math.floor(random() * enemies.length))]; },
    weaken(enemy, duration) {
      if (canHit(enemy)) weakenedUntil.set(enemy, time + duration);
    },
    armDeathDetonation(enemy, effectId) {
      if (canHit(enemy)) deathDetonations.set(enemy, effectId);
    },
    addBattlePulse(id, interval, activate) {
      if (battlePulses.has(id)) return false;
      battlePulses.set(id, { interval, nextAt: time + interval, activate });
    },
    raisePoisonLimit(enemy, count, duration) {
      if (canHit(enemy)) poisonLimits.set(enemy, { count, expires: time + duration });
    },
    addPoisonBonus(duration) { poisonBonusUntil = Math.max(poisonBonusUntil, time + duration); },
    armEffect(id, events, uses, duration, activate, includePartHits = false) {
      if (uses === Infinity && armedEffects.has(id)) return false;
      armedEffects.set(id, { events, uses, expires: time + duration, activate, includePartHits });
    },
    emit: (...args) => world.emit(...args),
    markCount: (enemy, group) => marks.get(enemy)?.get(group)?.count ?? 0,
    markKinds: enemy => [...(marks.get(enemy)?.keys() ?? [])],
    poisonCount: enemy => poison.get(enemy)?.length ?? 0,
    overlappingFields(field, enemy) {
      const activeIds = new Set();
      for (const other of fields) {
        if (other.id !== field.id && other.expires >= time - TIME_EPSILON && inField(other, enemy)) activeIds.add(other.id);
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
    addGuard(session, count, reduction, duration, effectId = 'guard_charge') {
      for (let i = 0; i < count; i++) guards.push({ session, reduction, duration, effectId, expires: Infinity });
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

  function announceEffect(player, effect, count, target = player) {
    const { name, description } = effect;
    const effectId = inventory.idOfEffect(effect);
    partVisuals?.play(effectId, target, { player, phase: effect.trigger === 'summoning' ? 'summon' : 'activate' });
    effectNotices.push({ name, description, count, expires: time + 3 });
    world.emit('patch8EffectActivated', player, { name, description, count, effectId });
  }

  function trigger(session, type, damage = 0) {
    for (const { effect, count } of session.patch8.stages[session.strike - 1] ?? []) {
      if (effect.trigger !== type || exhaustedEffects.has(effect)) continue;
      const uses = effect.exhaust ? 1 : count;
      if (effect.apply(combat, session, uses, damage) === false) continue;
      if (effect.exhaust) exhaustedEffects.add(effect);
      announceEffect(session.player, effect, uses, session.target);
    }
  }

  function triggerArmedEffects(type, actor, extra) {
    if (!armedEffects.size || !active()) return;
    const eligible = type === 'hit' ? extra.from === world.player.id && extra.damage > 0 && canHit(actor) :
      actor === world.player && world.player.hp > 0;
    if (!eligible) return;
    for (const [id, effect] of armedEffects) {
      if (!effect.events.includes(type)) continue;
      if (type === 'hit' && (extra.comboSplash || extraHit) && !effect.includePartHits) continue;
      effect.uses--;
      if (!effect.uses) armedEffects.delete(id);
      effect.activate(combat, actor, extra);
    }
  }

  function advanceBattlePulses() {
    for (const pulse of battlePulses.values()) {
      while (pulse.nextAt <= time + TIME_EPSILON) {
        pulse.nextAt += pulse.interval;
        pulse.activate(livingEnemies());
      }
    }
  }

  function applyWaveStartEffects() {
    const effects = new Set(battleParts().flatMap(inventory.effectsOf));
    for (const effect of effects) {
      if (!effect.onWaveStart) continue;
      effect.onWaveStart(combat, world.live());
      announceEffect(world.player, effect, 1);
    }
  }

  function addDrop(actor) {
    const gold = regularWave() ? WAVE_GOLD : 0;
    const part = gold ? null : inventory.roll();
    if (!part && !gold) return;
    const enemyX = Math.max(-DROP_BOUND, Math.min(DROP_BOUND, actor.x));
    const x = enemyX + (enemyX > DROP_BOUND - DROP_OFFSET ? -DROP_OFFSET : DROP_OFFSET);
    const z = Math.max(-DROP_BOUND, Math.min(DROP_BOUND, actor.z));
    const y = world.ground(x, z);
    const effect = inventory.effectOf(part);
    const item = gold ? { gold, name: `ゴールド · ${gold} G`, rarityColor: '#ffcf54' } : {
      ...part, name: effect.name, element: effect.element, rarityColor: effect.element === 'fire' ? FIRE_DROP_COLOR : DROP_COLOR
    };
    const visual = loot?.spawn({ item, position: new THREE.Vector3(x, y, z) });
    const reward = gold ? { gold, x, y, z } : { part, x, y, z };
    drops.add({ ...reward, visual, ready: time + 0.15 });
    world.emit(gold ? 'patch8GoldDrop' : 'patch8Drop', world.player, reward);
  }

  function pickUp(drop, keepPreview = false) {
    if (!drops.delete(drop)) return;
    if (drop.visual && !keepPreview) loot.remove(drop.visual);
    if (drop.gold) {
      earnedGold += drop.gold;
      inventory.addGold(drop.gold);
      world.emit('patch8GoldPickup', world.player, { gold: drop.gold, total: inventory.gold });
      if (!waveShop) world.say?.(`ゴールド +${drop.gold} G · 所持 ${inventory.gold.toLocaleString()} G`);
      return;
    }
    const evicted = inventory.collect(drop.part);
    world.emit('patch8Pickup', world.player, { part: drop.part, evicted });
    const lost = evicted.map(item => inventory.effectOf(item)?.name ?? '装備不可パーツ').join('・');
    world.say?.(`コンボパーツ取得 · ${formatEffectNames(inventory.effectsOf(drop.part))}${lost ? ` ／ 消失 · ${lost}` : ''}`);
  }

  function closeWaveShop() {
    if (!waveShop) return false;
    waveShop = null;
    world.wavePending = !world.finished && world.player.hp > 0;
    if (doc?.getElementById?.('patch8-wave-shop')?.open) context.closeDialog();
    return true;
  }

  function shopAction(action) {
    if (!waveShop || !action()) return false;
    waveSynergy = null;
    return true;
  }

  function clearRuntime() {
    closeWaveShop();
    earnedGold = 0;
    time = 0;
    loot?.clear();
    drops.clear();
    seenDeaths.clear();
    poison.clear();
    poisonLimits = new WeakMap();
    poisonBonusUntil = 0;
    weakenedUntil = new WeakMap();
    deathDetonations = new WeakMap();
    marks.clear();
    markEffects?.clear();
    poisonEffects?.clear();
    partVisuals?.clear();
    while (fields.length) removeField(fields.length - 1);
    guards.length = 0;
    fireCharges.length = 0;
    criticalBuffs.clear();
    armedEffects.clear();
    battlePulses.clear();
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
    waveSynergy = null;
    if (combo.session?.chart) combo.finish('interrupted');
    if (patchedRecovery) {
      combo.recoveryPlayer = null;
      combo.recoveryUntil = 0;
      patchedRecovery = false;
    }
    clearRuntime();
    damageByEffect.clear();
  }

  layer(combo, 'begin', next => function(target, segments, continuation) {
    if (!inventory.enabled) return next.call(this, target, segments);
    const round = continuation?.round ?? 0;
    const loadouts = continuation?.loadouts ?? [battleParts()];
    const chart = createRhythmChart(loadouts[0], inventory.effectsOf, this.config.showDemonstration);
    const sequence = chart.notes.filter(note => note.section === 0).map(note => note.button);
    this.session = {
      player: world.player, target, originalDuration: target.duration, phase: chart.started ? 'segments' : 'preview',
      get elapsed() { return chart.elapsed; },
      index: 0, segmentSeconds: RHYTHM_STAGE_SECONDS, chart, sequence, allowPartialFinisher: true,
      rhythmRound: round + 1, rhythmRounds: COMBO_ROUND_COUNT, loadouts,
      results: Array(COMBO_STAGE_COUNT + 1).fill(null), totals: new Map(), strike: 0, hits: 0
    };
    target.duration = Math.max(target.duration, target.time + this.inputDuration() + 0.15);
    this.clearAttackInput();
    world.emit('comboStart', world.player, { target: target.id, sequence: [...sequence], rhythm: true, round: round + 1 });
  });

  layer(combo, 'inputDuration', next => function() {
    const chart = this.session?.chart;
    return chart ? chart.previewSeconds + chart.inputSeconds : next.call(this);
  });

  layer(combo, 'advanceInput', next => function(dt, pressed, attackPressCounts) {
    const { session } = this;
    const chart = session.chart;
    if (!chart) return next.call(this, dt, pressed, attackPressCounts);
    advanceRhythmChart(chart, dt, pressed, attackPressCounts, (button, index, demonstration) => {
      world.emit('comboCue', session.player, { button, index, demonstration });
    });
    if (chart.started) session.phase = 'segments';
    session.index = Math.min(COMBO_STAGE_COUNT - 1, Math.max(0, Math.floor((chart.elapsed - chart.previewSeconds) / RHYTHM_STAGE_SECONDS)));
    for (const [index, result] of chart.results.entries()) {
      if (result === null || session.results[index] !== null) continue;
      session.results[index] = result;
      world.emit('comboInput', session.player, { index, success: result });
    }
    if (chart.ended) {
      const perfect = chart.results.every(Boolean);
      session.results[COMBO_STAGE_COUNT] = perfect || chart.stageEffects.some((effects, stage) =>
        chart.results[stage] && effects.some(effect => effect.trigger !== 'summoning'));
      session.patch8 = planComboPartEffects(chart, perfect);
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
    if (session?.patch8 && session.strike > 0 && !session.finalCritical && this.valid()) {
      trigger(session, 'after');
      if (session.strike === (session.finisherIndex ?? session.hits)) releaseAttackEchoes(combat, session);
    }
    return next.call(this);
  });

  layer(combo, 'knockDown', next => function(enemy, player) {
    this.session?.patch8?.downed.add(enemy);
    return next.call(this, enemy, player);
  });

  layer(combo, 'continueAfter', next => function(session) {
    if (!session.chart && !inventory.enabled) return next.call(this, session);
    if (session.chart && active() && session.rhythmRound < session.rhythmRounds) {
      return next.call(this, session, COMBO_STAGE_COUNT, { round: session.rhythmRound, loadouts: session.loadouts });
    }
  });

  layer(combo, 'grantRecovery', next => function(player) {
    patchedRecovery = !!this.session?.chart;
    return next.call(this, player);
  });

  layer(combo, 'finish', next => function(reason = 'complete', ...args) {
    const { session } = this;
    if (!session?.chart) return next.call(this, reason, ...args);
    if (reason !== 'complete') {
      for (let index = shots.length - 1; index >= 0; index--) {
        if (shots[index].session === session) removeShot(index);
      }
      for (let index = fields.length - 1; index >= 0; index--) {
        const field = fields[index];
        if (field.session === session && field.cancelOnInterrupt && !(reason === 'targetDied' && field.onDeath)) removeField(index);
      }
    }
    const previous = finishingSession;
    finishingSession = session;
    let result;
    try { result = next.call(this, reason, ...args); } finally { finishingSession = previous; }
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
        if (this.session?.target !== target) world.setState(target, 'stagger', 0.55);
        target.poise = target.maxPoise;
      }
    }
    return result;
  });

  layer(world, 'resolveHit', next => function(attacker, target, data, critical) {
    if (weakenedUntil.get(attacker) > time) data = { ...data, ar: data.ar * 0.75 };
    if (data.projectile && target === this.player && !attacker.player && attacker.faction !== 'player' &&
      !this.finished && target.hp > 0 && active()) {
      const barrier = fieldFor(target, 'blockProjectile');
      if (barrier && !this.invulnerable(target)) {
        spendFieldCharge(barrier, target);
        return true;
      }
    }
    const criticalBonus = critical && criticalBuffs.size && attacker === this.player && attacker.state === 'critical' &&
      attacker.data.target === target && data.kind === 'critical' && canHit(target);
    const session = combo.session;
    const upgraded = critical && !extraHit && session?.patch8 && !session.finalCritical &&
      attacker === session.player && target === session.target && canHit(target) ?
      session.patch8.strikeParts[session.strike - 1] : null;
    const fireBonus = fireCharges.length && attacker === this.player && target !== this.player && !extraHit && canHit(target);
    if (!criticalBonus && !fireBonus && !partBonus(upgraded)) return next.call(this, attacker, target, data, critical);
    const contact = { target, health: target.hp, criticalBonus, upgraded, damage: 0, bonusDamage: 0 };
    const previous = damageContact;
    damageContact = contact;
    try {
      const result = next.call(this, attacker, target, data, critical);
      if (criticalBonus && contact.damage > 0) applyCriticalOnHit(attacker, target, Math.min(contact.health, contact.damage));
      return result;
    } finally {
      damageContact = previous;
    }
  });

  function recordBonusDamage(target, effectId, before, after, bonuses) {
    if (bonuses && after > before) bonuses.push({ label: partDamageLabel(effectId), damage: after - before });
    const damage = Math.min(target.hp, after) - Math.min(target.hp, before);
    recordPartDamage(target, effectId, damage);
    if (damageContact?.target === target) damageContact.bonusDamage += damage;
  }

  layer(world, 'modifyDirectDamage', next => function(attacker, target, amount, bonuses) {
    let damage = next.call(this, attacker, target, amount, bonuses);
    if (!damage) return damage;
    if (target === this.player && guards.length) {
      const { effectId, reduction } = guards.shift();
      partVisuals?.play(effectId, target, { phase: 'guard', from: attacker });
      return Math.max(0, Math.round(damage * (1 - reduction)));
    }
    if (attacker === this.player && damageContact?.target === target && !extraHit && damageContact.upgraded) {
      const part = damageContact.upgraded;
      const boosted = Math.round(damage * (100 + partBonus(part)) / 100);
      recordBonusDamage(target, part.effectId, damage, boosted, bonuses);
      damage = boosted;
    }
    if (attacker === this.player && target !== this.player && !extraHit && fireCharges.length && canHit(target)) {
      const { multiplier } = fireCharges.shift();
      fireImpact(target);
      partVisuals?.play('fire_charge', target, { phase: 'impact', from: attacker });
      const boosted = Math.round(damage * multiplier);
      recordBonusDamage(target, 'fire_charge', damage, boosted, bonuses);
      damage = boosted;
    }
    if (attacker === this.player && damageContact?.target === target && damageContact.criticalBonus) {
      let multiplier = 1;
      let boosted = damage;
      for (const [id, buff] of criticalBuffs) {
        if (!buff.damageBonus) continue;
        multiplier += buff.damageBonus;
        const previous = boosted;
        boosted = Math.round(damage * multiplier);
        recordBonusDamage(target, id, previous, boosted, bonuses);
      }
      damage = boosted;
      damageContact.damage = damage;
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
      const { session, effectId, element } = extraHit;
      extraHit.damage = extra.damage;
      extra = { ...extra, patch8Effect: effectId };
      if (combo.session === session) {
        combo.recordDamage(actor, extra.damage);
        const total = session.totals.get(actor);
        if (total.lethal && element === 'fire') total.elementalDeath = element;
      }
    }
    if (type === 'hit' && extra.from === this.player.id && damageContact?.target === actor && damageContact.bonusDamage > 0) {
      const popupDamage = Math.max(0, Math.min(damageContact.health, extra.damage) - damageContact.bonusDamage);
      extra = { ...extra, popupDamage };
    }
    if (type === 'waveStarted' && inventory.enabled) {
      earnedGold = 0;
      applyWaveStartEffects();
    }
    if (type === 'waveCleared' && regularWave() && active() && !waveShop && this.player.hp > 0) {
      waveShop = { wave: this.wave, offers: inventory.rollWaveOffers() };
      for (const drop of drops) pickUp(drop);
    }
    triggerArmedEffects(type, actor, extra);
    if (type === 'summon' && actor === this.player && extra.combo) {
      const spawn = partVisuals && this.enemies.find(enemy => enemy.id === extra.summonId);
      for (const { effect, count } of combo.session?.patch8?.summoningActivations?.splice(0) ?? []) {
        announceEffect(actor, effect, count, spawn);
      }
    }
    if (type === 'death' && inventory.enabled) {
      const element = elementalKill?.target === actor ? elementalKill.element :
        extraHit?.target === actor && extraHit.element === 'fire' ? 'fire' : null;
      if (element) extra = { ...extra, elementalDeath: element };
      poison.delete(actor);
      marks.delete(actor);
      if (actor === this.player) clearRuntime();
      else if (!this.finished && active() && actor.faction !== 'player') {
        if (this.enemies.includes(actor)) noteFieldDeath(actor);
        if (!training() && !actor.summonOwner && !seenDeaths.has(actor)) {
          seenDeaths.add(actor);
          if (regularWave() || (seenDeaths.size === 1 && inventory.size === 0) || random() < dropChance) addDrop(actor);
        }
      }
    }
    if (type === 'victory' && inventory.enabled) {
      while (fields.length) removeField(fields.length - 1);
      for (const drop of drops) pickUp(drop, true);
      if (loot?.focused) loot.refresh();
    }
    return next.call(this, type, actor, extra);
  });

  layer(world, 'kill', next => function(actor, ...args) {
    const detonation = deathDetonations.get(actor);
    deathDetonations.delete(actor);
    const element = finishingSession?.totals.get(actor)?.elementalDeath;
    const previous = elementalKill;
    if (element) elementalKill = { target: actor, element };
    let result;
    try { result = next.call(this, actor, ...args); } finally { elementalKill = previous; }
    if (waveShop) this.wavePending = false;
    if (detonation && actor.state === 'dead' && active() && !this.finished && this.player.hp > 0) {
      poisonCue(detonation, actor, { phase: 'detonate' });
      for (const enemy of livingEnemies()) {
        if (!canHit(enemy)) continue;
        poisonCue(detonation, enemy, { phase: 'blastHit' });
        recordPoisonDamage(enemy, detonation, actor.maxHp);
        dealPoisonDamage(enemy, actor.maxHp, detonation);
      }
    }
    return result;
  });

  layer(world, 'spawnWave', next => function(...args) {
    if (!waveShop) return next.apply(this, args);
  });

  layer(world, 'step', next => function(dt, ...args) {
    if (waveShop) return false;
    const running = active() && !this.finished && this.player.hp > 0 && Number.isFinite(dt) && dt > 0;
    if (running) {
      time += dt;
      advanceMarks();
      while (guards[0]?.expires <= time + TIME_EPSILON) guards.shift();
      while (fireCharges[0]?.expires <= time + TIME_EPSILON) fireCharges.shift();
      while (effectNotices[0]?.expires <= time + TIME_EPSILON) effectNotices.shift();
      for (const [id, buff] of criticalBuffs) {
        if (buff.expires <= time + TIME_EPSILON) criticalBuffs.delete(id);
      }
      for (const [id, effect] of armedEffects) {
        if (effect.expires <= time + TIME_EPSILON) armedEffects.delete(id);
      }
    }
    const result = next.call(this, dt, ...args);
    if (running && !waveShop && this.player.hp > 0) {
      advanceLances(dt);
      advanceFields();
      advancePoison();
      if (!this.finished) advanceBattlePulses();
      if (!this.finished) {
        for (const drop of drops) {
          if (time >= drop.ready && distance(this.player, drop) <= 0.9 && Math.abs(this.player.y - drop.y) <= 1) pickUp(drop);
        }
      }
    }
    return result;
  });

  layer(world, 'reset', next => function(...args) {
    waveSynergy = null;
    patchedRecovery = false;
    clearRuntime();
    exhaustedEffects.clear();
    damageByEffect.clear();
    inventory.resetWaveDropCycle();
    return next.apply(this, args);
  });
  layer(scene, 'update', next => function(dt, ...args) {
    if (context.mode === 'result' && world.outcome === 'victory') loot?.clear();
    const playing = active();
    markEffects?.update(marks, time, playing && !world.finished);
    if (playing) poisonEffects?.update(dt);
    else if (context.mode === 'result') poisonEffects?.clear();
    if (playing) partVisuals?.update(dt);
    else if (context.mode === 'result') partVisuals?.clear();
    const result = next.call(this, dt, ...args);
    loot?.update(playing ? Math.min(0.1, Math.max(0, dt)) : 0, {
      blocked: !playing || world.finished && world.outcome !== 'victory'
    });
    return result;
  });
  layer(hud?.comboGauge, 'update', next => function(session, config, visible) {
    return next.call(this, session, config, visible && (!session?.chart || active()));
  });
  layer(hud, 'updateWave', next => function(...args) {
    const result = next.apply(this, args);
    if (regularWave() && inventory.enabled) doc?.getElementById('wave-status')?.append(` · ${inventory.gold.toLocaleString()} G`);
    return result;
  });
  layer(hud, 'update', next => function(dt, currentWorld, currentScene, visible = true, ...args) {
    const result = next.call(this, dt, currentWorld, currentScene, visible, ...args);
    if (view) {
      const playing = visible && active();
      const show = playing && !world.finished;
      const buffs = [];
      if (show) {
        if (guards.length) buffs.push(`備え ×${guards.length}`);
        if (fireCharges.length) buffs.push(`火纏い ×${fireCharges.length}`);
        for (const [id, effect] of armedEffects) {
          const name = inventory.effectOf({ effectId: id }).name;
          buffs.push(effect.uses === Infinity ? `${name} 発動中` : `${name} ×${effect.uses}`);
        }
        for (const id of battlePulses.keys()) buffs.push(`${inventory.effectOf({ effectId: id }).name} 発動中`);
        for (const effect of exhaustedEffects) buffs.push(`${effect.name} 使用済み`);
        for (const [id, buff] of criticalBuffs) {
          const name = inventory.effectOf({ effectId: id }).name;
          buffs.push(buff.hits === null ? `${name} ${Math.ceil(buff.expires - time)}秒` : `${name} ×${buff.hits}`);
        }
      }
      const nextPart = show && combo.enabled && world.player.hp > 0 ? upcomingPart() : null;
      view.drawBattle(show ? poison : null, show ? marks : null, this.enemyEls, buffs, show ? effectNotices : [], nextPart);
      view.partDamage.update(damageByEffect, playing);
    }
    return result;
  });
  layer(input, 'poll', next => function(...args) {
    const frame = next.apply(this, args);
    view?.practice(frame);
    return frame;
  });

  const api = {
    get button() { return view?.button; },
    get enabled() { return inventory.enabled; },
    get items() { return inventory.items.map(item => ({ ...item })); },
    get slots() { return inventory.loadouts[0]; },
    get loadouts() { return inventory.loadouts; },
    get waveDropOptions() { return inventory.waveDropOptions; },
    get drops() {
      return [...drops].map(({ part, gold, x, y, z }) => gold ? { gold, x, y, z } : { part: { ...part }, x, y, z });
    },
    get gold() { return inventory.gold; },
    get waveShop() {
      return waveShop && {
        wave: waveShop.wave, final: world.finished, earned: earnedGold, trial: Boolean(waveSynergy),
        ...inventory.shopStock(waveShop.offers)
      };
    },
    showWaveShop() { if (waveShop) view?.shop.show(); },
    closeWaveShop,
    buyWavePart(id, index) {
      return shopAction(() => {
        const at = waveShop.offers.findIndex(part => part.id === id);
        if (at < 0 || !inventory.buy(waveShop.offers[at], index)) return false;
        waveShop.offers.splice(at, 1);
        return true;
      });
    },
    swapWavePart(id, index) { return shopAction(() => inventory.swapReserve(id, index)); },
    unequipWavePart(index) { return shopAction(() => inventory.unequip(index)); },
    upgradeWavePart(index) { return shopAction(() => inventory.upgrade(index)); },
    get groundFields() { return fields.map(({ id, x, y, z, radius }) => ({ id, x, y, z, radius })); },
    get damageByEffect() { return Object.fromEntries(damageByEffect); },
    marksOn(actor) { return Object.fromEntries([...(marks.get(actor) ?? [])].map(([id, entry]) => [id, entry.count])); },
    poisonStacks(actor) { return poison.get(actor)?.length ?? 0; },
    equip(index, id, round = 0) {
      const changed = inventory.equip(index, id, round);
      if (changed) view?.refresh();
      return changed;
    },
    setEnabled,
    setWaveDropEnabled(id, value) { return inventory.setWaveDropEnabled(id, value); },
    setWaveDropGroupEnabled(group, value) { return inventory.setWaveDropGroupEnabled(group, value); },
    exportWaveDropTable() { return inventory.exportWaveDropTable(); },
    waveSynergyOptions, equipWaveSynergy,
    get activeWaveSynergy() { return waveSynergy && { id: waveSynergy.id, firstSet: waveSynergy.firstSet }; },
    clearWaveSynergy() { waveSynergy = null; },
    refreshWaveDropMenu() { view?.refreshWaveDropMenu(); },
    uninstall() {
      if (!installed) return;
      removeCombatState();
      installed = false;
      for (const remove of removers.reverse()) remove();
      loot?.dispose();
      fx?.dispose();
      markEffects?.dispose();
      poisonEffects?.dispose();
      partVisuals?.dispose();
      view?.dispose();
      if (context.patch8 === api) delete context.patch8;
    }
  };
  const view = createPatch8View(doc, context, inventory, setEnabled, partsForCombo, api);
  context.patch8 = api;
  return api;
}

function createPatch8View(doc, context, inventory, setEnabled, partsForCombo, api) {
  const title = doc?.getElementById?.('progression-button');
  const hud = doc?.getElementById?.('hud');
  if (!title || !hud || !context.openDialog) return null;
  const pauseDialog = doc.getElementById('pause-dialog');
  const shop = createWaveShopMenu(doc, context, api);
  const synergyMenu = pauseDialog && createWaveSynergyMenu(pauseDialog, api);
  const waveDrops = pauseDialog ? doc.createElement('fieldset') : null;
  const dropChoices = waveDrops ? doc.createElement('div') : null;
  const dropStatus = waveDrops ? doc.createElement('span') : null;
  const dropTestStatus = waveDrops ? doc.createElement('p') : null;
  const dropToolbar = waveDrops ? doc.createElement('div') : null;
  if (waveDrops) {
    waveDrops.id = 'patch8-wave-drops';
    waveDrops.hidden = true;
    const legend = doc.createElement('legend');
    legend.textContent = 'ショップに並ぶコンボパーツ';
    dropToolbar.className = 'patch8-drop-toolbar patch8-drop-actions';
    dropStatus.setAttribute('role', 'status');
    const exportButton = doc.createElement('button');
    exportButton.type = 'button';
    exportButton.textContent = 'JSONを書き出す';
    exportButton.addEventListener('click', () => {
      const blob = new Blob([inventory.exportWaveDropTable()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = url;
      link.download = 'ember-combo-drop-table.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    dropToolbar.append(dropStatus, exportButton);
    dropChoices.className = 'patch8-drop-choices';
    waveDrops.append(legend, dropTestStatus, dropToolbar, dropChoices);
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
      <p>連続コンボでは、毎回この3枠を使います。装備中のパーツを別の枠で選ぶと、位置を交換します。</p>
      <div id="patch8-slots"></div>
      <p id="patch8-error" role="status"></p>
      <p id="patch8-demo" hidden>3枠とも空欄のため、試奏と戦闘でテスト用パーツを使います。</p>
      <p id="patch8-starter" hidden>初期装備で空き枠を補っています。装備を編集すると、所持パーツだけで組み直せます。</p>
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
    #patch8-wave-drops [hidden]{display:none}
    .patch8-drop-toolbar{align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:6px;color:#eadaff;font-size:11px}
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
    .patch8-slot select{width:100%;min-width:0;padding:5px;background:#211d29;color:#eee4fa}
    .patch8-slot small{grid-column:2/-1;color:#d8c7e5;line-height:1.35}
    #patch8-error{color:#ffb092}
    #patch8-buffs[hidden],#patch8-loadout[hidden]{display:none}
    #patch8-buffs{position:absolute;left:50%;bottom:19%;transform:translateX(-50%);max-width:85vw;padding:4px 9px;background:#181022dd;color:#dfc5ff;border:1px solid #9c72cd;border-radius:4px;font-size:12px;text-align:center;pointer-events:none}
    #patch8-combat-details{
      position:absolute;right:clamp(12px,3vw,38px);top:max(148px,25vh);width:min(250px,28vw);
      display:grid;gap:8px;pointer-events:none;
    }
    #patch8-effect{padding:7px 11px;border-left:2px solid #9c72cd80;background:#17151be0;color:#ede4f5;font:12px/1.45 sans-serif;overflow-wrap:anywhere}
    #patch8-effect strong,#patch8-effect small{display:block}
    #patch8-effect small{margin-top:3px;color:#d1c2df;font-size:.92em}
    #patch8-next-part{
      position:absolute;left:clamp(12px,3vw,36px);top:max(148px,25vh);width:min(280px,29vw);
      padding:8px 11px;border:1px solid #9c72cd80;border-left:3px solid #b888ed;border-radius:4px;
      background:#181022eb;color:#f4e8ff;font:12px/1.45 sans-serif;overflow-wrap:anywhere;
    }
    #patch8-next-part small,#patch8-next-part strong{display:block}
    #patch8-next-part small{color:#dbc4fa}
    #patch8-next-part strong{margin:2px 0 4px;font-size:14px}
    #patch8-next-part div{white-space:pre-line}
    #patch8-part-damage{
      padding:8px 11px;border-top:1px solid #c9a86b80;background:linear-gradient(180deg,#151914e8,#151914c9);
      color:#e4dfd0;font:12px/1.45 sans-serif;text-shadow:0 1px 3px #000;
    }
    #patch8-part-damage-title{color:#ded4ba;font-weight:600}
    #patch8-part-damage dl{
      display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;margin:5px 0 0;
      max-height:min(42vh,320px);overflow:auto;pointer-events:auto;
    }
    #patch8-part-damage dt{overflow-wrap:anywhere}
    #patch8-part-damage dd{margin:0;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
    @media(max-width:600px){
      #patch8-next-part{top:148px;width:min(212px,52vw);padding:6px 8px;font-size:11px}
      #patch8-next-part strong{font-size:12px}
      #patch8-combat-details{top:max(86px,calc(env(safe-area-inset-top) + 74px));width:min(200px,37vw);gap:5px}
      #patch8-part-damage,#patch8-effect{padding:6px 8px;font-size:11px}
      #patch8-part-damage dl{max-height:62px}
      #patch8-effect small{display:none}
    }
    .patch8-enemy-status{position:absolute;bottom:21px;left:50%;transform:translateX(-50%);display:grid;justify-items:center;gap:3px;width:max-content;max-width:142px;pointer-events:none}
    .patch8-marks{display:flex;flex-wrap:wrap;justify-content:center;gap:3px}
    .patch8-mark,.patch8-poison{display:inline-flex;align-items:center;gap:3px;padding:2px 5px;border:1px solid var(--patch8-status-color);border-radius:4px;background:#121117f5;color:var(--patch8-status-color);font:bold 11px/1.15 sans-serif;letter-spacing:0;white-space:nowrap;box-shadow:0 1px 3px #000c}
    .patch8-mark-icon{width:7px;height:7px;flex:none;background:currentColor}
    .patch8-mark[data-mark=blaze] .patch8-mark-icon{clip-path:polygon(50% 0,100% 100%,0 100%)}
    .patch8-mark[data-mark=venom] .patch8-mark-icon{border-radius:50%}
    .patch8-mark[data-mark=execution] .patch8-mark-icon{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
    .patch8-poison{--patch8-status-color:#d4efbb;border-color:#97ba80;background:#21301af5}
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
  const nextPart = doc.createElement('section');
  nextPart.id = 'patch8-next-part';
  nextPart.hidden = true;
  const nextPartLabel = doc.createElement('small');
  const nextPartName = doc.createElement('strong');
  const nextPartDescription = doc.createElement('div');
  nextPart.append(nextPartLabel, nextPartName, nextPartDescription);
  hud.append(nextPart);
  const combatDetails = doc.createElement('div');
  combatDetails.id = 'patch8-combat-details';
  const partDamage = createPartDamageDisplay(doc, combatDetails, effectId => inventory.effectOf({ effectId })?.name);
  combatDetails.append(effectNotice);
  hud.append(combatDetails);
  const trialGauge = createComboGauge(doc, context.input, dialog.querySelector('#patch8-practice'));
  const panel = dialog.querySelector('#patch8-loadout');
  const toggle = dialog.querySelector('#patch8-toggle');
  const cost = dialog.querySelector('#patch8-cost');
  const error = dialog.querySelector('#patch8-error');
  const demo = dialog.querySelector('#patch8-demo');
  const starter = dialog.querySelector('#patch8-starter');
  const slotList = dialog.querySelector('#patch8-slots');
  const enemyStatuses = new Map();
  let trial = null;
  let trialTime = 0;
  const now = () => doc.defaultView.performance.now() / 1000;
  const rows = Array.from({ length: COMBO_STAGE_COUNT }, (_, index) => {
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
      swap.disabled = index + delta < 0 || index + delta >= COMBO_STAGE_COUNT;
      swap.onclick = () => { inventory.swap(index, index + delta); refresh(); };
      return swap;
    };
    row.append(label, select, createSwap(-1, '上', '↑'), createSwap(1, '下', '↓'), summary);
    slotList.append(row);
    select.onchange = () => {
      const accepted = inventory.equip(index, select.value ? Number(select.value) : null);
      refresh();
      if (!accepted) error.textContent = `装備コストが${LOADOUT_COST_LIMIT}を超えています。`;
    };
    return { select, summary };
  });

  function refresh() {
    panel.hidden = !inventory.enabled;
    toggle.textContent = inventory.enabled ? '元のコンボに戻す' : 'コンボビルドを有効にする';
    const parts = inventory.parts();
    const previewParts = partsForCombo();
    const items = inventory.items;
    const [slots] = inventory.loadouts;
    const possession = inventory.limit ? `${items.length} / ${inventory.limit}` : items.length;
    cost.textContent = `装備コスト ${inventory.cost()} / ${LOADOUT_COST_LIMIT} · 所持 ${possession}`;
    error.textContent = context.progression?.saveError ? 'コンボ装備を保存できませんでした。' : '';
    trial = null;
    for (const [index, { select, summary }] of rows.entries()) {
      const part = parts[index];
      const effects = inventory.effectsOf(part);
      const options = [new Option('空欄 · 基本攻撃', '')];
      for (const item of items) {
        const itemEffects = inventory.effectsOf(item);
        const [found] = itemEffects;
        const classLabel = found?.summonerOnly ? ' · サモナー専用' : '';
        const level = item.level > 1 ? ` Lv.${item.level}` : '';
        const name = found ? `${formatEffectNames(itemEffects)}${level}${classLabel} · ${formatPartButtonLabels(item)} · ${formatRhythmShares(item)} · コスト${found.cost}` : '装備不可';
        const option = new Option(`${name} (#${item.id})`, String(item.id));
        option.disabled = !found;
        options.push(option);
      }
      select.replaceChildren(...options);
      if (slots[index] === null && part) {
        const starterOption = new Option(`初期装備 · ${formatEffectNames(effects)} · ${formatRhythmShares(part)}`, 'starter');
        starterOption.disabled = true;
        select.add(starterOption);
        select.value = starterOption.value;
      } else select.value = slots[index] ?? '';
      const canRepeatNext = inventory.effectsOf(parts[index + 1]).some(effect => effect.trigger !== 'repeat');
      summary.textContent = effects.map(effect => {
        const ineffective = effect.trigger === 'repeat' && !canRepeatNext;
        return `${formatEffectDescription(effect, effects.length)}${ineffective ? ' 直後に発動先がありません。' : ''}`;
      }).join(' ');
    }
    demo.hidden = parts.some(Boolean) || !previewParts.some(Boolean);
    starter.hidden = !parts.some((part, index) => part && slots[index] === null);
    trialGauge.update({ chart: createRhythmChart(previewParts, inventory.effectsOf), phase: 'layout' }, null, true);
  }

  toggle.onclick = () => setEnabled(!inventory.enabled);
  button.onclick = () => {
    refresh();
    context.openDialog(dialog.id);
  };
  dialog.querySelector('.close-dialog').onclick = () => context.closeDialog();
  dialog.addEventListener('cancel', event => { event.preventDefault(); context.closeDialog(); });
  dialog.querySelector('#patch8-try').onclick = () => {
    trial = createRhythmChart(partsForCombo(), inventory.effectsOf);
    trialTime = now();
    context.sound?.unlock?.().catch(() => {});
    trialGauge.update({ chart: trial }, null, true);
  };

  function clearStatus() {
    buffs.hidden = true;
    effectNotice.hidden = true;
    nextPart.hidden = true;
    for (const { element } of enemyStatuses.values()) element.remove();
    enemyStatuses.clear();
  }

  function drawEnemyStatuses(poison, marks, enemyEls) {
    for (const [actor, { element }] of enemyStatuses) {
      if ((!poison?.has(actor) && !marks?.has(actor)) || element.parentNode !== enemyEls?.get(actor.id)) {
        element.remove();
        enemyStatuses.delete(actor);
      }
    }
    for (const actor of new Set([...(poison?.keys() ?? []), ...(marks?.keys() ?? [])])) {
      const mount = enemyEls?.get(actor.id);
      if (!mount) continue;
      let status = enemyStatuses.get(actor);
      if (!status) {
        const element = doc.createElement('div');
        element.className = 'patch8-enemy-status';
        mount.append(element);
        status = { element, signature: '' };
        enemyStatuses.set(actor, status);
      }
      const stacks = poison?.get(actor)?.length ?? 0;
      const entries = marks?.get(actor);
      const counts = Object.keys(PATCH8_MARKS).map(id => [id, entries?.get(id)?.count ?? 0]);
      const signature = [stacks, ...counts.map(([, count]) => count)].join('/');
      if (status.signature === signature) continue;
      status.signature = signature;
      const badges = doc.createElement('div');
      badges.className = 'patch8-marks';
      for (const [id, count] of counts) {
        if (!count) continue;
        const { label, color } = PATCH8_MARKS[id];
        const badge = doc.createElement('span');
        badge.className = 'patch8-mark';
        badge.dataset.mark = id;
        badge.style.setProperty('--patch8-status-color', color);
        const icon = doc.createElement('i');
        icon.className = 'patch8-mark-icon';
        icon.setAttribute('aria-hidden', 'true');
        badge.append(icon, `${label} ×${count}`);
        badges.append(badge);
      }
      status.element.replaceChildren();
      if (entries?.size) status.element.append(badges);
      if (stacks) {
        const badge = doc.createElement('span');
        badge.className = 'patch8-poison';
        badge.textContent = `継続毒 ×${stacks}`;
        status.element.append(badge);
      }
    }
  }

  function updateDropStatus(options = inventory.waveDropOptions) {
    const count = options.filter(option => option.enabled).length;
    dropStatus.textContent = count ? `${count}種 · 一巡まで重複なし` : '販売対象なし';
  }

  function makeWaveDropGroup(group, options, expanded) {
    const name = options[0].groupName;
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
        updateDropStatus();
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
        updateDropStatus();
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
    button, refresh, clearStatus, shop,
    refreshWaveDropMenu() {
      synergyMenu?.refresh();
      if (!waveDrops) return;
      waveDrops.hidden = !context.world.waveMode || !inventory.enabled;
      if (waveDrops.hidden) return;
      const tests = inventory.activeWaveDropTests;
      dropTestStatus.hidden = !tests.length;
      dropToolbar.hidden = dropChoices.hidden = Boolean(tests.length);
      if (tests.length) {
        dropTestStatus.textContent = `販売テスト · ${tests.join('・')}`;
        return;
      }
      const expanded = new Set([...dropChoices.querySelectorAll('details[open]')].map(details => details.parentElement.dataset.dropGroup));
      const options = inventory.waveDropOptions;
      updateDropStatus(options);
      const groups = inventory.waveDropGroups.flatMap(group => {
        const members = options.filter(option => option.group === group);
        return members.length ? [makeWaveDropGroup(group, members, expanded.has(group))] : [];
      });
      dropChoices.replaceChildren(...groups);
    },
    practice(frame) {
      if (!dialog.open) trial = null;
      if (!trial || trial.ended) return;
      const current = now();
      advanceRhythmChart(trial, Math.max(0, current - trialTime), frame.pressed, frame.attackPressCounts, (button, index, demonstration) => {
        context.sound?.play({ type: 'comboCue', button, index, demonstration });
      });
      trialTime = current;
      trialGauge.update({ chart: trial }, null, true);
    },
    drawBattle(poison, marks, enemyEls, activeBuffs, effects, upcoming) {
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
      nextPart.hidden = !upcoming;
      if (upcoming) {
        const { stage, effects } = upcoming;
        const label = `次のコンボパーツ · 第${stage + 1}段`;
        const name = formatEffectNames(effects);
        const description = effects.map(effect => formatEffectDescription(effect, effects.length)).join('\n');
        if (nextPartLabel.textContent !== label) nextPartLabel.textContent = label;
        if (nextPartName.textContent !== name) nextPartName.textContent = name;
        if (nextPartDescription.textContent !== description) nextPartDescription.textContent = description;
      }
      drawEnemyStatuses(poison, marks, enemyEls);
    },
    partDamage,
    dispose() {
      if (dialog.open) context.closeDialog();
      clearStatus();
      synergyMenu?.dispose();
      shop.dispose();
      partDamage.dispose();
      waveDrops?.remove();
      for (const node of [button, dialog, buffs, combatDetails, nextPart, style]) node.remove();
    }
  };
}
