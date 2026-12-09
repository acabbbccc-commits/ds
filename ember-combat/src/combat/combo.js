import { COMBO, COMBO_BUTTONS } from '../data/combo.js';
import { MOVES, instantiateMove } from '../data/moves.js';
import { WEAPONS, basicMoveId } from '../data/weapons.js';
import { CRITICAL_VICTIM_SECONDS } from '../data/critical.js';
import { distance, facing, forward } from '../core/math.js';

const EPSILON = 1e-8;
const VICTIM_FALL_TIME = 1.35;
const allSuccessful = session => session.results.every(result => result === true);

export class ComboState {
  constructor(world, options = {}) {
    const { random = Math.random, ...settings } = options || {};
    Object.defineProperty(this, 'world', { value: world });
    Object.defineProperty(this, 'random', { value: random, writable: true });
    this.enabled = options !== false;
    this.config = { ...COMBO, ...settings };
    this.reset();
  }

  reset() {
    this.session = null;
    this.recoveryPlayer = null;
    this.recoveryUntil = 0;
    this.transitioning = false;
    this.startingFinisher = false;
  }

  onParried(target) {
    const { world } = this;
    if (!this.enabled || this.session || this.transitioning || target === world.player || target.hp <= 0 ||
      target.canRiposte === false || target.data.parriedBy !== world.player.id || world.finished || world.player.hp <= 0) return;
    this.begin(target, this.config.firstSegments);
  }

  onRangedParry(attacker) {
    const { world } = this;
    if (!this.enabled || this.session || this.transitioning || attacker.hp <= 0 ||
      attacker.canRiposte === false || !world.enemies.includes(attacker)) return;
    world.setState(attacker, 'parried', 2.6, { parriedBy: world.player.id });
  }

  begin(target, segments) {
    const { config, world } = this;
    const segmentSeconds = config.firstSegments * config.segmentSeconds / segments;
    const previewSeconds = config.showDemonstration ? config.previewSeconds : 0;
    this.session = {
      player: world.player, target, originalDuration: target.duration,
      phase: previewSeconds ? 'preview' : 'segments', elapsed: 0, index: 0,
      demonstrationIndex: 0, previewSeconds, segmentSeconds,
      sequence: Array.from({ length: segments }, () => this.random() < 0.5 ? 'light' : 'heavy'),
      results: Array(segments + 1).fill(null), totals: new Map(), strike: 0, hits: 0
    };
    target.duration = Math.max(target.duration, target.time + this.inputDuration() + 0.15);
    this.clearAttackInput();
    world.emit('comboStart', world.player, { target: target.id, sequence: [...this.session.sequence] });
  }

  inputDuration() {
    const { config, session } = this;
    return session.previewSeconds + session.sequence.length * session.segmentSeconds + config.finisherSeconds;
  }

  clearAttackInput() {
    this.world.buffer = null;
    this.world.attackHolds = {};
  }

  valid() {
    const { world, session } = this;
    return session?.player === world.player && session.player.hp > 0 && session.target.hp > 0 &&
      world.enemies.includes(session.target) && !world.finished;
  }

  ownsExecution(actor, target) {
    return this.session?.phase === 'executing' && this.session.player === actor && this.session.target === target;
  }

  protects(actor, parryAttacker) {
    const { world, session } = this;
    if (actor !== world.player || actor.hp <= 0) return false;
    return session?.player === actor || this.transitioning ||
      (!parryAttacker && this.recoveryPlayer === actor && world.clock < this.recoveryUntil);
  }

  grantRecovery(player) {
    this.recoveryPlayer = player;
    this.recoveryUntil = this.world.clock + this.config.postComboInvulnerabilitySeconds;
  }

  prepareInput(frame, dt) {
    if (!this.session) return frame;
    if (!this.valid()) {
      this.finish('interrupted');
      return frame;
    }
    if (this.session.phase !== 'executing') this.advanceInput(dt, frame.pressed || {}, frame.attackPressCounts);
    this.clearAttackInput();
    if (this.session?.phase === 'executing') {
      return {
        ...frame, move: { x: 0, y: 0 }, actionMove: undefined, dodgeMove: undefined,
        pressed: { lock: frame.pressed?.lock }, held: {}, released: {}
      };
    }
    return {
      ...frame,
      pressed: { ...frame.pressed, light: false, heavy: false },
      held: { ...frame.held, light: false, heavy: false },
      released: { ...frame.released, light: false, heavy: false }
    };
  }

