import { createPatch2Presentation } from './patch2-presentation.js';
import {
  STAMINA_RECOVERY_DELAY_SECONDS,
  STUN_STAMINA_RATIO,
  STUN_DURATION_SECONDS,
  createAttackStaminaBudget,
  maximumPatch2Stamina
} from './patch2-rules.js';
import { WEAPONS } from '../data/weapons.js';
import { PLAYER } from '../data/combat.js';
import { ParryGauge } from '../ui/parry-gauge.js';
import { staminaRecoveryRate } from '../combat/stamina.js';
export const PATCH2_ENABLED = true;
const installed = new WeakMap();
const patch2GaugeWorlds = new Map();
let originalGaugeUpdate;

function updatePatch2Gauge(world, active) {
  const patch = patch2GaugeWorlds.get(world);
  let forecastWorld = world;
  if (patch?.enabled() && world.player.stamina <= 0) {
    forecastWorld = Object.create(world);
    forecastWorld.player = {
      ...world.player,
      stamina: Number.EPSILON
    };
  }
  const result = originalGaugeUpdate.call(this, forecastWorld, active);
  patch?.updateStunGauge(active, !this.el.hidden);
  return result;
}

export function installPatch2({
  world,
  waveButtons,
  document: documentAdapter = globalThis.document,
  enabled = PATCH2_ENABLED
}) {
  if (installed.has(world)) {
    return installed.get(world);
  }
  if (!enabled) {
    return () => {
    };
  }
  const originals = {};
  const descriptors = new Map();
  const normalButtons = [...waveButtons];
  let selected = false;
  let forwardingClick = false;
  let spendingAttack = null;
  let stunActor = null;
  let stunRemaining = 0;
  let stunArmed = true;
  let stunRecovery = false;
  let stunParryTarget = null;
  let permittedStunCost = 0;
  let insideStep = false;
  let playerUpdated = false;
  let recoveryTime = 0;
  let pendingStunRiposte = null;
  let criticalAttempt = 0;
  let startingParry = null;
  const {panel, information, styles, testButtons, dpsButton, stunGauge, stunCopy, stunSegments, setDpsOpen} = createPatch2Presentation(documentAdapter, normalButtons, normalButton => {
    selected = true;
    forwardingClick = true;
    try {
      normalButton.click();
    } finally {
      forwardingClick = false;
    }
  });
  let stunHudActive = false;
  let parryCueVisible = false;
  let lastStunElapsed = -1;
  const navigationButtons = [
    ...testButtons,
    dpsButton
  ];
  waveButtons.push(...navigationButtons);
  const selectNormal = () => {
    if (!forwardingClick) {
      selected = false;
    }
  };
  for (const button of normalButtons) {
    button.addEventListener('click', selectNormal, true);
  }
  function replaceWorldMethod(name, implementation) {
    originals[name] = world[name];
    descriptors.set(name, Object.getOwnPropertyDescriptor(world, name));
    world[name] = implementation;
  }
  function isPatch2Wave() {
    return selected && world.waveMode;
  }
  function isStunned(combatant = world.player) {
    return isPatch2Wave() && combatant === stunActor && stunRemaining > 0;
  }
  if (!patch2GaugeWorlds.size) {
    originalGaugeUpdate = ParryGauge.prototype.update;
    ParryGauge.prototype.update = updatePatch2Gauge;
  }
  patch2GaugeWorlds.set(world, {
    enabled: isPatch2Wave,
    updateStunGauge(active, cueVisible) {
      stunHudActive = active;
      parryCueVisible = cueVisible;
      refreshStunGauge();
    }
  });
  function refreshStunGauge() {
    stunGauge.hidden = !stunHudActive || !isStunned() || world.player.hp <= 0 || world.finished;
    stunCopy.hidden = parryCueVisible;
    const remaining = Math.max(0, Math.min(STUN_DURATION_SECONDS, stunRemaining));
    stunGauge.setAttribute('aria-valuenow', remaining.toFixed(2));
    stunGauge.setAttribute('aria-valuetext', `スタン残り${ remaining.toFixed(1) }秒`);
    const elapsed = Math.max(0, Math.ceil((1 - remaining / STUN_DURATION_SECONDS) * stunSegments.length - 0.5));
    if (elapsed !== lastStunElapsed) {
      for (let i = 0; i < stunSegments.length; i++) {
        stunSegments[i].setAttribute('class', `patch2-stun-tick${ i < elapsed ? ' elapsed' : '' }`);
      }
      lastStunElapsed = elapsed;
    }
    if (stunActor) {
      stunActor.patch2StunRemaining = stunRemaining;
    }
  }
  function clearStun() {
    if (stunActor) {
      delete stunActor.patch2StunRemaining;
      if (stunRemaining > 0 || stunRecovery || !Number.isFinite(stunActor.regenDelay)) {
        stunActor.regenDelay = 0;
      }
    }
    stunActor = null;
    stunRemaining = 0;
    stunArmed = true;
    stunRecovery = false;
    stunParryTarget = null;
    pendingStunRiposte = null;
    recoveryTime = 0;
    refreshStunGauge();
  }
  function findStunRiposteOpening() {
    const parriedEnemy = stunParryTarget;
    return parriedEnemy && parriedEnemy.hp > 0 && parriedEnemy.canRiposte !== false && parriedEnemy.state === 'parried' && parriedEnemy.data.parriedBy === world.player.id && parriedEnemy.time < parriedEnemy.duration;
  }
  function enforceStun() {
    const combatant = world.player;
    if (!isStunned(combatant)) {
      return;
    }
    const riposte = combatant.state === 'critical' && combatant.data.kind === 'riposte' && combatant.data.target === stunParryTarget;
    if (['attack', 'guard', 'roll', 'backstep', 'kick', 'heal', 'item', 'cast', 'stance'].includes(combatant.state) || combatant.state === 'critical' && !riposte) {
      world.setState(combatant, 'idle');
    }
    combatant.guard = false;
    combatant.speed = 0;
    combatant.visualJump = 0;
    world.attackHolds = {};
    world.dodgeHold = 0;
    world.dodgeDir = null;
    world.pendingWeaponSwitches = world.pendingShieldSwitches = world.pendingArmorSwitches = 0;
    if (world.buffer && world.buffer.action !== 'parry' && !(world.buffer.action === 'light' && findStunRiposteOpening())) {
      world.buffer = null;
    }
    combatant.regenDelay = stunRemaining;
  }
  function observeStamina() {
    const combatant = world.player;
    if (isPatch2Wave()) {
      combatant.stamina = Math.max(0, combatant.stamina);
    }
    if (!isPatch2Wave() || combatant.hp <= 0) {
      if (stunActor) {
        clearStun();
      }
      return;
    }
    if (stunActor !== combatant) {
      clearStun();
      stunActor = combatant;
    }
    if (!isStunned(combatant)) {
      if (combatant.stamina > combatant.maxStamina * STUN_STAMINA_RATIO) {
        stunArmed = true;
      } else if (stunArmed) {
        stunRemaining = STUN_DURATION_SECONDS;
        stunArmed = false;
        stunRecovery = false;
        if (!permittedStunCost) {
          stunParryTarget = null;
        }
        world.buffer = null;
        world.emit('stunStarted', combatant, {
          duration: STUN_DURATION_SECONDS,
          threshold: combatant.maxStamina * STUN_STAMINA_RATIO
        });
      }
    }
    enforceStun();
    refreshStunGauge();
  }
  function advanceStun(deltaTime) {
    observeStamina();
    recoveryTime = stunRecovery ? deltaTime : 0;
    if (isStunned()) {
      const blocked = Math.min(deltaTime, stunRemaining);
      stunRemaining = Math.max(0, stunRemaining - deltaTime);
      if (stunRemaining < 1e-9) {
        stunRemaining = 0;
        stunRecovery = true;
        world.player.regenDelay = 0;
        recoveryTime = Math.max(0, deltaTime - blocked);
        world.emit('stunEnded', world.player);
      } else {
        world.player.regenDelay = stunRemaining;
      }
    }
    refreshStunGauge();
  }
  function recoverAfterStun(combatant, deltaTime) {
    if (!isPatch2Wave() || combatant !== world.player || !stunRecovery || isStunned(combatant) || combatant.hp <= 0) {
      return;
    }
    const rate = staminaRecoveryRate(combatant);
    combatant.stamina = Math.min(combatant.maxStamina, combatant.stamina + rate * deltaTime);
    combatant.regenDelay = 0;
  }
  function rejectStun(combatant, action) {
    world.emit('actionRejected', combatant, {
      reason: 'スタン中',
      action,
      state: combatant.state
    });
    return false;
  }
  function maximumStaminaForLoadout(combatant, patched = true) {
    const base = world.progression?.stats().maxStamina ?? PLAYER.stamina;
    return maximumPatch2Stamina(base, combatant.ring, patched);
  }
  function truncateUnfundedComboHits(combatant) {
    const data = combatant.data;
    const budget = data.patch2Stamina;
    if (!budget || budget.paid >= data.windows.length) {
      return;
    }
    data.duration = combatant.duration = data.windows[budget.paid].poseStart;
    data.windows = data.windows.slice(0, budget.paid);
    data.cost = budget.perHit * budget.paid;
  }
  replaceWorldMethod('reset', function (options = this.options) {
    clearStun();
    setDpsOpen(false);
    if (options.mode !== 'wave') {
      selected = false;
    }
    const result = originals.reset.call(this, options);
    if (isPatch2Wave()) {
      this.player.stamina = this.player.maxStamina = maximumStaminaForLoadout(this.player);
    }
    return result;
  });
  replaceWorldMethod('equip', function (combatant, changes) {
    observeStamina();
    if (isStunned(combatant)) {
      return rejectStun(combatant, 'equip');
    }
    const stamina = combatant.stamina;
    const result = originals.equip.call(this, combatant, changes);
    if (isPatch2Wave() && combatant === this.player) {
      combatant.maxStamina = maximumStaminaForLoadout(combatant);
      combatant.stamina = Math.min(stamina, combatant.maxStamina);
    }
    return result;
  });
  replaceWorldMethod('spend', function (combatant, cost) {
    observeStamina();
    const budget = spendingAttack?.actor === combatant ? spendingAttack : null;
    const required = budget ? cost * budget.multiplier / budget.hits : cost;
    if (isPatch2Wave() && combatant === this.player && (permittedStunCost || criticalAttempt && !budget && required === 20)) {
      return true;
    }
    if (isStunned(combatant)) {
      return rejectStun(combatant, 'spend');
    }
    if (selected && this.waveMode && combatant === this.player && combatant.stamina < required) {
      this.emit('actionRejected', combatant, {
        reason: 'スタミナ不足',
        state: combatant.state,
        required,
        available: combatant.stamina
      });
      return false;
    }
    const spent = originals.spend.call(this, combatant, required);
    if (spent && isPatch2Wave() && combatant === this.player) {
      stunRecovery = false;
      combatant.regenDelay = STAMINA_RECOVERY_DELAY_SECONDS;
      if (startingParry !== combatant) {
        observeStamina();
      }
    }
    if (spent && budget) {
      budget.perHit = required;
      budget.total = cost * budget.multiplier;
    }
    return spent;
  });
  replaceWorldMethod('startMove', function (combatant, moveId) {
    observeStamina();
    if (isStunned(combatant)) {
      return rejectStun(combatant, 'attack');
    }
    const previous = spendingAttack;
    const applies = selected && this.waveMode && combatant === this.player;
    const budget = applies ? createAttackStaminaBudget(combatant, moveId) : null;
    spendingAttack = budget;
    try {
      const started = originals.startMove.call(this, combatant, moveId);
      if (started && budget) {
        combatant.data.cost = budget.total;
        if (budget.halfPower) {
          for (const frame of [
              combatant.data,
              ...combatant.data.windows || []
            ]) {
            frame.ar *= 0.5;
          }
        }
        if (combatant.data.windows) {
          combatant.data.patch2Stamina = {
            perHit: budget.perHit,
            paid: 1
          };
          for (const frame of combatant.data.windows) {
            frame.cost = budget.perHit;
          }
        }
      }
      observeStamina();
      return started;
    } finally {
      spendingAttack = previous;
    }
  });
  replaceWorldMethod('updateActor', function (combatant, deltaTime) {
    const player = isPatch2Wave() && combatant === this.player;
    if (player) {
      if (!insideStep) {
        advanceStun(deltaTime);
      }
      playerUpdated = true;
      enforceStun();
    }
    const data = combatant.data;
    const budget = data.patch2Stamina;
    if (combatant === this.player && combatant.state === 'attack' && budget) {
      while (budget.paid < data.windows.length && combatant.time + deltaTime >= data.windows[budget.paid].poseStart) {
        if (!this.spend(combatant, budget.perHit)) {
          truncateUnfundedComboHits(combatant);
          break;
        }
        budget.paid++;
      }
    }
    if (player && (isStunned(combatant) || stunRecovery)) {
      combatant.regenDelay = Infinity;
    }
    const result = originals.updateActor.call(this, combatant, deltaTime);
    if (player) {
      recoverAfterStun(combatant, recoveryTime);
    }
    observeStamina();
    return result;
  });
  replaceWorldMethod('controls', function (input, deltaTime, cameraYaw) {
    observeStamina();
    const combatant = this.player;
    const stamina = combatant.stamina;
    const position = {
      x: combatant.x,
      z: combatant.z
    };
    if (pendingStunRiposte && pendingStunRiposte !== combatant.data) {
      pendingStunRiposte = null;
    }
    const opening = isPatch2Wave() && findStunRiposteOpening();
    const stunParry = isPatch2Wave() && combatant.state === 'parry' && combatant.data.patch2StunParry;
    if (input.pressed?.light && (opening || stunParry)) {
      if (opening) {
        this.queue('light', {
          x: 0,
          z: 0
        });
      } else {
        pendingStunRiposte = combatant.data;
      }
      input = {
        ...input,
        pressed: {
          ...input.pressed,
          light: false
        },
        held: {
          ...input.held,
          light: false
        },
        released: {
          ...input.released,
          light: false
        }
      };
    }
    if (this.buffer?.action === 'light' && opening) {
      this.buffer.at = this.clock;
    }
    if (isStunned(combatant)) {
      enforceStun();
      input = {
        ...input,
        move: {
          x: 0,
          y: 0
        },
        actionMove: undefined,
        dodgeMove: undefined,
        pressed: {
          parry: input.pressed?.parry,
          lock: input.pressed?.lock
        },
        held: {},
        released: {}
      };
    }
    const result = originals.controls.call(this, input, deltaTime, cameraYaw);
    if (input.pressed?.light && combatant.state === 'parry' && combatant.data.patch2StunParry) {
      pendingStunRiposte = combatant.data;
    }
    if (isPatch2Wave() && combatant.stamina < stamina && combatant.regenDelay === 0.4) {
      stunRecovery = false;
      combatant.regenDelay = STAMINA_RECOVERY_DELAY_SECONDS;
    }
    observeStamina();
    if (isStunned(combatant) && combatant.state !== 'critical') {
      combatant.x = position.x;
      combatant.z = position.z;
    }
    return result;
  });
  replaceWorldMethod('hit', function (attacker, target, ...args) {
    observeStamina();
    const stamina = target.stamina;
    const parryData = target.data;
    const parrying = isPatch2Wave() && target === this.player && target.state === 'parry' && (isStunned(target) || parryData.patch2StunParry);
    const result = originals.hit.call(this, attacker, target, ...args);
    if (isPatch2Wave() && target === this.player && target.stamina < stamina && target.regenDelay === 0.65) {
      stunRecovery = false;
      target.regenDelay = STAMINA_RECOVERY_DELAY_SECONDS;
    }
    if (parrying && attacker.state === 'parried' && attacker.data.parriedBy === target.id) {
      stunParryTarget = attacker;
      if (pendingStunRiposte === parryData) {
        pendingStunRiposte = null;
        if (findStunRiposteOpening()) {
          this.queue('light', {
            x: 0,
            z: 0
          });
        }
      }
    }
    observeStamina();
    return result;
  });
  replaceWorldMethod('queue', function (action, dir) {
    observeStamina();
    if (isStunned() && action !== 'parry' && !(action === 'light' && findStunRiposteOpening())) {
      return rejectStun(this.player, action);
    }
    return originals.queue.call(this, action, dir);
  });
  replaceWorldMethod('startAttack', function (combatant, kind = 'light') {
    observeStamina();
    if (isStunned(combatant) && !(kind === 'light' && findStunRiposteOpening())) {
      return rejectStun(combatant, 'attack');
    }
    if (isPatch2Wave() && combatant === this.player && kind === 'light') {
      criticalAttempt++;
      try {
        return originals.startAttack.call(this, combatant, kind);
      } finally {
        criticalAttempt--;
      }
    }
    return originals.startAttack.call(this, combatant, kind);
  });
  replaceWorldMethod('startCritical', function (combatant, target, kind) {
    observeStamina();
    if (isStunned(combatant) && !(kind === 'riposte' && target === stunParryTarget && findStunRiposteOpening())) {
      return rejectStun(combatant, 'critical');
    }
    return originals.startCritical.call(this, combatant, target, kind);
  });
  replaceWorldMethod('startParry', function (combatant) {
    observeStamina();
    const allowed = isStunned(combatant);
    const free = isPatch2Wave() && combatant === this.player;
    const previousParry = startingParry;
    startingParry = combatant;
    if (free) {
      permittedStunCost++;
    }
    try {
      const result = originals.startParry.call(this, combatant);
      observeStamina();
      if (result && combatant === this.player && (allowed || isStunned(combatant))) {
        combatant.data.patch2StunParry = true;
      }
      return result;
    } finally {
      startingParry = previousParry;
      if (free) {
        permittedStunCost--;
      }
    }
  });
  for (const name of ['startRoll', 'kick', 'heal', 'useItem', 'applyItem']) {
    replaceWorldMethod(name, function (combatant, ...args) {
      observeStamina();
      if (isStunned(combatant)) {
        return rejectStun(combatant, name);
      }
      const result = originals[name].call(this, combatant, ...args);
      observeStamina();
      return result;
    });
  }
  replaceWorldMethod('step', function (deltaTime, ...args) {
    if (!isPatch2Wave() || this.equipmentFault || this.equipmentPaused || this.knightDrill?.mode === 'preview' || this.enemyDrill?.mode === 'preview') {
      return originals.step.call(this, deltaTime, ...args);
    }
    advanceStun(deltaTime);
    insideStep = true;
    playerUpdated = false;
    try {
      const result = originals.step.call(this, deltaTime, ...args);
      if (!playerUpdated) {
        recoverAfterStun(this.player, recoveryTime);
      }
      observeStamina();
      return result;
    } finally {
      insideStep = false;
    }
  });
  function uninstall() {
    if (installed.get(world) !== uninstall) {
      return;
    }
    if (world.player.state === 'attack') {
      truncateUnfundedComboHits(world.player);
    }
    if (isPatch2Wave()) {
      const combatant = world.player;
      combatant.maxStamina = maximumStaminaForLoadout(combatant, false);
      combatant.stamina = Math.min(combatant.stamina, combatant.maxStamina);
      if (combatant.regenDelay > PLAYER.regenDelay && combatant.regenDelay <= STAMINA_RECOVERY_DELAY_SECONDS) {
        combatant.regenDelay = PLAYER.regenDelay;
      }
    }
    clearStun();
    selected = false;
    for (const button of normalButtons) {
      button.removeEventListener('click', selectNormal, true);
    }
    for (const button of navigationButtons) {
      button.onclick = null;
      const index = waveButtons.indexOf(button);
      if (index >= 0) {
        waveButtons.splice(index, 1);
      }
    }
    if (navigationButtons.includes(documentAdapter.activeElement)) {
      normalButtons[0]?.focus();
    }
    panel.remove();
    information.remove();
    styles.remove();
    stunGauge.remove();
    patch2GaugeWorlds.delete(world);
    if (!patch2GaugeWorlds.size && ParryGauge.prototype.update === updatePatch2Gauge) {
      ParryGauge.prototype.update = originalGaugeUpdate;
    }
    for (const [name, descriptor] of descriptors) {
      if (descriptor) {
        Object.defineProperty(world, name, descriptor);
      } else {
        delete world[name];
      }
    }
    installed.delete(world);
  }
  installed.set(world, uninstall);
  return uninstall;
}
