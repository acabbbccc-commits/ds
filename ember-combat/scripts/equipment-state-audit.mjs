import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { Rig } from '../src/render/rig.js';
import {
  WEAPONS,
  SHIELDS
} from '../src/data/weapons.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
import {
  PARRY,
  rollClass
} from '../src/data/combat.js';
const dt = 1 / 120;
const empty = {
  move: {
    x: 0,
    y: 0
  },
  pressed: {},
  released: {},
  held: {}
};

export function auditEquipmentStates(weaponId) {
  return Object.keys(ARMOR_SETS).flatMap(armorId => Object.keys(SHIELDS).map(shieldId => {
    let save;
    const storage = {
      getItem: () => save,
      setItem: (_key, value) => {
        save = value;
      }
    };
    const progression = new Progression(storage);
    progression.data.ownedArmor = Object.keys(ARMOR_SETS);
    progression.equip(armorId, 'none');
    progression.data.weaponLevels[weaponId] = 3;
    progression.save();
    const w = new CombatWorld({
      encounter: 'hollow',
      combo: false,
      weapon: weaponId,
      shield: shieldId,
      progression
    });
    const p = w.player;
    const e = w.enemies[0];
    const rig = new Rig(p);
    const flask = rig.flask;
    const states = [];
    w.aiFrozen = true;
    e.x = 15;
    e.z = 15;
    const advance = seconds => {
      for (let t = 0; t < seconds; t += dt) {
        w.step(dt, empty);
      }
    };
    const sample = (phase, extra = {}) => {
      rig.update(0, w.clock);
      rig.root.updateMatrixWorld(true);
      let finite = true;
      rig.root.traverse(o => {
        if (!o.matrixWorld.elements.every(Number.isFinite)) {
          finite = false;
        }
      });
      const row = {
        phase,
        state: p.state,
        hand: p.twoHand ? 'two' : 'one',
        shieldVisible: rig.shield.visible,
        shieldParent: rig.shield.parent === rig.shieldBack ? 'back' : 'hand',
        weaponVisible: rig.weapon.visible,
        flaskVisible: rig.flask.visible,
        finite,
        ...extra
      };
      row.ok = finite && rig.flask === flask && rig.weapon.parent === rig.rHand && row.flaskVisible === (p.state === 'heal') && row.weaponVisible === (p.state !== 'heal') && row.shieldVisible === p.hasShield && row.shieldParent === (p.twoHand ? 'back' : 'hand') && Object.values(extra).every(v => v === true);
      states.push(row);
    };
    sample('equipped');
    w.step(dt, {
      ...empty,
      held: { guard: true }
    });
    sample('guard', { guard: p.guard && p.state === 'guard' });
    w.startMove(e, 'sword.one.light.0');
    const guardData = e.data;
    e.x = p.x;
    e.z = p.z - 1;
    w.hit(e, p, guardData);
    sample('block', { blocked: w.events.some(v => v.type === 'block' && v.id === p.id) });
    e.x = 15;
    e.z = 15;
    const parryBoundaryTrials = [];
    for (const [boundary, elapsed] of [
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
      ]) {
      w.setState(p, 'idle');
      w.setState(e, 'idle');
      p.guard = false;
      p.hp = p.maxHp;
      p.stamina = p.maxStamina;
      const received = w.startParry(p);
      const eventStart = w.events.length;
      let contactTime = null;
      if (received) {
        w.updateActor(p, elapsed);
        e.x = p.x;
        e.z = p.z - 1;
        contactTime = p.time;
        w.hit(e, p, guardData);
        e.x = 15;
        e.z = 15;
      }
      const actual = w.events.slice(eventStart).some(v => v.type === 'parry' && v.id === p.id);
      const expected = SHIELDS[shieldId].canParry && elapsed >= PARRY.start && elapsed < PARRY.end;
      parryBoundaryTrials.push({
        boundary,
        elapsed,
        contactTime,
        received,
        expected,
        actual,
        ok: actual === expected && received === SHIELDS[shieldId].canParry
      });
    }
    w.setState(p, 'idle');
    w.setState(e, 'idle');
    p.hp = p.maxHp;
    p.guard = false;
    p.stamina = p.maxStamina;
    const parry = w.startParry(p);
    if (parry) {
      w.updateActor(p, (PARRY.start + PARRY.end) / 2);
      e.x = p.x;
      e.z = p.z - 1;
      w.hit(e, p, guardData);
      e.x = 15;
      e.z = 15;
    }
    sample('parry', {
      capability: parry === SHIELDS[shieldId].canParry,
      duration: !parry || p.duration === PARRY.duration,
      received: !parry || w.events.some(v => v.type === 'parry' && v.id === p.id),
      window: !parry || p.time > PARRY.start && p.time < PARRY.end
    });
    advance(PARRY.duration + 0.1);
    p.stamina = p.maxStamina;
    w.step(dt, {
      ...empty,
      pressed: { stance: true }
    });
    advance(0.5);
    sample('twoHand', { changed: p.twoHand });
    w.step(dt, {
      ...empty,
      held: { guard: true }
    });
    sample('twoHandGuard', { guard: p.guard });
    w.step(dt, {
      ...empty,
      pressed: { stance: true }
    });
    advance(0.5);
    sample('oneHandReturn', { restored: !p.twoHand });
    w.equip(p, { hasShield: false });
    w.step(dt, {
      ...empty,
      held: { guard: true }
    });
    sample('noShield', {
      noGuard: !p.guard,
      noParry: !w.startParry(p)
    });
    w.equip(p, { hasShield: true });
    p.hp = p.maxHp * 0.4;
    w.step(dt, {
      ...empty,
      pressed: { heal: true }
    });
    advance(0.35);
    sample('heal', { started: p.state === 'heal' });
    advance(1.1);
    sample('healReturn', { recovered: p.hp > p.maxHp * 0.4 && p.state === 'idle' });
    p.stamina = p.maxStamina;
    const canRoll = !!rollClass(p.load);
    const rolled = w.startRoll(p, {
      x: 1,
      z: 0
    });
    advance(0.2);
    sample('roll', {
      capability: rolled === canRoll,
      started: !canRoll || p.state === 'roll'
    });
    advance(1.2);
    sample('rollReturn', { returned: p.state === 'idle' });
    p.stamina = p.maxStamina;
    const moveId = WEAPONS[weaponId].moveIds[0];
    const started = w.startMove(p, moveId);
    rig.update(0, w.clock);
    w.equip(p, { weapon: weaponId });
    sample('attackEquipmentInterrupt', {
      started,
      interrupted: p.state === 'idle' && p.visualJump === 0
    });
    w.startMove(e, 'sword.one.light.0');
    const data = e.data;
    p.poise = 0;
    p.guard = false;
    e.x = p.x;
    e.z = p.z - 1;
    const hp = p.hp;
    w.hit(e, p, data);
    sample('hit', {
      damaged: p.hp < hp,
      staggered: p.state === 'stagger'
    });
    e.x = 15;
    e.z = 15;
    advance(1.2);
    sample('hitReturn', { returned: p.state === 'idle' });
    p.hp = 1;
    p.guard = false;
    e.x = p.x;
    e.z = p.z - 1;
    w.hit(e, p, data);
    advance(0.7);
    sample('death', { dead: p.state === 'dead' && p.hp === 0 });
    const restored = new Progression(storage);
    const restoredWorld = new CombatWorld({
      weapon: weaponId,
      shield: shieldId,
      progression: restored
    });
    const persistence = restored.data.armor === armorId && restored.data.weaponLevels[weaponId] === 3 && restoredWorld.player.armorSet === armorId && restoredWorld.player.defense === p.defense && restoredWorld.player.maxStamina === p.maxStamina;
    rig.dispose();
    return {
      weaponId,
      armorId,
      shieldId,
      states,
      parryBoundaryTrials,
      persistence,
      ok: persistence && states.every(s => s.ok) && parryBoundaryTrials.every(r => r.ok)
    };
  }));
}
