import { createContinuousCombo } from './patch6_1.js';
import { MOVES, instantiateMove } from './src/data/moves.js';
import { WEAPONS, basicMoveId } from './src/data/weapons.js';
import { facing, forward } from './src/core/math.js';
import { CRITICAL_DURATION_SECONDS, CRITICAL_CONTACT_SECONDS } from './src/data/critical.js';
import { installMethodLayer } from './src/core/method-layers.js';

export const PATCH6_COMBO = Object.freeze({
  previewSeconds: 1.5,
  segmentSeconds: 0.5,
  finisherSeconds: 1,
  strikeSeconds: 0.5,
  postComboInvulnerabilitySeconds: 1.5,
  splashRadius: 5,
  splashDamageRatio: 1
});

export const PATCH6_CUE_OFFSETS = Object.freeze({ light: 0, heavy: 0 });

const buttons = ['light', 'heavy'];
const label = button => button === 'light' ? 'R1' : 'R2';
const countSuccesses = session => session.results.filter(result => result === true).length;
const formatDamage = amount => Math.round(amount).toLocaleString();

export function createComboGauge(doc, input = null) {
  if (!doc?.getElementById('hud')) return null;
  const element = (tag, attributes = {}, text) => {
    const node = tag === 'svg' || tag === 'path' || tag === 'text' ?
      doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const gauge = element('div', { role: 'status', 'aria-live': 'polite', 'aria-label': 'パリィコンボ' });
  gauge.id = 'patch6-combo-gauge';
  gauge.hidden = true;
  const svg = element('svg', { viewBox: '0 0 280 280', 'aria-hidden': 'true' });
  const point = (radius, progress) => {
    const angle = (progress * 360 - 90) * Math.PI / 180;
    return [140 + Math.cos(angle) * radius, 140 + Math.sin(angle) * radius];
  };
  const arc = (radius, start, end) => `M ${point(radius, start)} A ${radius} ${radius} 0 0 1 ${point(radius, end)}`;
  const outer = Array.from({ length: 96 }, (_, i) => {
    const tick = element('path', { d: arc(122, i / 96 + 0.0015, (i + 1) / 96 - 0.0015), class: 'patch6-outer' });
    svg.append(tick);
    return tick;
  });
  let segments = [];
  function rebuildSegments(count) {
    for (const segment of segments) { for (const tick of segment.ticks) tick.remove(); segment.divider.remove(); segment.text.remove(); }
    segments = Array.from({ length: count }, (_, i) => {
    const ticks = Array.from({ length: 32 }, (_, j) => {
      const start = i / count + (j + 0.18) / (count * 32);
      const path = element('path', { d: arc(94, start, start + 0.64 / (count * 32)), class: 'patch6-segment' });
      svg.append(path);
      return path;
    });
    const [x, y] = point(94, (i + 0.5) / count);
    const divider = element('path', { d: `M ${point(81, i / count)} L ${point(107, i / count)}`,
      class: 'patch6-divider', 'vector-effect': 'non-scaling-stroke' });
    const text = element('text', { x, y: y + 5, 'text-anchor': 'middle', class: 'patch6-button' });
    svg.append(divider, text);
    return { ticks, divider, text };
    });
  }
  rebuildSegments(3);
  const copy = element('div', { class: 'patch6-copy' });
  const title = element('strong');
  const detail = element('span');
  const finisherKey = element('kbd', { class: 'patch6-finisher-key' });
  finisherKey.id = 'patch6-finisher-key';
  finisherKey.hidden = true;
  const time = element('small');
  const status = element('small', { class: 'patch6-combo-status' });
  status.id = 'patch6-combo-status';
  status.hidden = true;
  const total = element('div', { class: 'patch6-running-total' });
  const hint = element('div', { class: 'patch6-hint' }, '上から時計回り · R1 / J・R2 / K · 移動・見送り可');
  copy.append(title, finisherKey, detail, status, time);
  gauge.append(svg, copy, total, hint);
  doc.getElementById('hud').append(gauge);
  const styles = element('style');
  styles.id = 'patch6-combo-style';
  styles.textContent = `
    #patch6-combo-gauge{position:absolute;left:50%;top:50%;width:248px;height:248px;transform:translate(-50%,-50%);pointer-events:none;z-index:4;color:#ffe7a8;text-shadow:0 2px 5px #000,0 0 10px #000}
    #patch6-combo-gauge[hidden]{display:none}
    #patch6-combo-gauge svg{width:100%;height:100%;overflow:visible}
    .patch6-outer{fill:none;stroke:#f4b955;stroke-width:7;filter:drop-shadow(0 0 4px #fcae38)}
    .patch6-outer.elapsed{opacity:.08;filter:none}
    .patch6-segment{fill:none;stroke:#8251a3;stroke-width:11;opacity:.9;filter:drop-shadow(0 0 3px #bd80ef) drop-shadow(0 0 6px #975ee0)}
    .patch6-segment.r1{stroke:#4cbaff;filter:drop-shadow(0 0 3px #258dff) drop-shadow(0 0 6px #258dff)}
    .patch6-segment.r2{stroke:#ff6375;filter:drop-shadow(0 0 3px #f13655) drop-shadow(0 0 6px #f13655)}
    .patch6-segment.active{stroke-width:14;opacity:1}
    .patch6-segment.success{opacity:1;stroke-width:13}
    .patch6-segment.failed{opacity:.3}
    .patch6-button.r1{fill:#9cddff}.patch6-button.r2{fill:#ffacb7}
    .patch6-segment.elapsed{opacity:0;filter:none}
    .patch6-divider{fill:none;stroke:#eee9d9;stroke-width:1;opacity:.85;filter:drop-shadow(0 0 2px #000)}
    .patch6-button{fill:#fff5d8;font:700 17px sans-serif;paint-order:stroke;stroke:#21131f;stroke-width:3px}
    .patch6-copy{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;text-align:center}
    .patch6-copy strong{font-size:18px;letter-spacing:2px}
    .patch6-copy span{font-size:17px;font-weight:700}
    .patch6-copy .patch6-combo-status{font-size:11px;line-height:1.35;letter-spacing:1px;color:#f5d58c;white-space:pre-line}
    .patch6-combo-status[hidden]{display:none}
    .patch6-copy small{font-size:12px;color:#ead2a7}
    .patch6-finisher-key{display:block;min-width:56px;padding:3px 10px;border:2px solid #7bcaff;border-radius:8px;background:#102538e8;color:#bce8ff;font:700 32px sans-serif;box-shadow:0 0 14px #258dff88;text-shadow:0 0 8px #258dff}
    .patch6-finisher-key[hidden]{display:none}
    .patch6-copy.finisher span{font-size:14px;color:#bce8ff}
    .patch6-running-total{position:absolute;top:100%;width:100%;text-align:center;font-size:18px;color:#ffe4a1;white-space:nowrap}
    .patch6-hint{position:absolute;top:calc(100% + 30px);left:50%;transform:translateX(-50%);text-align:center;font-size:11px;color:#e2d2bd;white-space:nowrap}
    .damage-number.patch6-total{color:#ffe7a8;font-size:28px;white-space:nowrap;text-shadow:0 2px 5px #000,0 0 10px #e3a83c}
    @media(max-width:600px){#patch6-combo-gauge{width:210px;height:210px}.patch6-copy strong{font-size:15px}.patch6-copy span{font-size:15px}.patch6-hint{font-size:9px}}
  `;
  (doc.head || doc.getElementById('hud')).append(styles);
  return {
    gauge, styles,
    update(session, config, active) {
      gauge.hidden = !active || !session;
      if (gauge.hidden) return;
      const count = session.sequence.length;
      const gamepad = input?.pad?.connected === true;
      const buttonLabel = button => gamepad ? label(button) : button === 'light' ? 'J' : 'K';
      const segmentSeconds = session.segmentSeconds || config.segmentSeconds;
      if (segments.length !== count) rebuildSegments(count);
      const preview = session.phase === 'preview';
      const selecting = session.phase === 'segments';
      const finisher = session.phase === 'finisher';
      finisherKey.hidden = !finisher;
      finisherKey.textContent = buttonLabel('light');
      copy.setAttribute('class', `patch6-copy${finisher ? ' finisher' : ''}`);
      hint.textContent = gamepad ? '上から時計回り · R1・R2 · 移動・見送り可' : '上から時計回り · J・Kキー · 移動・見送り可';
      const remaining = preview ? config.previewSeconds - session.elapsed : selecting ?
        config.previewSeconds + (session.index + 1) * segmentSeconds - session.elapsed :
        config.previewSeconds + count * segmentSeconds + config.finisherSeconds - session.elapsed;
      const progress = preview ? session.elapsed / config.previewSeconds : 1;
      for (let i = 0; i < outer.length; i++) outer[i].setAttribute('class', `patch6-outer${i / outer.length < progress ? ' elapsed' : ''}`);
      for (let i = 0; i < segments.length; i++) {
        const result = session.results[i];
        const state = result === true ? 'success' : result === false ? 'failed' : selecting && session.index === i ? 'active' : '';
        const consumed = Math.max(0, Math.min(1, (session.elapsed - config.previewSeconds - i * segmentSeconds) / segmentSeconds));
        const color = session.sequence[i] === 'light' ? 'r1' : 'r2';
        segments[i].text.setAttribute('class', `patch6-button ${color}`);
        segments[i].ticks.forEach((tick, j) => tick.setAttribute('class', `patch6-segment ${color} ${state}${j / 32 < consumed ? ' elapsed' : ''}`));
        segments[i].text.textContent = `${i + 1} ${buttonLabel(session.sequence[i])}${result === true ? ' ✓' : result === false ? ' ×' : ''}`;
      }
      title.textContent = preview ? count > 3 ? `${count}連撃準備` : 'コンボ準備' : selecting ? `入力 ${session.index + 1} / ${count}` : finisher ? '最後の一撃' : '連撃コンボ';
      detail.textContent = preview ? count > 3 ? '表示順に入力する' : session.sequence.map(buttonLabel).join(' → ') : selecting ? `${buttonLabel(session.sequence[session.index])} を押す` :
        finisher ? 'を押して致命の一撃' : `${session.strike} / ${session.hits} HIT`;
      time.textContent = session.phase === 'executing' ? '無敵' : selecting ?
        `表示通りに入力 · ${Math.max(0, remaining).toFixed(1)} 秒` : finisher ?
        `残り ${Math.max(0, remaining).toFixed(1)} 秒 · ${countSuccesses(session)}/${count} 成功` : `${Math.max(0, remaining).toFixed(1)} 秒 · 無敵`;
      const perfected = session.phase === 'executing' && session.results.length === count + 1 && session.results.every(result => result === true);
      const messages = [];
      if (perfected || preview && count > 3) messages.push('コンボ成功');
      if (count > 3) messages.push('連続コンボ発動');
      status.textContent = messages.join('\n');
      status.hidden = messages.length === 0;
      const damage = session.totals.get(session.target)?.damage || 0;
      total.textContent = session.phase === 'executing' ? `累計 ${formatDamage(damage)}` : '';
    },
    dispose() { gauge.remove(); styles.remove(); }
  };
}

export function installPatch6(context, options = {}) {
  if (context.patch6) return context.patch6;
  const { world, hud, sound } = context;
  let comboSource = null;
  const config = { ...PATCH6_COMBO, ...options };
  const random = options.random || Math.random;
  const continuous = createContinuousCombo({ radius: config.splashRadius, enabled: options.continuousCombos !== false });
  for (const key of ['previewSeconds', 'segmentSeconds', 'finisherSeconds', 'strikeSeconds', 'postComboInvulnerabilitySeconds']) {
    if (!Number.isFinite(config[key]) || config[key] <= 0) throw new RangeError(`Invalid combo timing: ${key}`);
  }
  for (const key of ['splashRadius', 'splashDamageRatio']) {
    if (!Number.isFinite(config[key]) || config[key] < 0) throw new RangeError(`Invalid combo area setting: ${key}`);
  }
  const presentation = createComboGauge(context.document || globalThis.document, context.input);
  const layers = [];
  let session = null;
  let transitioningPlayer = null;
  let recoveryPlayer = null, recoveryUntil = 0;
  let parryForecastDepth = 0;
  let startingStrike = false;
  let resolving = null;
  let parrySource = null;
  let comboControls = false;
  let blockWitchActions = false;
  let installed = true;
  const layer = (target, method, implementation) => {
    if (typeof target?.[method] === 'function') layers.push(installMethodLayer(target, method, implementation));
  };
  const inputDuration = () => config.previewSeconds + (session?.sequence.length || 3) * (session?.segmentSeconds || config.segmentSeconds) + config.finisherSeconds;
  const ownsSession = () => session && session.player === world.player && session.player.hp > 0 && world.enemies.includes(session.target);
  const clearAttackInput = () => { world.buffer = null; world.attackHolds = {}; };
  const grantRecovery = player => {
    if (installed && player === world.player && player.hp > 0) {
      recoveryPlayer = player;
      recoveryUntil = world.clock + config.postComboInvulnerabilitySeconds;
    }
  };
  const releaseTarget = current => {
    if (current.target.hp <= 0) return;
    if (current.target.state === 'parried' && current.target.data.parriedBy === current.player.id) {
      current.target.duration = Math.max(current.originalDuration, current.target.time);
    }
  };
  function finish(reason = 'complete', showTotals = true) {
    if (!session) return;
    const current = session;
    if (installed && reason === 'complete' && current.phase === 'executing' && current.hits > 0 && current.player.hp > 0) {
      grantRecovery(current.player);
    }
    const previousTransition = transitioningPlayer;
    if (reason === 'complete' && current.player === world.player && current.player.hp > 0) transitioningPlayer = current.player;
    try {
      session = null;
      resolving = null;
      if (current.player.state === 'attack' && current.player.data.comboExecution ||
        current.player.state === 'critical' && current.player.data.target === current.target) world.setState(current.player, 'idle');
      releaseTarget(current);
      clearAttackInput();
      if (showTotals) {
        for (const [target, total] of current.totals) {
          world.emit('comboTotal', target, { damage: total.damage, hits: total.hits, from: current.player.id, reason });
        }
        world.emit('comboEnd', current.player, { successes: countSuccesses(current), reason });
      }
      for (const [target, total] of current.totals) {
        if (total.lethal && world.enemies.includes(target) && target.state !== 'dead') {
          target.hp = 0;
          world.kill(target, true);
        }
      }
      stopComboSound();
      presentation?.update(null, config, false);
      const continuation = installed && continuous.next(current, world, reason);
      if (continuation) {
        world.emit('comboStreak', current.player, { segments: continuation.segments });
        begin(continuation.target, continuation.segments, continuation.inputSeconds);
      }
    } finally {
      transitioningPlayer = previousTransition;
    }
  }

  function begin(target, segments = 3, inputSeconds = null) {
    finish('replaced');
    if (segments > 3) {
      startingStrike = true;
      try { world.setState(target, 'parried', 2.6, { parriedBy: world.player.id }); }
      finally { startingStrike = false; }
    }
    session = {
      player: world.player, target, originalDuration: target.duration,
      phase: 'preview', elapsed: 0, index: 0, demonstrationIndex: 0,
      segmentSeconds: inputSeconds === null ? config.segmentSeconds : inputSeconds / segments,
      sequence: Array.from({ length: segments }, () => random() < 0.5 ? 'light' : 'heavy'),
      results: Array(segments + 1).fill(null), totals: new Map(), strike: 0, hits: 0
    };
    target.duration = Math.max(target.duration, target.time + inputDuration() + 0.15);
    clearAttackInput();
    world.emit('comboStart', world.player, { target: target.id, sequence: [...session.sequence] });
  }
  function nextStrike() {
    if (!ownsSession() || session.target.hp <= 0 || world.finished) { finish('interrupted'); return; }
    if (session.strike >= session.hits) { finish(); return; }
    const p = session.player;
    if (session.hits === session.sequence.length + 1 && session.strike === session.sequence.length) {
      session.strike++;
      session.finalCritical = true;
      world.setState(p, 'idle');
      startingStrike = true;
      let result;
      try { result = world.startCritical(p, session.target, 'riposte'); }
      finally { startingStrike = false; }
      if (result === false) finish('unavailable');
      return;
    }
    const kind = session.attacks[session.strike];
    const plan = session.plans[session.strike++];
    const data = plan.data;
    session.currentStrikeDuration = plan.duration;
    session.strikeElapsed = 0;
    session.contacted = new Set();
    p.angle = facing(p, session.target);
    world.setState(p, 'attack', data.duration, { ...data, target: session.target, comboExecution: true });
    world.emit('attackStart', p, { kind, moveId: data.moveId, combo: true });
  }
  function execute() {
    session.attacks = [...session.sequence, 'light'].filter((_, i) => session.results[i]);
    session.hits = session.attacks.length;
    if (!session.hits) { finish('skipped'); return; }
    const player = session.player;
    session.plans = session.attacks.map((kind, index) => {
      const occurrence = session.attacks.slice(0, index).filter(attack => attack === kind).length;
      const mapping = WEAPONS[player.weapon].inputMapping;
      const moveId = mapping === 'legacy' ? basicMoveId(player.weapon, kind, player.twoHand, occurrence % 2) :
        kind === 'light' && player.twoHand && mapping.twoLight || mapping[kind];
      const data = instantiateMove(MOVES[moveId], player);
      return { data, duration: data.windows?.length > 1 ? data.duration : config.strikeSeconds };
    });
    session.normalDuration = session.plans.slice(0, session.hits === session.sequence.length + 1 ? session.sequence.length : session.hits).reduce((sum, plan) => sum + plan.duration, 0);
    session.phase = 'executing';
    session.cameraAction = { target: session.target, kind: 'riposte' };
    session.executionStarted = world.clock;
    if (session.results.length === session.sequence.length + 1 && session.results.every(result => result === true)) {
      world.emit('comboSuccess', session.player, { segments: session.sequence.length });
    }
    clearAttackInput();
    const p = session.player, target = session.target;
    const dir = forward(target.angle), spacing = WEAPONS[p.weapon].criticalSpacing;
    p.x = target.x + dir.x * spacing;
    p.z = target.z + dir.z * spacing;
    p.y = world.ground(p.x, p.z);
    world.setState(target, 'stagger', session.normalDuration + 0.15);
    nextStrike();
  }
  function contact(lastContact) {
    const p = session.player, target = session.target;
    const ar = world.weaponAR(p) * (p.twoHand ? 1.08 : 1) * 2.5 *
      (p.witchPlayer ? 1 : WEAPONS[p.weapon].critical / 100) * (p.ring === 'hornet' ? 1.3 : 1);
    world.hit(p, target, { ar, poise: 0, bleed: 0, kind: 'critical' }, true);
    world.hitstop = 0;
    if (session.strike === session.hits && lastContact) {
      for (const enemy of session.totals.keys()) {
        if (enemy.hp > 0) {
          world.setState(enemy, 'victim', 1.2, { attacker: p, kind: 'riposte' });
          enemy.time = 1.35;
          enemy.duration = 2.55;
        }
      }
    }
  }

  function advanceInput(dt, pressed) {
    session.elapsed += dt;
    const count = session.sequence.length;
    while (session.demonstrationIndex < count && session.elapsed + 1e-8 >=
      config.previewSeconds * (session.demonstrationIndex + 0.5) / count) {
      const index = session.demonstrationIndex++;
      world.emit('comboCue', session.player, { button: session.sequence[index], index, demonstration: true });
    }
    if (session.elapsed + 1e-8 < config.previewSeconds) return;
    const inputTime = Math.max(0, session.elapsed - config.previewSeconds);
    const index = Math.min(count, Math.floor((inputTime + 1e-8) / session.segmentSeconds));
    for (let i = 0; i < index; i++) if (session.results[i] === null) session.results[i] = false;
    session.index = index;
    session.phase = index < count ? 'segments' : 'finisher';
    if (session.elapsed + 1e-8 >= inputDuration()) {
      session.results[count] = false;
      execute();
      return;
    }
    const light = !!pressed.light, heavy = !!pressed.heavy;
    for (const button of buttons) {
      if (index < count && pressed[button]) world.emit('comboCue', session.player, { button, index, demonstration: false });
    }
    if (index < count && session.results[index] === null && (light || heavy)) {
      session.results[index] = light !== heavy && !!pressed[session.sequence[index]];
      world.emit('comboInput', session.player, { index, success: session.results[index] });
    } else if (index === count && light && !heavy) {
      session.results[count] = true;
      world.emit('comboInput', session.player, { index: count, success: true });
      execute();
    }
  }
  function recordDamage(target, damage) {
    let total = session.totals.get(target);
    if (!total) session.totals.set(target, total = { damage: 0, hits: 0, lethal: false });
    total.damage += damage;
    total.hits++;
  }
  layer(world, 'setState', next => function(actor, state, ...args) {
    const result = next.call(this, actor, state, ...args);
    if (!startingStrike && state === 'parried' && actor !== this.player && actor.canRiposte !== false &&
      actor.data.parriedBy === this.player.id && this.player.hp > 0 && !this.finished) begin(actor);
    return result;
  });
  layer(world, 'controls', next => function(frame, dt, yaw) {
    if (!session) return next.call(this, frame, dt, yaw);
    if (!ownsSession() || session.target.hp <= 0 || this.finished) {
      finish('interrupted');
      return next.call(this, frame, dt, yaw);
    }
    if (session.phase !== 'executing') advanceInput(dt, frame.pressed || {});
    const cleaned = { ...frame };
    for (const edge of ['pressed', 'held', 'released']) {
      cleaned[edge] = { ...frame[edge], light: false, heavy: false };
    }
    if (session?.phase === 'executing') {
      cleaned.move = { x: 0, y: 0 };
      cleaned.pressed = { lock: frame.pressed?.lock };
      cleaned.held = {};
      cleaned.released = {};
    }
    clearAttackInput();
    comboControls = true;
    try { return next.call(this, cleaned, dt, yaw); }
    finally { comboControls = false; blockWitchActions = false; }
  });
  layer(world, 'controlsDefault', next => function(...args) {
    const result = next.apply(this, args);
    if (comboControls && this.player.witchPlayer) blockWitchActions = true;
    return result;
  });
  layer(world, 'available', next => function(actor) {
    return blockWitchActions && actor === this.player ? false : next.call(this, actor);
  });
  layer(world, 'startAttack', next => function(actor, ...args) {
    return session && actor === session.player ? false : next.call(this, actor, ...args);
  });
  layer(world, 'startCritical', next => function(actor, ...args) {
    return session && actor === session.player && !startingStrike ? false : next.call(this, actor, ...args);
  });
  layer(world, 'say', next => function(message, ...args) {
    if (session?.phase === 'preview' && message.startsWith('パリィ成功')) message = 'パリィ成功 — 外縁が消えたら順番に入力';
    return next.call(this, message, ...args);
  });
  layer(world, 'invulnerable', next => function(actor, ...args) {
    return !!(actor === this.player && actor.hp > 0 && (session?.player === actor || transitioningPlayer === actor ||
      recoveryPlayer === actor && this.clock < recoveryUntil && parryForecastDepth === 0)) || next.call(this, actor, ...args);
  });
  layer(hud?.parryGauge, 'update', next => function(...args) {
    parryForecastDepth++;
    try { return next.apply(this, args); }
    finally { parryForecastDepth--; }
  });
  layer(world, 'emit', next => function(type, actor, extra = {}) {
    if (type === 'parry' && actor === this.player && extra.ranged && parrySource?.hp > 0 &&
      parrySource.canRiposte !== false && this.enemies.includes(parrySource)) {
      this.setState(parrySource, 'parried', 2.6, { parriedBy: actor.id });
    }
    if (type === 'hit' && resolving && actor === session?.target) {
      resolving.damage = extra.damage;
      recordDamage(actor, extra.damage);
      extra = { ...extra, combo: true, comboIndex: session.strike, comboHits: session.hits,
        comboFinisher: !!session.finalCritical, comboTotal: session.totals.get(actor).damage };
    }
    return next.call(this, type, actor, extra);
  });
  layer(world, 'kill', next => function(actor, ...args) {
    if (resolving && actor === session?.target) {
      const total = session.totals.get(actor);
      if (total) total.lethal = true;
      actor.hp = 1;
      return;
    }
    const current = session;
    if (current && actor === current.target && actor.hp <= 0) {
      grantRecovery(current.player);
      const result = next.call(this, actor, ...args);
      if (session === current) finish('targetDied');
      return result;
    }
    return next.call(this, actor, ...args);
  });
  layer(world, 'hit', next => function(attacker, target, data, critical = false) {
    if (session?.phase !== 'executing' || attacker !== session.player || target !== session.target || !critical) {
      const previousSource = parrySource;
      if (target === this.player) parrySource = attacker;
      try { return next.call(this, attacker, target, data, critical); }
      finally { parrySource = previousSource; }
    }
    const current = session;
    const capture = { damage: null };
    resolving = capture;
    let result;
    try { result = next.call(this, attacker, target, data, critical); }
    finally { resolving = null; }
    if (capture.damage === null || session !== current) return result;
    for (const enemy of this.enemies) {
      if (enemy === target || enemy.hp <= 0 || Math.hypot(enemy.x - attacker.x, enemy.z - attacker.z) > config.splashRadius) continue;
      const damage = Math.round(capture.damage * config.splashDamageRatio);
      if (damage <= 0) continue;
      recordDamage(enemy, damage);
      enemy.hp = Math.max(0, enemy.hp - damage);
      if (enemy.hp <= 0) {
        current.totals.get(enemy).lethal = true;
        enemy.hp = 1;
      }
      this.emit('hit', enemy, {
        damage, critical: true, from: attacker.id, weapon: attacker.weapon,
        impactAngle: attacker.angle, damageType: data.damageType || 'normal',
        combo: true, comboSplash: true, comboIndex: current.strike, comboTotal: current.totals.get(enemy).damage
      });
      if (current.finalCritical) {
        this.setState(enemy, 'victim', 2.55, { attacker, kind: 'riposte' });
        enemy.time = 1.35;
      }
    }
    return result;
  });
  layer(world, 'updateActor', next => function(actor, dt) {
    if (session?.finalCritical) {
      const current = session;
      const result = next.call(this, actor, dt);
      if (session === current && actor === current.player && actor.state !== 'critical') finish();
      return result;
    }
    if (session?.phase === 'executing' && actor === session.player) {
      session.strikeElapsed += dt;
      const data = actor.data;
      const windows = data.windows || [data];
      const progress = Math.min(1, session.strikeElapsed / session.currentStrikeDuration);
      if (windows.length > 1) actor.time = Math.min(actor.duration, session.strikeElapsed);
      else {
        const contactTime = data.windup + data.active * 0.4;
        actor.time = progress < 0.45 ? contactTime * progress / 0.45 :
          contactTime + (actor.duration - contactTime) * (progress - 0.45) / 0.55;
      }
      actor.speed = 0;
      for (let i = 0; i < windows.length; i++) {
        const frame = windows[i];
        if (!session.contacted.has(i) && actor.time + 1e-8 >= frame.windup + frame.active * 0.4) {
          session.contacted.add(i);
          contact(i === windows.length - 1);
        }
      }
      if (session.strikeElapsed + 1e-8 >= session.currentStrikeDuration) nextStrike();
      return;
    }
    return next.call(this, actor, dt);
  });
  layer(context.scene?.cameraRig, 'update', next => function(dt, clock, currentWorld, input, title = false, shake = 0) {
    if (session?.phase !== 'executing' || title) return next.call(this, dt, clock, currentWorld, input, title, shake);
    const view = Object.create(currentWorld);
    view.player = { ...session.player, data: session.cameraAction,
      time: Math.min(1.3, Math.max(0, currentWorld.clock - session.executionStarted)) };
    if (!session.finalCritical) this.impactAction = null;
    this.impactAge += dt;
    return this.updateCritical(view, shake);
  });
  layer(context.scene?.cameraRig, 'event', next => function(event, ...args) {
    if (session?.phase === 'executing' && !session.finalCritical && event.type === 'hit' && event.combo) return;
    const result = next.call(this, event, ...args);
    if (session?.phase === 'executing' && event.type === 'hit' && event.combo) {
      this.impactAction = session.cameraAction;
    }
    return result;
  });
  const blendedRigs = new WeakSet();
  let poseLayers = [];
  function installPoseBlend() {
    for (const rig of context.scene?.rigs || []) {
      if (rig.actor !== world.player || blendedRigs.has(rig)) continue;
      blendedRigs.add(rig);
      let previousData = null, previousCombo = false, transition = null, elapsed = 0;
      const joints = ['body', 'spine', 'head', 'rArm', 'lArm', 'rElbow', 'lElbow', 'rHand', 'lHand',
        'rLeg', 'lLeg', 'rKnee', 'lKnee', 'weapon'].map(name => rig[name]).filter(Boolean);
      const snapshot = () => joints.map(node => ({ node, parent: node.parent,
        position: node.position.clone(), quaternion: node.quaternion.clone() }));
      poseLayers.push(installMethodLayer(rig, 'update', next => function(dt, ...args) {
        const actor = this.actor;
        const combo = actor.state === 'attack' && !!actor.data.comboExecution;
        const changed = previousData !== actor.data;
        if (changed && (combo || previousCombo)) { transition = snapshot(); elapsed = 0; }
        const result = next.call(this, dt, ...args);
        previousData = actor.data;
        previousCombo = combo;
        if (transition) {
          elapsed += Math.max(0, dt);
          const t = Math.min(1, elapsed / 0.075);
          const blend = t * t * (3 - 2 * t);
          for (const pose of transition) {
            if (pose.node.parent !== pose.parent) continue;
            pose.node.position.lerpVectors(pose.position, pose.node.position.clone(), blend);
            pose.node.quaternion.slerpQuaternions(pose.quaternion, pose.node.quaternion.clone(), blend);
          }
          this.root.updateMatrixWorld(true);
          if (t === 1) transition = null;
        }
        return result;
      }));
    }
  }
  installPoseBlend();
  layer(context.scene, 'bind', next => function(...args) {
    for (const remove of poseLayers) remove();
    poseLayers = [];
    const result = next.apply(this, args);
    installPoseBlend();
    return result;
  });
  layer(context.scene, 'update', next => function(...args) {
    const result = next.apply(this, args);
    if (session?.phase === 'executing' && !session.finalCritical && session.player.witchPlayer) {
      const pose = this.scene.getObjectByName('witch-player-witch')?.userData.parryRig;
      if (pose) {
        const window = session.player.data.windows?.findLast(frame => session.player.time >= (frame.poseStart || 0));
        const t = window ? Math.min(1, (session.player.time - window.poseStart) / (window.windup - window.poseStart + window.active + window.recovery)) :
          Math.min(1, session.strikeElapsed / session.currentStrikeDuration);
        const swing = Math.sin(t * Math.PI);
        pose.spine.rotation.y = Math.sin((t - 0.45) * Math.PI) * swing * 0.8;
        pose.lArm.rotation.x = -1.8 * swing;
        pose.lArm.rotation.z = (session.attacks[session.strike - 1] === 'heavy' ? 0.2 : 1) * swing;
        pose.lElbow.rotation.x = -0.6 * swing;
      }
    }
    return result;
  });
  const stopComboSound = () => {
    if (comboSource) { try { comboSource.stop(); } catch {} comboSource.disconnect(); comboSource = null; }
  };
  layer(sound, 'play', next => function(event) {
    if (event.type === 'comboCue') {
      if (buttons.includes(event.button)) this.playSample(`combo:${event.button}`, PATCH6_CUE_OFFSETS[event.button]);
      return;
    }
    if (!event.combo || event.type !== 'hit') return next.call(this, event);
    if (event.comboSplash) return;
    stopComboSound();
    const buffer = this.samples.get('critical');
    if (!this.ctx || this.muted || !buffer) return;
    const source = this.ctx.createBufferSource();
    comboSource = source;
    source.buffer = buffer;
    source.connect(this.master);
    source.onended = () => { source.disconnect(); if (comboSource === source) comboSource = null; };
    source.start(this.ctx.currentTime, 0.18);
    source.stop(this.ctx.currentTime + (event.comboFinisher ? CRITICAL_DURATION_SECONDS - CRITICAL_CONTACT_SECONDS :
      config.strikeSeconds * (event.comboIndex === event.comboHits ? 0.55 : 1)));
  });
  layer(world, 'reset', next => function(...args) {
    recoveryPlayer = null;
    recoveryUntil = 0;
    finish('reset', false);
    return next.apply(this, args);
  });
  layer(hud, 'update', next => function(dt, currentWorld, scene, active = true, ...args) {
    const result = next.call(this, dt, currentWorld, scene, active, ...args);
    const visible = active && !world.finished && world.player.hp > 0 && context.mode !== 'title' &&
      world.knightDrill?.mode !== 'preview' && world.enemyDrill?.mode !== 'preview';
    presentation?.update(session, config, visible);
    if (visible && session) {
      if (this.stunGauge?.stunGauge) this.stunGauge.stunGauge.hidden = true;
      if (this.parryGauge?.el) this.parryGauge.el.hidden = true;
    }
    return result;
  });
  layer(hud, 'event', next => function(event, ...args) {
    if (event.type !== 'comboTotal') return next.call(this, event, ...args);
    const result = next.call(this, { ...event, type: 'hit', critical: true, damage: `合計 ${formatDamage(event.damage)} (${event.hits} HIT)` }, ...args);
    const number = this.numbers?.at(-1);
    if (number) {
      number.el.className += ' patch6-total';
      if (number.impact) number.impact = { ...number.impact, y: number.impact.y + 0.9 };
    }
    return result;
  });
  layer(hud, 'reset', next => function(...args) {
    presentation?.update(null, config, false);
    return next.apply(this, args);
  });
  const api = {
    config, presentation, continuous,
    get session() { return session; },
    uninstall() {
      if (!installed) return;
      installed = false;
      recoveryPlayer = null;
      recoveryUntil = 0;
      finish('uninstalled');
      stopComboSound();
      for (const remove of poseLayers) remove();
      poseLayers = [];
      for (const remove of layers.reverse()) remove();
      presentation?.dispose();
      delete context.patch6;
    }
  };
  context.patch6 = api;
  return api;
}