  advanceInput(dt, pressed) {
    const { session, world } = this;
    const { previewSeconds } = session;
    session.elapsed += dt;
    const count = session.sequence.length;
    while (previewSeconds && session.demonstrationIndex < count && session.elapsed + EPSILON >=
      previewSeconds * (session.demonstrationIndex + 0.5) / count) {
      const index = session.demonstrationIndex++;
      world.emit('comboCue', session.player, { button: session.sequence[index], index, demonstration: true });
    }
    if (session.elapsed + EPSILON < previewSeconds) return;
    const inputTime = Math.max(0, session.elapsed - previewSeconds);
    const index = Math.min(count, Math.floor((inputTime + EPSILON) / session.segmentSeconds));
    for (let i = 0; i < index; i++) {
      if (session.results[i] === null) session.results[i] = false;
    }
    session.index = index;
    session.phase = index < count ? 'segments' : 'finisher';
    if (session.elapsed + EPSILON >= this.inputDuration()) {
      session.results[count] = false;
      this.execute();
      return;
    }
    const light = !!pressed.light, heavy = !!pressed.heavy;
    if (index < count) {
      for (const button of COMBO_BUTTONS) {
        if (pressed[button]) world.emit('comboCue', session.player, { button, index, demonstration: false });
      }
      if (session.results[index] === null && (light || heavy)) {
        session.results[index] = light !== heavy && !!pressed[session.sequence[index]];
        world.emit('comboInput', session.player, { index, success: session.results[index] });
      }
    } else if (light && !heavy) {
      session.results[count] = true;
      world.emit('comboInput', session.player, { index: count, success: true });
      this.execute();
    }
  }

  execute() {
    const { config, session, world } = this;
    const { player, target } = session;
    session.attacks = [...session.sequence, 'light'].filter((_, i) => session.results[i]);
    session.hits = session.attacks.length;
    if (!session.hits) {
      this.finish('skipped');
      return;
    }
    const perfect = allSuccessful(session);
    const hasFinisher = perfect || session.allowPartialFinisher && session.results[session.sequence.length] === true;
    session.finisherIndex = hasFinisher ? session.hits - 1 : null;
    session.plans = session.attacks.map((kind, index) => {
      const occurrence = session.attacks.slice(0, index).filter(attack => attack === kind).length;
      const mapping = WEAPONS[player.weapon].inputMapping;
      const moveId = mapping === 'legacy' ? basicMoveId(player.weapon, kind, player.twoHand, occurrence % 2) :
        kind === 'light' && player.twoHand && mapping.twoLight || mapping[kind];
      const data = instantiateMove(MOVES[moveId], player);
      return { data, duration: data.windows?.length > 1 ? data.duration : config.strikeSeconds };
    });
    const normalCount = session.finisherIndex ?? session.hits;
    session.normalDuration = session.plans.slice(0, normalCount).reduce((sum, plan) => sum + plan.duration, 0);
    session.phase = 'executing';
    session.cameraAction = { target, kind: 'riposte' };
    session.executionStarted = world.clock;
    if (perfect) world.emit('comboSuccess', player, { segments: session.sequence.length });
    this.clearAttackInput();
    const dir = forward(target.angle), spacing = WEAPONS[player.weapon].criticalSpacing;
    player.x = target.x + dir.x * spacing;
    player.z = target.z + dir.z * spacing;
    player.y = world.ground(player.x, player.z);
    world.setState(target, 'stagger', session.normalDuration + 0.15);
    this.nextStrike();
  }

  nextStrike() {
    const { session, world } = this;
    if (!this.valid()) {
      this.finish('interrupted');
      return;
    }
    if (session.strike >= session.hits) {
      this.finish();
      return;
    }
    const { player, target } = session;
    if (session.strike === session.finisherIndex) {
      session.strike++;
      session.finalCritical = true;
      world.setState(player, 'idle');
      this.startingFinisher = true;
      try {
        if (world.startCritical(player, target, 'riposte') === false) this.finish('unavailable');
      } finally {
        this.startingFinisher = false;
      }
      return;
    }
    const kind = session.attacks[session.strike];
    const { data, duration } = session.plans[session.strike++];
    session.currentStrikeDuration = duration;
    session.strikeElapsed = 0;
    session.contacted = new Set();
    player.angle = facing(player, target);
    world.setState(player, 'attack', data.duration, { ...data, target, comboExecution: true });
    world.emit('attackStart', player, { kind, moveId: data.moveId, combo: true });
  }

  updateStrike(actor, dt) {
    const { session } = this;
    if (session?.phase !== 'executing' || session.finalCritical || session.player !== actor || actor.hp <= 0) return false;
    if (actor.state !== 'attack' || !actor.data.comboExecution || !this.valid()) {
      this.finish('interrupted');
      return false;
    }
    session.strikeElapsed += dt;
    const data = actor.data;
    const windows = data.windows || [data];
    const progress = Math.min(1, session.strikeElapsed / session.currentStrikeDuration);
    if (windows.length > 1) {
      actor.time = Math.min(actor.duration, session.strikeElapsed);
    } else {
      const contactTime = data.windup + data.active * 0.4;
      actor.time = progress < 0.45 ? contactTime * progress / 0.45 :
        contactTime + (actor.duration - contactTime) * (progress - 0.45) / 0.55;
    }
    actor.speed = 0;
    for (const [index, window] of windows.entries()) {
      if (!session.contacted.has(index) && actor.time + EPSILON >= window.windup + window.active * 0.4) {
        session.contacted.add(index);
        this.contact(session, index === windows.length - 1);
        if (this.session !== session) return true;
      }
    }
    if (session.strikeElapsed + EPSILON >= session.currentStrikeDuration) this.nextStrike();
    return true;
  }

