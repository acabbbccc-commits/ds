import * as THREE from 'three';
import { Rig } from '../src/render/rig.js';
import {
  WEAPONS,
  SHIELDS
} from '../src/data/weapons.js';
import {
  MOVES,
  ENEMY_ACTIONS,
  RANGE_CHANGES
} from '../src/data/moves.js';
import { attackSweep } from '../src/combat/attack-motion.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
import { PARRY } from '../src/data/combat.js';
import { parryCueFor } from '../src/combat/parry-timing.js';
import { CombatWorld } from '../src/combat/world.js';
import { ComboState } from '../src/combat/combo.js';
import { StaminaState } from '../src/combat/stamina-rules.js';
import { RangedParryState } from '../src/combat/ranged-parry.js';
import { RiposteState } from '../src/combat/riposte.js';
import {
  equipmentCases,
  enemyCases,
  shieldCases
} from './equipment-cases.mjs';
import { validateCatalog } from '../src/combat/equipment-validation.js';
import { MOTIONS } from '../src/render/motion-registry.js';
import { reportEquipmentError } from '../src/ui/equipment-diagnostics.js';
import {
  caseWorld,
  auditAll,
  STEP,
  empty
} from './equipment-audit.mjs';
import { auditEquipmentStates } from './equipment-state-audit.mjs';

