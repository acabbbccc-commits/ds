import { RangedParryState } from '../src/combat/ranged-parry.js';
import { RiposteState } from '../src/combat/riposte.js';
import { ComboState } from '../src/combat/combo.js';
import { StaminaState } from '../src/combat/stamina-rules.js';
import { CombatWorld } from '../src/combat/world.js';
import { MOVES } from '../src/data/moves.js';
import { PARRY } from '../src/data/combat.js';
import {
  attackFrame,
  attackRoot
} from '../src/combat/attack-motion.js';
import { parryCueFor } from '../src/combat/parry-timing.js';
import {
  equipmentCases,
  assertCoverage
} from './equipment-cases.mjs';
export const STEP = 1 / 120;
export const empty = {
  move: {
    x: 0,
    y: 0
  },
  pressed: {},
  released: {},
  held: {}
};

export function caseWorld(c, {offset = 0, lock = false, free = false, origin = {
    x: 0,
    z: 0
  }} = {}) {
  const w = new CombatWorld({ encounter: 'hollow' });
  w.aiFrozen = !free;
  const a = c.actor === 'player' ? w.player : w.enemies[0];
  const receiver = c.actor === 'player' ? w.enemies[0] : w.player;
  w.equip(a, {
    weapon: c.weaponId,
    twoHand: c.hands === 'two',
    armorSet: c.armorId || 'knight',
    hasShield: MOVES[c.moveId].requiresShield ? true : a.hasShield
  });
  for (const actor of [a, receiver]) {
    Object.assign(actor, {
      hp: 100000000,
      maxHp: 100000000,
      stamina: 1000000,
      maxStamina: 1000000,
      maxPoise: 100000000,
      poise: 100000000,
      regenDelay: 100,
      brain: 1000
    });
  }
  Object.assign(a, {
    x: origin.x,
    z: origin.z,
    y: w.ground(origin.x, origin.z),
    angle: 0
  });
  Object.assign(receiver, {
    x: lock ? origin.x : 10,
    z: lock ? 11.5 : 10,
    angle: Math.PI,
    hasShield: true,
    shield: 'kite'
  });
  if (lock) {
    w.lock = w.enemies[0];
  }
  w.startMove(a, c.moveId);
  const stage = (a.data.windows || [a.data])[c.stage - 1];
  const previous = a.data.windows?.[c.stage - 2];
  const begin = previous ? previous.windup + previous.active + STEP : 0;
  while (a.time + STEP < begin) {
    w.step(STEP, empty);
  }
  receiver.x = origin.x + offset;
  receiver.z = origin.z + attackRoot(a.data, stage.windup + stage.active * 0.5) + Math.min(stage.range * 0.65, 1.7);
  receiver.y = w.ground(receiver.x, receiver.z);
  receiver.angle = Math.atan2(a.x - receiver.x, a.z - receiver.z);
  return {
    w,
    a,
    receiver,
    stage
  };
}

