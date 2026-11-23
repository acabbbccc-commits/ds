import { RangedParryState } from '../src/combat/ranged-parry.js';
import { RiposteState } from '../src/combat/riposte.js';
import { ComboState } from '../src/combat/combo.js';
import { StaminaState } from '../src/combat/stamina-rules.js';
import { CombatWorld } from '../src/combat/world.js';
import { KNIGHT_ATTACKS } from '../src/data/knights.js';
import { incomingParryCue } from '../src/combat/parry-timing.js';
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

export function auditParries({
  free = false
} = {}) {
  const failures = [];
  const rows = [];
  for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
    for (const [id, move] of Object.entries(moves)) {
      if (move.unparryable || move.parryStance || move.switchToMelee) {
        rows.push({
          type,
          id,
          excluded: true
        });
        continue;
      }
      for (const x of [0, 0.4, -0.4, 1, -1]) {
        const w = new CombatWorld({
          mode: 'knight',
          knightVariant: type
        });
        w.aiFrozen = !free;
        const e = w.enemies[0];
        const p = w.player;
        e.x = e.z = 0;
        e.angle = 0;
        p.x = x;
        p.z = id === 'charge' ? 4 : id === 'lunge' || id === 'runningSlash' ? 5.2 : id === 'bashThrust' ? 1.25 : id === 'bash' ? 1.4 : 2;
        p.angle = Math.PI;
        p.hp = p.maxHp = 30000;
        p.stamina = p.maxStamina = 5000;
        p.regenDelay = 100;
        w.lock = e;
        w.startKnightAttack(e, id);
        let tested = 0;
        for (let i = 0; i < move.duration / dt + 180; i++) {
          const cue = incomingParryCue(w);
          if (cue?.phase === 'ready' && cue.canInput) {
            const clone = Object.assign(Object.create(CombatWorld.prototype), structuredClone(w));
            clone.staminaState = Object.assign(new StaminaState(clone), clone.staminaState);
            clone.riposteState = Object.assign(new RiposteState(clone), clone.riposteState);
            clone.comboState = Object.assign(new ComboState(clone), clone.comboState);
            clone.rangedParryState = Object.assign(new RangedParryState(clone), clone.rangedParryState);
            clone.drainEvents();
            const hp = clone.player.hp;
            clone.step(dt, {
              ...empty,
              pressed: { parry: true }
            });
            for (let t = 0; t < 1; t += dt) {
              clone.step(dt, empty);
            }
            const events = clone.drainEvents();
            tested++;
            if (!events.some(v => v.type === 'parry') || clone.player.hp < hp) {
              failures.push({
                type,
                id,
                x,
                time: e.time,
                remaining: cue.remaining,
                state: p.state,
                hpLoss: hp - clone.player.hp
              });
            }
          }
          w.step(dt, {
            ...empty,
            held: { guard: true }
          });
        }
        rows.push({
          type,
          id,
          x,
          tested
        });
      }
    }
  }
  return {
    rows,
    failures,
    tested: rows.reduce((n, r) => n + (r.tested || 0), 0)
  };
}
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('audit-knight-parries.mjs')) {
  const r = auditParries();
  console.log(JSON.stringify({
    tested: r.tested,
    failures: r.failures.slice(0, 30),
    failureCount: r.failures.length,
    noCue: r.rows.filter(r => !r.excluded && !r.tested)
  }, null, 2));
}
