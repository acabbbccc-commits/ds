const countSuccesses = session => session.results.filter(result => result === true).length;
const formatDamage = amount => Math.round(amount).toLocaleString();

export function comboButtonLabel(button, gamepad) {
  if (gamepad) return button === 'light' ? 'R1' : 'R2';
  return button === 'light' ? 'J' : 'K';
}

export function createComboGauge(doc, input = null, practiceMount = null) {
  const mount = practiceMount ?? doc?.getElementById('hud');
  if (!mount) return null;
  const element = (tag, attributes = {}, text) => {
    const node = tag === 'svg' || tag === 'g' || tag === 'path' || tag === 'text' ?
      doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const gauge = element('div', {
    class: practiceMount ? 'combo-gauge practice' : 'combo-gauge',
    role: 'status', 'aria-live': 'polite', 'aria-label': 'パリィコンボ'
  });
  if (!practiceMount) gauge.id = 'combo-gauge';
  gauge.hidden = true;
  const svg = element('svg', { viewBox: '0 0 280 280', 'aria-hidden': 'true' });
  const point = (radius, progress) => {
    const angle = (progress * 360 - 90) * Math.PI / 180;
    return [140 + Math.cos(angle) * radius, 140 + Math.sin(angle) * radius];
  };
  const arc = (radius, start, end) => `M ${point(radius, start)} A ${radius} ${radius} 0 0 1 ${point(radius, end)}`;
  const line = (inner, outer, progress) => `M ${point(inner, progress)} L ${point(outer, progress)}`;
  const outer = Array.from({ length: 96 }, (_, i) => {
    const tick = element('path', { d: arc(122, i / 96 + 0.0015, (i + 1) / 96 - 0.0015), class: 'combo-outer' });
    svg.append(tick);
    return tick;
  });
  const playhead = element('path', { class: 'combo-playhead', visibility: 'hidden', 'vector-effect': 'non-scaling-stroke' });
  let segments = [];
  let rhythmChart = null;
  let pressLayer = null;
  function rebuildSegments(slices, rhythm = false) {
    pressLayer?.remove();
    pressLayer = rhythm ? element('g', { class: 'combo-presses' }) : null;
    for (const segment of segments) {
      for (const tick of segment.ticks) tick.remove();
      segment.divider?.remove();
      segment.text.remove();
    }
    segments = slices.map(({ start, end, tickCount, split }) => {
      const inset = rhythm ? 2 / 360 : 0;
      const step = (end - start - inset * 2) / tickCount;
      const ticks = Array.from({ length: tickCount }, (_, j) => {
        const tickStart = start + inset + (j + 0.18) * step;
        const path = element('path', { d: arc(94, tickStart, tickStart + 0.64 * step), class: 'combo-segment' });
        svg.append(path);
        return path;
      });
      const [x, y] = point(94, (start + end) / 2);
      const divider = rhythm && !split ? null : element('path', {
        d: split ? line(76, 112, start) : line(81, 107, start),
        class: split ? 'combo-divider combo-split' : 'combo-divider', 'vector-effect': 'non-scaling-stroke'
      });
      const text = element('text', { x, y: y + 5, 'text-anchor': 'middle', class: 'combo-button' });
      return { ticks, divider, text };
    });
    svg.append(...segments.map(segment => segment.divider).filter(Boolean));
    svg.append(...segments.map(segment => segment.text));
    if (pressLayer) svg.append(pressLayer);
    svg.append(playhead);
  }
  function rebuildNativeSegments(count) {
    rebuildSegments(Array.from({ length: count }, (_, i) => ({ start: i / count, end: (i + 1) / count, tickCount: 32 })));
  }
  if (!practiceMount) rebuildNativeSegments(3);
  const copy = element('div', { class: 'combo-copy' });
  const title = element('strong');
  const detail = element('span');
  const finisherKey = element('kbd', { class: 'combo-finisher-key' });
  if (!practiceMount) finisherKey.id = 'combo-finisher-key';
  finisherKey.hidden = true;
  const time = element('small');
  const status = element('small', { class: 'combo-status' });
  if (!practiceMount) status.id = 'combo-status';
  status.hidden = true;
  const hint = element('div', { class: 'combo-hint' });
  copy.append(title, finisherKey, detail, status, time);
  gauge.append(svg, copy, hint);
  const readout = !practiceMount && element('aside', { class: 'combo-damage-readout' });
  const value = readout && element('strong');
  const hits = readout && element('small');
  if (readout) {
    const container = element('div', { class: 'combo-hud' });
    readout.id = 'combo-damage-readout';
    readout.hidden = true;
    readout.append(element('span', {}, 'ダメージ累計'), value, hits);
    container.append(gauge, readout);
    mount.append(container);
  } else {
    mount.append(gauge);
  }
  let displayedDamage = null;

  function drawOuter(progress) {
    for (let i = 0; i < outer.length; i++) {
      outer[i].setAttribute('class', `combo-outer${i / outer.length < progress ? ' elapsed' : ''}`);
    }
  }

  function drawRhythm(session) {
    const chart = session.chart;
    const { notes, effects, elapsed, previewSeconds, inputSeconds, activeNote, started, ended } = chart;
    const inputElapsed = Math.max(0, elapsed - previewSeconds);
    if (rhythmChart !== chart) {
      rhythmChart = chart;
      rebuildSegments(notes.map(note => ({
        start: (note.time - previewSeconds) / inputSeconds,
        end: (note.time + note.duration - previewSeconds) / inputSeconds,
        tickCount: Math.round(96 * note.duration / inputSeconds),
        split: note.section > 0
      })), true);
      notes.forEach((note, index) => {
        const { text } = segments[index];
        text.setAttribute('data-stage', String(note.stage + 1));
        if (effects[note.stage]) text.setAttribute('data-section', String(note.section + 1));
      });
    }
    const gamepad = input?.device === 'gamepad';
    const currentNote = activeNote ?? notes.findLast(note => note.time <= elapsed) ?? notes[0];
    const key = comboButtonLabel(currentNote.button, gamepad);
    const preview = !started;
    const layout = session.phase === 'layout';
    const executing = session.phase === 'executing';

    drawOuter(previewSeconds ? elapsed / previewSeconds : 1);
    playhead.setAttribute('visibility', !layout && !ended && !preview ? 'visible' : 'hidden');
    playhead.setAttribute('d', line(76, 113, inputElapsed / inputSeconds));
    for (const [index, press] of chart.presses.entries()) {
      const className = `combo-press ${press.success ? 'success' : 'failed'}`;
      const marker = pressLayer.children[index];
      if (marker) {
        marker.setAttribute('class', className);
      } else {
        const progress = Math.max(0, press.time - previewSeconds) / inputSeconds;
        const laneStart = press.button === 'light' ? 114 : 126;
        const spacing = 9 / press.count;
        const gap = press.count > 1 ? Math.min(1, spacing / 3) : 0;
        const innerRadius = laneStart + spacing * press.index;
        pressLayer.append(element('path', {
          d: line(innerRadius, innerRadius + spacing - gap, progress),
          class: className, 'vector-effect': 'non-scaling-stroke'
        }));
      }
    }
    for (const [index, note] of notes.entries()) {
      const { ticks, text } = segments[index];
      const state = note.result === true ? ' success' : note.result === false ? ' failed' : '';
      const active = note === activeNote ? ' active' : '';
      const consumed = (elapsed - note.time) / note.duration;
      const equipped = Boolean(effects[note.stage]);
      const color = equipped ? `part part-${note.stage + 1}` : 'r1';
      const mark = note.result === true ? ' ✓' : note.result === false ? ' ×' : '';
      text.setAttribute('class', `combo-button rhythm ${color}${state}${active}`);
      text.textContent = `${comboButtonLabel(note.button, gamepad)}${mark}`;
      ticks.forEach((tick, i) => tick.setAttribute('class',
        `combo-segment rhythm ${color}${state}${active}${i / ticks.length < consumed ? ' elapsed' : ''}`));
    }

    finisherKey.hidden = true;
    status.hidden = true;
    copy.setAttribute('class', 'combo-copy rhythm');
    hint.hidden = executing;
    hint.textContent = practiceMount ? '上から時計回り · 表示どおりに入力' : '上から時計回り · コンボ入力中は戦闘停止';
    if (ended) {
      title.textContent = executing ? '連撃コンボ' : '試奏結果';
      detail.textContent = `${chart.results.filter(Boolean).length} / ${effects.length} 段成功`;
      time.textContent = executing ? `${session.strike} / ${session.hits} HIT` :
        `${notes.filter(note => note.result === true).length} / ${notes.length} 入力成功`;
    } else {
      const effect = effects[currentNote.stage];
      const currentLabel = `第${currentNote.stage + 1}段${effect ? ` · ${currentNote.section + 1}/3` : ''}`;
      title.textContent = layout ? '入力順' : preview && !activeNote ? 'コンボ準備' : currentLabel;
      detail.textContent = layout || preview && !activeNote ? '表示に合わせる' : effect?.name ?? '基本攻撃';
      if (layout) time.textContent = '各区画で1回押す';
      else if (preview) time.textContent = `${(previewSeconds - elapsed).toFixed(1)} 秒`;
      else if (currentNote.result === false) time.textContent = 'この区画は失敗';
      else time.textContent = currentNote.firstPress ? '入力済み' : `${key} を1回押す`;
    }
    if (session.rhythmRound) title.textContent = `${session.rhythmRound}/${session.rhythmRounds} 回目 · ${title.textContent}`;
  }

  return {
    gauge,
    updateDamage(damage) {
      if (!readout || damage === displayedDamage) return;
      displayedDamage = damage;
      readout.hidden = !damage;
      if (damage) {
        value.textContent = formatDamage(damage.total);
        hits.textContent = `${damage.hits} HIT`;
      }
    },
    update(session, config, active) {
      gauge.hidden = !active || !session;
      if (gauge.hidden) return;
      if (session.chart) return drawRhythm(session);
      const count = session.sequence.length;
      const gamepad = input?.pad?.connected === true;
      const buttonLabel = button => comboButtonLabel(button, gamepad);
      const { previewSeconds } = session;
      const segmentSeconds = session.segmentSeconds || config.segmentSeconds;
      if (rhythmChart || segments.length !== count) {
        rhythmChart = null;
        rebuildNativeSegments(count);
      }
      playhead.setAttribute('visibility', 'hidden');
      const preview = session.phase === 'preview';
      const selecting = session.phase === 'segments';
      const finisher = session.phase === 'finisher';
      finisherKey.hidden = !finisher;
      finisherKey.textContent = buttonLabel('light');
      copy.setAttribute('class', `combo-copy${finisher ? ' finisher' : ''}`);
      hint.hidden = session.phase === 'executing';
      hint.textContent = gamepad ? '上から時計回り · R1・R2' : '上から時計回り · J・Kキー';
      const remaining = preview ? previewSeconds - session.elapsed : selecting ?
        previewSeconds + (session.index + 1) * segmentSeconds - session.elapsed :
        previewSeconds + count * segmentSeconds + config.finisherSeconds - session.elapsed;
      const progress = preview ? session.elapsed / previewSeconds : 1;
      drawOuter(progress);
      for (let i = 0; i < segments.length; i++) {
        const result = session.results[i];
        const state = result === true ? 'success' : result === false ? 'failed' : selecting && session.index === i ? 'active' : '';
        const consumed = Math.max(0, Math.min(1, (session.elapsed - previewSeconds - i * segmentSeconds) / segmentSeconds));
        const color = session.sequence[i] === 'light' ? 'r1' : 'r2';
        segments[i].text.setAttribute('class', `combo-button ${color}`);
        segments[i].ticks.forEach((tick, j) => tick.setAttribute('class', `combo-segment ${color} ${state}${j / 32 < consumed ? ' elapsed' : ''}`));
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
    }
  };
}
