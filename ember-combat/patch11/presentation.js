function element(doc, tag, text) {
  const node = doc.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

export function createBossPresentation(doc, roster, start, preview) {
  const section = element(doc, 'section');
  section.id = 'patch11-boss-tests';
  section.className = 'enemy-catalog';
  section.setAttribute('aria-labelledby', 'patch11-title');
  const heading = element(doc, 'div');
  heading.className = 'enemy-catalog-heading';
  const title = element(doc, 'h2', preview ? 'ボス戦プレビュー' : 'ボス戦テスト');
  title.id = 'patch11-title';
  heading.append(title);
  const grid = element(doc, 'div');
  grid.className = 'enemy-preview-buttons';
  const buttons = roster.map(profile => {
    const button = element(doc, 'button');
    button.type = 'button';
    button.dataset.patch11Boss = profile.id;
    button.append(element(doc, 'span', profile.name),
      element(doc, 'small', preview ? profile.signature.label : profile.style));
    button.onclick = () => start(profile.id);
    return button;
  });
  grid.append(...buttons);
  section.append(heading, grid);
  doc.querySelector('.start-buttons').after(section);

  const panel = element(doc, 'section');
  panel.id = 'patch11-boss-hud';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'ボスの戦況');
  const name = element(doc, 'strong');
  const health = element(doc, 'meter');
  health.min = 0;
  const number = element(doc, 'span');
  const hint = element(doc, 'span');
  hint.className = 'patch11-boss-hint';
  const technique = element(doc, 'span');
  technique.className = 'patch11-boss-technique';
  panel.append(name, health, number, technique, hint);
  doc.getElementById('hud').append(panel);
  doc.body.classList.toggle('patch11-preview', preview);

  function update(boss) {
    if (!boss) return;
    const hp = Math.max(0, Math.ceil(boss.hp));
    if (health.value !== hp) health.value = hp;
    const label = `${hp} / ${boss.maxHp}`;
    if (number.textContent !== label) number.textContent = label;
    const sequence = boss.patch11Signature;
    const active = sequence && boss.state === 'attack' && boss.data === sequence.action;
    const signature = active ? sequence.definition.id : '';
    const stage = active ? String(sequence.index) : '';
    if (panel.dataset.signature !== signature) panel.dataset.signature = signature;
    if (panel.dataset.signatureStage !== stage) panel.dataset.signatureStage = stage;
    const title = active ? sequence.definition.label : '';
    if (technique.textContent !== title) technique.textContent = title;
    if (!preview) return;
    let cue = boss.npcProfile.tip;
    if (boss.state === 'attack') {
      cue = boss.time < boss.data.windup + boss.data.active ? boss.data.label : '攻撃後の隙';
    }
    if (active) {
      const { action, step, zone, definition, index } = sequence;
      const status = step.stance && boss.time < action.windup ? '盾を構えている'
        : boss.time < (zone?.impactAt ?? action.windup) ? '予備動作'
        : boss.time < (zone?.impactAt ?? action.windup) + action.active ? '攻撃'
        : '振り終わり';
      const stageLabel = step.label === definition.label ? '' : `${index + 1}/${definition.steps.length} ${step.label} · `;
      cue = `${stageLabel}${status} / ${definition.cue}`;
    }
    if (boss.state === 'parried') cue = 'パリィ成功 · 致命の一撃';
    if (hint.textContent !== cue) hint.textContent = cue;
  }

  if (preview) buttons[0].focus();
  return {
    buttons,
    reset(boss) {
      panel.hidden = !boss;
      doc.body.classList.toggle('patch11-duel', Boolean(boss));
      if (!boss) {
        panel.dataset.signature = '';
        panel.dataset.signatureStage = '';
        technique.textContent = '';
        if (preview) buttons[0].focus();
        return;
      }
      name.textContent = boss.npcProfile.name;
      health.max = boss.maxHp;
      health.setAttribute('aria-label', `${boss.npcProfile.name}のHP`);
      update(boss);
    },
    update,
    dispose() {
      doc.body.classList.remove('patch11-preview', 'patch11-duel');
      section.remove();
      panel.remove();
    }
  };
}
