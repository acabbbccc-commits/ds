import { comboButtonLabel } from './combo-gauge.js';

export function createWaveSynergyMenu(pauseDialog, patch) {
  const doc = pauseDialog.ownerDocument;
  const panel = doc.createElement('fieldset');
  panel.id = 'patch8-wave-synergy';
  panel.hidden = true;
  panel.innerHTML = `
    <legend>コンボシナジー試用</legend>
    <div class="patch8-synergy-selects">
      <label>カテゴリ<select id="patch8-synergy-category"></select></label>
      <label>試すセット<select id="patch8-synergy-first"></select></label>
    </div>
    <ol class="patch8-synergy-sets"></ol>
    <div class="patch8-drop-actions">
      <button id="patch8-synergy-equip" type="button">選んだセットを試す</button>
      <button id="patch8-synergy-clear" type="button">試用を解除</button>
    </div>
    <p class="patch8-synergy-status" role="status"></p>`;
  const resume = pauseDialog.querySelector('#resume-button');
  if (resume) resume.after(panel);
  else pauseDialog.append(panel);

  const category = panel.querySelector('#patch8-synergy-category');
  const first = panel.querySelector('#patch8-synergy-first');
  const setsList = panel.querySelector('ol');
  const equip = panel.querySelector('#patch8-synergy-equip');
  const clear = panel.querySelector('#patch8-synergy-clear');
  const status = panel.querySelector('[role=status]');
  let groups = [];
  const chosenGroup = () => groups[category.selectedIndex];
  function option(label, value) {
    const item = doc.createElement('option');
    item.textContent = label;
    item.value = value;
    return item;
  }

  function renderSets() {
    const { sets } = chosenGroup();
    setsList.replaceChildren(...sets.map(({ hint, cost, parts, names }, index) => {
      const item = doc.createElement('li');
      item.toggleAttribute('data-first', index === first.selectedIndex);
      const heading = doc.createElement('strong');
      heading.textContent = `セット ${index + 1} · コスト ${cost}/4`;
      const lineup = doc.createElement('span');
      lineup.textContent = parts.map(({ button }, stage) =>
        `${names[stage]}（${comboButtonLabel(button, false)}/${comboButtonLabel(button, true)}）`).join(' → ');
      const detail = doc.createElement('small');
      detail.textContent = hint;
      item.append(heading, lineup, detail);
      return item;
    }));
  }

  function renderStatus() {
    const active = patch.activeWaveSynergy;
    const group = active && groups.find(({ id }) => id === active.id);
    clear.disabled = !group;
    status.textContent = group
      ? `試用中 · ${group.name} · セット ${active.firstSet + 1} を次のパリィで使用します。`
      : '試用中は選んだセットを3枠に装備します。所持パーツは変わりません。';
  }

  function selectGroup(firstSet = 0) {
    const { sets } = chosenGroup();
    first.replaceChildren(...sets.map((_, index) => option(`セット ${index + 1}`, index)));
    first.selectedIndex = sets[firstSet] ? firstSet : 0;
    renderSets();
  }

  category.addEventListener('change', () => selectGroup());
  first.addEventListener('change', renderSets);
  equip.addEventListener('click', () => {
    if (patch.equipWaveSynergy(category.value, first.selectedIndex)) renderStatus();
  });
  clear.addEventListener('click', () => {
    patch.clearWaveSynergy();
    equip.focus();
    renderStatus();
  });

  return {
    refresh() {
      const active = patch.activeWaveSynergy;
      const selectedId = category.value;
      const firstSet = first.selectedIndex;
      groups = patch.waveSynergyOptions();
      panel.hidden = groups.length === 0;
      pauseDialog.classList.toggle('patch8-synergy-pause', !panel.hidden);
      if (panel.hidden) return;
      category.replaceChildren(...groups.map(({ name, id }) => option(name, id)));
      if (active && groups.some(({ id }) => id === active.id)) {
        category.value = active.id;
        selectGroup(active.firstSet);
      } else if (groups.some(({ id }) => id === selectedId)) {
        category.value = selectedId;
        selectGroup(firstSet);
      } else {
        selectGroup();
      }
      renderStatus();
    },
    dispose() {
      panel.remove();
      pauseDialog.classList.remove('patch8-synergy-pause');
    }
  };
}