  afterActorUpdate(actor) {
    const { session } = this;
    if (session?.player !== actor) return;
    if (actor.hp <= 0) this.finish('interrupted');
    else if (session.finalCritical && actor.state !== 'critical') this.finish(actor.state === 'idle' ? 'complete' : 'interrupted');
  }

  contact(session, lastContact) {
    const { world } = this;
    const { player, target } = session;
    const ar = world.weaponAR(player) * (player.twoHand ? 1.08 : 1) * 2.5 *
      (player.witchPlayer ? 1 : WEAPONS[player.weapon].critical / 100) * (player.ring === 'hornet' ? 1.3 : 1);
    world.hit(player, target, { ar, poise: 0, bleed: 0, kind: 'critical' }, true);
    world.hitstop = 0;
    if (this.session === session && session.strike === session.hits && lastContact) {
      for (const enemy of session.totals.keys()) {
        if (enemy.hp > 0) this.knockDown(enemy, player);
      }
    }
  }

  recordDamage(target, damage) {
    const { totals } = this.session;
    let total = totals.get(target);
    if (!total) totals.set(target, total = { damage: 0, hits: 0, lethal: false });
    total.damage += damage;
    total.hits++;
    if (target.hp <= 0) {
      total.lethal = true;
      target.hp = 1;
    }
    return total.damage;
  }

  primaryHit(target, amount) {
    const { session } = this;
    return {
      combo: true, comboIndex: session.strike, comboHits: session.hits,
      comboFinisher: !!session.finalCritical, comboTotal: this.recordDamage(target, amount)
    };
  }

  splashHit(session, amount, damageType) {
    if (this.session !== session) return;
    const { config, world } = this;
    const { player, target } = session;
    const damage = Math.round(amount * config.splashDamageRatio);
    if (damage <= 0) return;
    for (const enemy of world.live()) {
      if (enemy === target || distance(player, enemy) > config.splashRadius) continue;
      world.battleDamage.record(player, enemy, damage, 'コンボ範囲攻撃');
      enemy.hp = Math.max(0, enemy.hp - damage);
      const comboTotal = this.recordDamage(enemy, damage);
      world.emit('hit', enemy, {
        damage, damageType, critical: true, from: player.id, weapon: player.weapon,
        impactAngle: player.angle, combo: true, comboSplash: true, comboIndex: session.strike, comboTotal
      });
      if (session.finalCritical) this.knockDown(enemy, player);
    }
  }

  knockDown(enemy, player) {
    this.world.setState(enemy, 'victim', CRITICAL_VICTIM_SECONDS, { attacker: player, kind: 'riposte' });
    enemy.time = VICTIM_FALL_TIME;
  }

  finish(reason = 'complete', { damageOverTime = false } = {}) {
    const { session, world } = this;
    if (!session) return;
    const { player, target } = session;
    const complete = reason === 'complete' && session.hits > 0 && player.hp > 0;
    const canContinue = complete ||
      reason === 'targetDied' && damageOverTime && session.phase === 'executing' && player.hp > 0;
    if (complete) this.grantRecovery(player);
    this.transitioning = canContinue;
    this.session = null;
    try {
      if (player.state === 'attack' && player.data.comboExecution ||
        player.state === 'critical' && player.data.target === target) world.setState(player, 'idle');
      if (target.hp > 0 && target.state === 'parried' && target.data.parriedBy === player.id) {
        target.duration = Math.max(session.originalDuration, target.time);
      }
      this.clearAttackInput();
      for (const [enemy, total] of session.totals) {
        world.emit('comboTotal', enemy, { damage: total.damage, hits: total.hits, from: player.id, reason });
      }
      world.emit('comboEnd', player, { successes: session.results.filter(result => result === true).length, reason });
      for (const [enemy, total] of session.totals) {
        if (total.lethal && world.enemies.includes(enemy) && enemy.state !== 'dead') {
          enemy.hp = 0;
          world.kill(enemy, true);
        }
      }
      if (canContinue) this.continueAfter(session);
    } finally {
      this.transitioning = false;
    }
  }

  continueAfter(session, segments = session.sequence.length + 1, ...beginArgs) {
    const { config, world } = this;
    if (config.continuousCombos === false || world.finished || world.player !== session.player ||
      segments > config.maxSegments || !allSuccessful(session)) return;
    let nearest = null;
    let nearestDistance = config.splashRadius;
    for (const enemy of world.live()) {
      if (enemy.state === 'dead' || enemy.canRiposte === false) continue;
      const gap = distance(session.player, enemy);
      if (gap > nearestDistance || gap === nearestDistance && nearest) continue;
      nearest = enemy;
      nearestDistance = gap;
    }
    if (nearest) {
      world.emit('comboStreak', session.player, { segments });
      world.setState(nearest, 'parried', 2.6, { parriedBy: session.player.id });
      this.begin(nearest, segments, ...beginArgs);
    }
  }
}
