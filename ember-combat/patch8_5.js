import { installMethodLayer } from './src/core/method-layers.js';

const COMBO_READOUT_SECONDS = 2.4;
const PART_POPUP_SECONDS = 0.85;
const PART_POPUP_ROW_HEIGHT = 21;
const PART_POPUP_COLUMN_OFFSET = 36;
const formatPopupDamage = amount => Math.round(amount).toLocaleString();

export function installPatch8_5(context) {
  if (context.patch8_5) return context.patch8_5;
  const { hud, scene, world } = context;
  const combo = world.comboState;
  let latestComboProgress = null;
  let readoutSecondsRemaining = 0;

  const isInputActive = () => Boolean(combo.session && combo.session.phase !== 'executing' && combo.valid());
  const removeComboInputStep = installMethodLayer(world, 'step', next => function(dt, input, ...args) {
    if (!isInputActive()) return next.call(this, dt, input, ...args);
    if (this.equipmentFault || this.equipmentPaused) return false;
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return false;
    }
    this.dodgeHold = 0;
    this.dodgeDir = null;
    combo.prepareInput(input ?? {}, dt);
    return true;
  });
  const removeCameraUpdate = scene?.cameraRig && installMethodLayer(scene.cameraRig, 'update', next => function(...args) {
    if (!isInputActive()) return next.apply(this, args);
  });

  const removeRecordDamage = installMethodLayer(combo, 'recordDamage', next => function(target, damage) {
    const total = next.call(this, target, damage);
    if (damage > 0 && this.session.target === target) {
      this.world.emit('comboProgress', target, { total, hits: this.session.totals.get(target).hits });
    }
    return total;
  });

  const removeHudEvent = installMethodLayer(hud, 'event', next => function(event, ...args) {
    if (event.type === 'comboProgress') {
      latestComboProgress = event;
      readoutSecondsRemaining = COMBO_READOUT_SECONDS;
      return;
    }
    if (event.type === 'patch8PartDamage') {
      const actor = world.enemies.find(enemy => enemy.id === event.id);
      if (!actor) return;
      const occupiedPartSlots = new Set(this.numbers
        .filter(number => number.actor === actor)
        .map(number => number.partSlot));
      let slot = 0;
      while (occupiedPartSlots.has(slot)) slot++;
      const popup = this.addDamageNumber(actor, formatPopupDamage(event.damage), 'damage-number combo-part');
      popup.partSlot = slot;
      popup.offsetX = slot % 2 === 0 ? PART_POPUP_COLUMN_OFFSET : -PART_POPUP_COLUMN_OFFSET;
      popup.offsetY = (1 + Math.floor(slot / 2)) * PART_POPUP_ROW_HEIGHT;
      popup.lifetime = PART_POPUP_SECONDS;
      popup.el.style.color = event.color;
      return;
    }
    if (event.type === 'comboTotal' || (event.type === 'hit' && event.patch8Effect) || event.popupDamage === 0) return;
    if (event.popupDamage !== undefined) event = { ...event, damage: event.popupDamage };
    return next.call(this, event, ...args);
  });

  const removeHudUpdate = installMethodLayer(hud, 'update', next => function(dt, currentWorld, scene, active = true, ...args) {
    const result = next.call(this, dt, currentWorld, scene, active, ...args);
    if (active && readoutSecondsRemaining > 0 && currentWorld.comboState.session?.phase !== 'executing') {
      readoutSecondsRemaining -= dt;
    }
    this.comboGauge?.updateDamage(active && readoutSecondsRemaining > 0 ? latestComboProgress : null);
    return result;
  });

  const clearComboReadout = () => {
    latestComboProgress = null;
    readoutSecondsRemaining = 0;
    hud.comboGauge?.updateDamage(null);
  };
  const removeHudReset = installMethodLayer(hud, 'reset', next => function(...args) {
    clearComboReadout();
    return next.apply(this, args);
  });

  const api = {
    isInputActive,
    uninstall() {
      removeHudReset();
      removeHudUpdate();
      removeHudEvent();
      removeRecordDamage();
      removeCameraUpdate?.();
      removeComboInputStep();
      clearComboReadout();
      if (context.patch8_5 === api) delete context.patch8_5;
    }
  };
  context.patch8_5 = api;
  return api;
}