export function installEquipmentQA(e) {
  Object.defineProperty(navigator, 'getGamepads', { value: () => [] });
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true
  });
  renderer.setSize(240, 220);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(2502706);
  scene.add(new THREE.HemisphereLight(16777215, 7037525, 3));
  const light = new THREE.DirectionalLight(16777215, 3);
  light.position.set(2, 5, 4);
  scene.add(light);
  const grid = new THREE.GridHelper(10, 20, 8094587, 4805195);
  scene.add(grid);
  const camera = new THREE.OrthographicCamera(-2.8, 2.8, 2.57, -2.57, 0.1, 40);
  const w = e.world;
  const originalEmit = w.emit;
  const originalHit = w.hit;
  w.emit = function (type, a, extra) {
    if (this.qaInput && ['hit', 'parry', 'block', 'actionRejected'].includes(type)) {
      this.qaInput.events.push({
        type,
        id: a?.id,
        ...extra
      });
      if (type === 'parry' && a.id === this.qaInput.receiverId || type === 'hit' && a.id === this.qaInput.receiverId) {
        this.qaInput.done = true;
      }
    }
    return originalEmit.call(this, type, a, extra);
  };
  w.hit = function (a, b, data, ...args) {
    if (this.qaInput) {
      this.qaInput.contacts.push({
        attackTime: a.time,
        parryTime: b.time,
        parryState: b.state,
        clock: this.clock,
        tick: this.clock / STEP,
        stage: (a.data.windows || [a.data]).indexOf(data) + 1
      });
    }
    return originalHit.call(this, a, b, data, ...args);
  };
  addEventListener('keydown', event => {
    if (event.code === 'KeyR' && w.qaInput) {
      w.qaInput.keyReceived = performance.now();
      w.qaInput.keyEvent = {
        repeat: event.repeat,
        target: event.target.tagName,
        trusted: event.isTrusted
      };
    }
  });
  w.controls = function (frame, dt, yaw) {
    if (this.qaInput && frame.pressed?.parry) {
      const q = this.qaInput;
      q.inputs.push({
        clock: this.clock,
        signal: q.signal,
        dispatchAt: q.dispatchAt
      });
      if (q.dispatchAt) {
        q.received = performance.now();
        q.receivedClock = this.clock;
        q.appliedActorTime = (q.attackerPlayer ? this.player : this.enemies[0]).time;
      } else {
        q.unexpectedInputs++;
      }
    }
    if (this.qaInput && !this.qaInput.receiverPlayer && frame.pressed?.parry) {
      this.startParry(this.enemies[0]);
      frame = {
        ...frame,
        pressed: {
          ...frame.pressed,
          parry: false
        }
      };
    }
    return CombatWorld.prototype.controls.call(this, frame, dt, yaw);
  };
  w.step = function (dt, frame, yaw) {
    const q = this.qaInput;
    if (q) {
      if (q.exactBoundary) {
        if (!frame.pressed?.parry) {
          return false;
        }
        const attacker = q.attackerPlayer ? this.player : this.enemies[0];
        const receiver = q.receiverPlayer ? this.player : this.enemies[0];
        this.controls(frame, 0, yaw);
        if (receiver.state !== 'parry') {
          throw new Error('Native boundary input did not enter parry');
        }
        this.updateActor(receiver, q.elapsed);
        this.updateActor(attacker, 0);
        q.done = true;
        return true;
      }
      const a = q.attackerPlayer ? this.player : this.enemies[0];
      const receiver = q.receiverPlayer ? this.player : this.enemies[0];
      const cue = parryCueFor(this, receiver, [a]);
      const stage = (a.data.windows || [a.data])[q.stage - 1];
      const impact = cue?.impact;
      const closes = impact - PARRY.start - (receiver.player ? 0 : STEP);
      const ready = q.parryable ? cue?.phase === 'ready' && impact >= stage.windup && impact < stage.windup + stage.active : a.time >= q.physicalImpact - 0.24;
      if (q.armed && ready && (!q.parryable || q.zone === 'middle' ? !q.parryable || cue?.progress >= (cue.orangeStart + cue.orangeEnd) / 2 : q.zone !== 'late' || a.time + STEP > closes + 1e-8)) {
        q.signal = true;
        q.cue = cue;
        q.hold = !q.realtime;
      }
      if (q.hold && !frame.pressed?.parry) {
        return false;
      }
      if (q.signal && frame.pressed?.parry) {
        q.armed = false;
        q.hold = false;
      }
    }
    return CombatWorld.prototype.step.call(this, dt, frame, yaw);
  };
  function inputCase(c, zone = 'early', realtime = false, lock = false) {
    e.start();
    e.input.previous = {};
    const f = caseWorld(c, { lock });
    Object.assign(w, f.w);
    w.qaInput = {
      stage: c.stage,
      attackerPlayer: c.actor === 'player',
      receiverPlayer: c.actor !== 'player',
      receiverId: f.receiver.id,
      parryable: c.parryable,
      zone,
      realtime,
      started: performance.now(),
      parryBounds: {
        start: PARRY.start,
        end: PARRY.end
      },
      inputs: [],
      unexpectedInputs: 0,
      frameIntervals: [],
      armed: true,
      signal: false,
      hold: false,
      events: [],
      contacts: []
    };
    if (!c.parryable) {
      const shadow = Object.assign(Object.create(CombatWorld.prototype), structuredClone(f.w));
      shadow.staminaState = Object.assign(new StaminaState(shadow), shadow.staminaState);
      shadow.rangedParryState = Object.assign(new RangedParryState(shadow), shadow.rangedParryState);
      shadow.riposteState = Object.assign(new RiposteState(shadow), shadow.riposteState);
      shadow.comboState = Object.assign(new ComboState(shadow), shadow.comboState);
      const source = c.actor === 'player' ? shadow.player : shadow.enemies[0];
      let impact;
      shadow.hit = function (from, to, data, ...args) {
        impact = from.time;
        return CombatWorld.prototype.hit.call(this, from, to, data, ...args);
      };
      for (let i = 0; i < 1200 && impact === undefined; i++) {
        shadow.step(STEP, empty);
      }
      if (impact === undefined) {
        throw new Error(`No physical contact for ${ c.key }`);
      }
      w.qaInput.physicalImpact = impact;
    }
    w.timeScale = realtime ? 1 : 8;
    e.scene.bind(w);
    e.equipmentLab.panel.hidden = true;
    return w.qaInput;
  }
  function inputBoundaryCase(c, elapsed) {
    e.start();
    e.input.previous = {};
    const f = caseWorld(c);
    Object.assign(w, f.w);
    const time = f.stage.windup + f.stage.active * 0.5;
    f.a.time = time;
    f.a.angle = 0;
    const bearing = f.stage.motion === 'slash' ? attackSweep(f.stage, time) : 0;
    f.receiver.x = f.a.x + Math.sin(bearing);
    f.receiver.z = f.a.z + Math.cos(bearing);
    f.receiver.y = f.a.y;
    f.receiver.angle = Math.atan2(f.a.x - f.receiver.x, f.a.z - f.receiver.z);
    w.qaInput = {
      stage: c.stage,
      exactBoundary: true,
      elapsed,
      attackerPlayer: c.actor === 'player',
      receiverPlayer: c.actor !== 'player',
      receiverId: f.receiver.id,
      parryable: c.parryable,
      started: performance.now(),
      parryBounds: {
        start: PARRY.start,
        end: PARRY.end
      },
      inputs: [],
      unexpectedInputs: 0,
      frameIntervals: [],
      signal: true,
      events: [],
      contacts: []
    };
    w.timeScale = 1;
    e.scene.bind(w);
    e.equipmentLab.panel.hidden = true;
    return w.qaInput;
  }
  function sheet(weaponId, armorId) {
    const cases = equipmentCases().filter(c => c.weaponId === weaponId && c.actor === 'player');
    const canvas = document.createElement('canvas');
    canvas.width = 240 * 12;
    canvas.height = cases.length * 246 + 40;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#131b1d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#ddd';
    ctx.fillText(`${ weaponId } / ${ armorId } / each cell: player (left), enemy (right)`, 12, 28);
    const poses = [];
    for (const [row, c] of cases.entries()) {
      const pair = ['player', 'enemy'].map(actor => {
        const f = caseWorld({
          ...c,
          actor,
          armorId
        });
        const r = new Rig(f.a);
        scene.add(r.root);
        const d = f.stage;
        const times = {
          prepare: (d.poseStart || 0) + (d.windup - (d.poseStart || 0)) * 0.7,
          start: d.windup,
          middle: d.windup + d.active * 0.5,
          end: d.windup + d.active - 0.000001,
          recover: d.windup + d.active + d.recovery * 0.5,
          return: f.a.duration + 0.000001
        };
        return {
          ...f,
          r,
          actor,
          times
        };
      });
      const d = pair[0].stage;
      const phases = {
        prepare: (d.poseStart || 0) + (d.windup - (d.poseStart || 0)) * 0.7,
        start: d.windup,
        middle: d.windup + d.active * 0.5,
        end: d.windup + d.active - 0.000001,
        recover: d.windup + d.active + d.recovery * 0.5,
        return: pair[0].a.duration + 0.000001
      };
      let column = 0;
      for (const [phase, time] of Object.entries(phases)) {
        for (const view of ['front', 'side']) {
          for (const [i, f] of pair.entries()) {
            f.a.x = view === 'front' ? i ? 1.25 : -1.25 : 0;
            f.a.z = view === 'side' ? i ? -1.25 : 1.25 : 0;
            f.a.y = 0;
            const actorTime = f.times[phase];
            if (phase === 'return') {
              f.w.setState(f.a, 'idle');
            } else {
              f.a.time = actorTime;
            }
            f.r.update(0, actorTime);
            f.r.root.updateMatrixWorld(true);
            let finite = true;
            let meshes = 0;
            f.r.root.traverse(o => {
              if (o.isMesh && o.visible) {
                meshes++;
              }
              if (!o.matrixWorld.elements.every(Number.isFinite)) {
                finite = false;
              }
            });
            const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(f.r.weapon.getWorldQuaternion(new THREE.Quaternion()));
            poses.push({
              ...c,
              armorId,
              actor: f.actor,
              phase,
              view,
              time: actorTime,
              finite,
              meshes,
              weaponDirection: direction.toArray(),
              weaponPosition: f.r.weapon.getWorldPosition(new THREE.Vector3()).toArray(),
              joints: Object.fromEntries(['body', 'spine', 'rArm', 'lArm', 'rElbow', 'lElbow', 'rLeg', 'lLeg', 'rKnee', 'lKnee'].map(k => [
                k,
                f.r[k].quaternion.toArray()
              ]))
            });
          }
          camera.position.set(view === 'front' ? 0 : 7, 2.3, view === 'front' ? 7 : 0);
          camera.lookAt(0, 1.3, 0);
          renderer.render(scene, camera);
          const x = column++ * 240;
          const y = 40 + row * 246;
          ctx.drawImage(renderer.domElement, x, y);
          ctx.fillStyle = '#ddd';
          ctx.font = '12px sans-serif';
          ctx.fillText(`${ c.moveId } / ${ c.hands } / #${ c.stage }`, x + 4, y + 229);
          ctx.fillText(`${ phase } / ${ view }`, x + 4, y + 242);
        }
      }
      for (const f of pair) {
        scene.remove(f.r.root);
        f.r.dispose();
      }
    }
    return {
      weaponId,
      armorId,
      cases: cases.length,
      ok: poses.every(p => p.finite && p.meshes > 0),
      poses,
      image: canvas.toDataURL('image/png')
    };
  }
  function shields() {
    return shieldCases().map(c => {
      const p = new CombatWorld({
        weapon: c.weaponId,
        shield: c.shieldId
      }).player;
      const rig = new Rig(p);
      const w = new CombatWorld();
      p.guard = true;
      p.state = 'guard';
      rig.update(0, 0);
      const front = rig.shield.getWorldQuaternion(new THREE.Quaternion());
      p.twoHand = true;
      rig.update(0, 0);
      const back = rig.shield.parent === rig.shieldBack;
      p.twoHand = false;
      rig.update(0, 0);
      const restored = rig.shield.parent === rig.lHand;
      w.setState(p, 'idle');
      const parry = w.startParry(p);
      rig.dispose();
      return {
        ...c,
        front: front.toArray(),
        back,
        restored,
        parry,
        ok: back && restored && parry === c.canParry
      };
    });
  }
  function enemies() {
    return enemyCases().map(c => {
      const f = new CombatWorld({ encounter: c.type });
      const a = f.enemies[0];
      const r = new Rig(a);
      f.aiFrozen = true;
      f.player.x = 10;
      f.player.z = 10;
      f.startMove(a, c.moveId);
      const stages = a.data.windows || [a.data];
      const poses = [];
      for (const [i, d] of stages.entries()) {
        for (const t of [
            d.poseStart || 0,
            d.windup,
            d.windup + d.active * 0.5,
            d.windup + d.active,
            d.windup + d.active + d.recovery * 0.5
          ]) {
          a.time = t;
          r.update(0, t);
          r.root.updateMatrixWorld(true);
          let finite = true;
          r.root.traverse(o => {
            if (!o.matrixWorld.elements.every(Number.isFinite)) {
              finite = false;
            }
          });
          poses.push({
            stage: i + 1,
            t,
            finite
          });
        }
      }
      r.dispose();
      return {
        ...c,
        trials: poses.length,
        poses,
        ok: poses.every(p => p.finite)
      };
    });
  }
  function faults() {
    const results = [];
    const defects = [
      [
        'WEAPON_MOVESET_MISSING',
        weapon => {
          weapon.moveIds = [];
        }
      ],
      [
        'WEAPON_MOVESET_MISSING',
        weapon => {
          delete weapon.moveIds;
        }
      ],
      [
        'MOVE_NOT_FOUND',
        weapon => {
          weapon.moveIds.push('missing.move');
        }
      ],
      [
        'MOVE_MOTION_MISSING',
        (_w, move) => {
          move.motionId = '';
        }
      ],
      [
        'MOTION_NOT_REGISTERED',
        (_w, move) => {
          move.motionId = 'missing.motion';
        }
      ],
      [
        'MOTION_NOT_REGISTERED',
        (_w, move) => {
          move.motionId = 'toString';
        }
      ],
      [
        'MOVE_MOTION_MISSING',
        (_w, move) => {
          move.sequence.at(-1).motionId = '';
        }
      ],
      [
        'MOVE_MOTION_MISSING',
        (_w, move) => {
          move.sequence[1].motionId = '';
        }
      ],
      [
        'WEAPON_REQUIRED_MOVE_MISSING',
        weapon => {
          delete weapon.requiredMoves.two;
        }
      ]
    ];
    for (const type of ['player', 'blackKnight', 'heavyMace']) {
      for (const [code, breakData] of defects) {
        const w = new CombatWorld({ encounter: type === 'player' ? 'hollow' : type });
        const a = type === 'player' ? w.player : w.enemies[0];
        w.equip(a, { weapon: 'blackKnightSword' });
        const originalWeapon = WEAPONS.blackKnightSword;
        const originalMove = MOVES['blackKnight.combo'];
        const weapon = structuredClone(originalWeapon);
        const move = structuredClone(originalMove);
        breakData(weapon, move);
        WEAPONS.blackKnightSword = weapon;
        MOVES['blackKnight.combo'] = move;
        const before = {
          state: a.state,
          stamina: a.stamina,
          x: a.x,
          z: a.z
        };
        let error;
        let oldKept = false;
        try {
          const b = new CombatWorld();
          const old = b.player.weapon;
          try {
            b.equip(b.player, { weapon: 'blackKnightSword' });
          } catch {
            oldKept = b.player.weapon === old;
          }
          try {
            w.startMove(a, 'blackKnight.combo');
          } catch (cause) {
            error = cause;
            reportEquipmentError(cause, w);
          }
          const panel = document.getElementById('equipment-error-panel');
          const unchanged = Object.entries(before).every(([k, v]) => a[k] === v);
          const clock = w.clock;
          w.step(STEP, empty);
          results.push({
            type,
            code,
            actual: error?.code,
            oldKept,
            unchanged,
            stopped: w.clock === clock,
            panel: panel?.textContent,
            ok: error?.code === code && oldKept && unchanged && w.clock === clock && panel.textContent.includes(code) && panel.textContent.includes('修正:')
          });
        } finally {
          WEAPONS.blackKnightSword = originalWeapon;
          MOVES['blackKnight.combo'] = originalMove;
        }
      }
    }
    for (const type of ['player', 'blackKnight', 'heavyMace']) {
      const w = new CombatWorld({ encounter: type === 'player' ? 'hollow' : type });
      const a = type === 'player' ? w.player : w.enemies[0];
      w.equip(a, { weapon: 'sword' });
      let error;
      try {
        w.startMove(a, 'blackKnight.combo');
      } catch (cause) {
        error = cause;
        reportEquipmentError(cause, w);
      }
      results.push({
        type,
        code: 'MOVE_NOT_ALLOWED_FOR_WEAPON',
        actual: error?.code,
        ok: error?.code === 'MOVE_NOT_ALLOWED_FOR_WEAPON'
      });
    }
    const original = MOVES['blackKnight.combo'];
    const other = MOVES['axe.one.light.0'];
    MOVES['blackKnight.combo'] = {
      ...original,
      motionId: ''
    };
    MOVES['axe.one.light.0'] = {
      ...other,
      motionId: ''
    };
    try {
      try {
        validateCatalog();
      } catch (error) {
        reportEquipmentError(error);
        results.push({
          type: 'initialize-unused',
          errors: error.errors.length,
          ok: error.errors.length > 0,
          panel: document.getElementById('equipment-error-panel').textContent
        });
      }
    } finally {
      MOVES['blackKnight.combo'] = original;
      MOVES['axe.one.light.0'] = other;
    }
    const rWorld = new CombatWorld({ weapon: 'blackKnightSword' });
    rWorld.startMove(rWorld.player, 'blackKnight.combo');
    const rig = new Rig(rWorld.player);
    rig.actor.data.windows.at(-1).motionId = 'missing.motion';
    try {
      try {
        rig.update(0, 0);
      } catch (error) {
        reportEquipmentError(error, rWorld);
        results.push({
          type: 'render-later-stage',
          code: error.code,
          stopped: !!rWorld.equipmentFault,
          ok: error.code === 'MOTION_NOT_REGISTERED' && !!rWorld.equipmentFault
        });
      }
    } finally {
      rig.dispose();
    }
    return results;
  }
  return {
    cases: equipmentCases(),
    weapons: Object.keys(WEAPONS),
    armors: Object.keys(ARMOR_SETS),
    rangeChanges: RANGE_CHANGES,
    parryBounds: {
      start: PARRY.start,
      end: PARRY.end
    },
    audit: auditAll,
    states: auditEquipmentStates,
    sheet,
    shields,
    enemies,
    faults,
    inputCase,
    inputBoundaryCase,
    parryCueFor,
    MOVES
  };
}
