import { installMethodLayer } from './src/core/method-layers.js';

const READOUT_SECONDS = 2.4;
const PART_POPUP_SECONDS = 0.85;
const PART_ROW_HEIGHT = 21;
const PART_COLUMN_OFFSET = 36;
const formatDamage = amount => Math.round(amount).toLocaleString();

export function installPatch8_5(context) {
  if (context.patch8_5) return context.patch8_5;
  const { hud, world } = context;
  let latest = null;
  let remaining = 0;

  const removeRecordDamage = installMethodLayer(world.comboState, 'recordDamage', next => function(target, damage) {
    const total = next.call(this, target, damage);
    if (damage > 0 && this.session.target === target) {
      this.world.emit('comboProgress', target, { total, hits: this.session.totals.get(target).hits });
    }
    return total;
  });

  const removeHudEvent = installMethodLayer(hud, 'event', next => function(event, ...args) {
    if (event.type === 'comboProgress') {
      latest = event;
      remaining = READOUT_SECONDS;
      return;
    }
    if (event.type === 'patch8PartDamage') {
      const actor = world.enemies.find(enemy => enemy.id === event.id);
      if (!actor) return;
      const occupied = new Set(this.numbers.filter(number => number.actor === actor).map(number => number.partSlot));
      let slot = 0;
      while (occupied.has(slot)) slot++;
      const popup = this.addDamageNumber(actor, formatDamage(event.damage), 'damage-number combo-part');
      popup.partSlot = slot;
      popup.offsetX = slot % 2 === 0 ? PART_COLUMN_OFFSET : -PART_COLUMN_OFFSET;
      popup.offsetY = (1 + Math.floor(slot / 2)) * PART_ROW_HEIGHT;
      popup.lifetime = PART_POPUP_SECONDS;
      popup.el.style.color = event.color;
      return;
    }
    if (event.type === 'comboTotal' || event.type === 'hit' && event.patch8Effect || event.popupDamage === 0) return;
    if (event.popupDamage !== undefined) event = { ...event, damage: event.popupDamage };
    return next.call(this, event, ...args);
  });

  const removeHudUpdate = installMethodLayer(hud, 'update', next => function(dt, currentWorld, scene, active = true, ...args) {
    const result = next.call(this, dt, currentWorld, scene, active, ...args);
    if (active && remaining > 0 && currentWorld.comboState.session?.phase !== 'executing') remaining -= dt;
    this.comboGauge?.updateDamage(active && remaining > 0 ? latest : null);
    return result;
  });

  const clearDamage = () => {
    latest = null;
    remaining = 0;
    hud.comboGauge?.updateDamage(null);
  };
  const removeHudReset = installMethodLayer(hud, 'reset', next => function(...args) {
    clearDamage();
    return next.apply(this, args);
  });

  const api = {
    uninstall() {
      removeHudReset();
      removeHudUpdate();
      removeHudEvent();
      removeRecordDamage();
      clearDamage();
      if (context.patch8_5 === api) delete context.patch8_5;
    }
  };
  context.patch8_5 = api;
  return api;
}
