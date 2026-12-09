const PART_DAMAGE_COLORS = ['#8de8f4', '#d4b2ff', '#ffbc83', '#a9e78e', '#ff9fb5', '#f4dc7d',
  '#93bbff', '#8cf0c0', '#eaa2f3', '#ff9d8d', '#d4e79a', '#b7d8eb'];

export const partDamageColor = index => PART_DAMAGE_COLORS[index % PART_DAMAGE_COLORS.length];

export function createPartDamageDisplay(doc, mount, effectName) {
  const panel = doc.createElement('section');
  panel.id = 'patch8-part-damage';
  panel.hidden = true;
  const title = doc.createElement('strong');
  title.id = 'patch8-part-damage-title';
  title.textContent = 'パーツ別ダメージ累計';
  const list = doc.createElement('dl');
  list.tabIndex = 0;
  panel.setAttribute('aria-labelledby', title.id);
  panel.append(title, list);
  mount.append(panel);
  const rows = new Map();

  return {
    update(totals, visible) {
      panel.hidden = !visible || totals.size === 0;
      if (!totals.size && rows.size) {
        rows.clear();
        list.textContent = '';
      }
      if (panel.hidden) return;
      let index = 0;
      for (const [effectId, damage] of totals) {
        const color = partDamageColor(index++);
        let row = rows.get(effectId);
        if (!row) {
          const label = effectName(effectId);
          if (!label) continue;
          const name = doc.createElement('dt');
          name.textContent = label;
          row = { value: doc.createElement('dd'), damage: 0 };
          row.value.style.color = color;
          rows.set(effectId, row);
          list.append(name, row.value);
        }
        if (row.damage === damage) continue;
        row.damage = damage;
        row.value.textContent = Math.round(damage).toLocaleString();
      }
    },
    dispose() { panel.remove(); }
  };
}