export function auditOrange(c, variation = {}) {
  const {w, a, receiver, stage} = caseWorld(c, variation);
  const rows = [];
  let seen = false;
  let frames = 0;
  for (let i = 0; i < Math.ceil((stage.windup + stage.active - a.time) / STEP) + 120; i++) {
    const cue = parryCueFor(w, receiver, [a]);
    if (cue && cue.impact >= stage.windup && cue.impact < stage.windup + stage.active) {
      seen = true;
      if (cue.phase === 'ready' && cue.canInput) {
        const copy = Object.assign(Object.create(CombatWorld.prototype), structuredClone(w));
        copy.staminaState = Object.assign(new StaminaState(copy), copy.staminaState);
        copy.riposteState = Object.assign(new RiposteState(copy), copy.riposteState);
        copy.comboState = Object.assign(new ComboState(copy), copy.comboState);
        copy.rangedParryState = Object.assign(new RangedParryState(copy), copy.rangedParryState);
        copy.drainEvents();
        const attacker = c.actor === 'player' ? copy.player : copy.enemies[0];
        const target = c.actor === 'player' ? copy.enemies[0] : copy.player;
        const contacts = [];
        const originalHit = copy.hit;
        copy.hit = function (from, to, data, ...rest) {
          contacts.push({
            tick: this.clock / STEP,
            worldTime: this.clock,
            attackTime: from.time,
            parryTime: to.time,
            stage: (from.data.windows || [from.data]).indexOf(data) + 1
          });
          return originalHit.call(this, from, to, data, ...rest);
        };
        const receipt = copy.clock;
        if (target.player) {
          copy.step(STEP, {
            ...empty,
            pressed: { parry: true }
          });
        } else {
          copy.startParry(target);
          copy.step(STEP, empty);
        }
        for (let t = 0; t < 1 && !copy.events.some(e => e.type === 'parry' || e.type === 'hit'); t += STEP) {
          copy.step(STEP, empty);
        }
        const events = copy.drainEvents();
        const ok = events.some(e => e.type === 'parry' && e.id === target.id) && !events.some(e => e.type === 'hit' && e.id === target.id);
        rows.push({
          inputTick: receipt / STEP,
          inputReceived: receipt,
          predictedImpact: cue.impact,
          contact: contacts[0],
          hpDelta: target.maxHp - target.hp,
          ok
        });
      }
    }
    w.step(STEP, empty);
    frames++;
    if (a.state !== 'attack' || a.time >= stage.windup + stage.active || receiver.hp < receiver.maxHp) {
      break;
    }
  }
  const excluded = !c.parryable;
  const ok = excluded ? rows.length === 0 : rows.length > 0 && rows.every(r => r.ok && r.contact?.stage === c.stage);
  return {
    ...c,
    variation,
    trials: Math.max(excluded ? frames : 0, rows.length),
    ok,
    seen,
    excluded,
    rows
  };
}

export function auditBoundaries(c) {
  const values = [
    [
      'beforeStart',
      PARRY.start - 1e-7
    ],
    [
      'start',
      PARRY.start
    ],
    [
      'afterStart',
      PARRY.start + 1e-7
    ],
    [
      'middle',
      (PARRY.start + PARRY.end) / 2
    ],
    [
      'beforeEnd',
      PARRY.end - 1e-7
    ],
    [
      'end',
      PARRY.end
    ],
    [
      'afterEnd',
      PARRY.end + 1e-7
    ]
  ];
  const rows = [];
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const [boundary, elapsed] of values) {
      const {w, a, receiver} = caseWorld(c);
      w.setState(receiver, 'idle');
      w.startParry(receiver);
      w.updateActor(receiver, elapsed);
      receiver.x = a.x;
      receiver.z = a.z + 1;
      receiver.angle = Math.PI;
      const stage = (a.data.windows || [a.data])[c.stage - 1];
      const expected = c.parryable && elapsed >= PARRY.start && elapsed < PARRY.end;
      const parryTime = receiver.time;
      w.drainEvents();
      w.hit(a, receiver, stage);
      const actual = w.events.some(e => e.type === 'parry' && e.id === receiver.id);
      rows.push({
        boundary,
        repeat: repeat + 1,
        parryTime,
        elapsed,
        expected,
        actual,
        ok: expected === actual
      });
    }
  }
  return {
    ...c,
    trials: rows.length,
    ok: rows.every(r => r.ok),
    rows
  };
}

export function auditAll({weaponId} = {}) {
  const cases = equipmentCases().filter(c => !weaponId || c.weaponId === weaponId);
  const orange = cases.map(c => auditOrange(c));
  const boundaries = cases.map(c => auditBoundaries(c));
  const coverage = assertCoverage(cases, orange);
  assertCoverage(cases, boundaries);
  return {
    coverage,
    orange,
    boundaries
  };
}
