const styles = `
  #summoner-boss-button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    min-height: 44px;
    width: 100%;
    margin-top: 8px;
    padding: 10px 15px;
    border: 1px solid #aa82b2;
    color: #eedaf1;
    background: #332438;
    letter-spacing: .06em;
    cursor: pointer;
    text-align: left;
  }
  #summoner-boss-button:hover, #summoner-boss-button:focus-visible { background: #523356; }
  #summoner-boss-button span { color: #d9b5df; font-size: 11px; white-space: nowrap; }
  #summoner-status {
    margin-top: 4px;
    color: #a7eed8;
    text-shadow: 0 2px 4px #000;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }
  #summoner-boss-hud {
    position: absolute;
    bottom: 83px;
    left: 50%;
    transform: translateX(-50%);
    width: min(580px, calc(100vw - 560px));
    color: #f9dcec;
    text-shadow: 0 2px 4px #000;
    pointer-events: none;
  }
  #summoner-boss-hud > div:first-child {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 12px;
  }
  #summoner-boss-hud small { color: #e6c2dd; font-variant-numeric: tabular-nums; }
  #summoner-boss-hud .bar { height: 11px; margin-top: 4px; border-color: #bf8cac; }
  #summoner-boss-hud .fill { background: linear-gradient(90deg, #6b295c, #cf79ac); }
  #summoner-controls-guide { color: #a7eed8; }
  #enemy-labels .summoner-friendly { color: #a7eed8; }
  #enemy-labels .summoner-friendly i { background: #6bc9a9; }
  #enemy-labels .summoner-boss-label { display: none; }
  @media (max-width: 880px) {
    #summoner-boss-hud { bottom: 108px; width: 83vw; }
  }
`;

function element(doc, tag, { id, className, text, hidden } = {}) {
  const node = doc.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  if (text) node.textContent = text;
  if (hidden) node.hidden = true;
  return node;
}

function activeSummons(world, owner) {
  return world.enemies.filter(actor => actor.summonOwner === owner && actor.hp > 0).length;
}

export function createSummonerUI(doc, app, startBoss, { summonLimit, staminaCost }) {
  const label = doc.createElement('label');
  const radio = doc.createElement('input');
  radio.type = 'radio';
  radio.name = 'witch-player';
  radio.value = 'summoner';
  label.append(radio, ' サモナー');
  const divider = doc.createTextNode(' ');
  doc.querySelector('#witch-player-mode details').before(divider, label);

  const button = element(doc, 'button', { id: 'summoner-boss-button', text: 'サモナーに挑む' });
  button.type = 'button';
  button.append(element(doc, 'span', { text: 'ボス戦 ↗' }));
  button.onclick = startBoss;
  doc.querySelector('.start-buttons').after(button);
  const buttons = app.enemyPreview?.buttons;
  buttons?.push(button);

  const style = element(doc, 'style', { text: styles });
  doc.head.append(style);
  const status = element(doc, 'div', { id: 'summoner-status', hidden: true });
  doc.querySelector('#hud .vital-bars').append(status);

  const bossHud = element(doc, 'section', { id: 'summoner-boss-hud', hidden: true });
  const title = element(doc, 'strong', { id: 'summoner-boss-name', text: '盟約のサモナー' });
  const vitals = element(doc, 'small');
  const heading = element(doc, 'div');
  heading.append(title, vitals);
  const bar = element(doc, 'div', { className: 'bar' });
  bar.setAttribute('aria-hidden', 'true');
  const fill = element(doc, 'i', { className: 'fill' });
  bar.append(fill);
  bossHud.setAttribute('aria-labelledby', title.id);
  bossHud.append(heading, bar);
  doc.getElementById('hud').append(bossHud);

  const guide = element(doc, 'p', {
    id: 'summoner-controls-guide',
    text: `サモナー：C / 十字↓で味方NPCを召喚。スタミナ${staminaCost}を消費し、同時に${summonLimit}体まで呼べます。`,
    hidden: true
  });
  doc.querySelector('#controls-dialog .dialog-heading').after(guide);

  return {
    get selected() { return radio.checked; },
    refreshGuide(selected) { guide.hidden = !selected; },
    update(world, boss) {
      const player = world.player;
      status.hidden = !player.summonerPlayer || world.finished;
      if (!status.hidden) {
        const count = activeSummons(world, player);
        const cooldown = Math.max(0, player.summonReadyAt - world.clock);
        let state = '召喚可能';
        if (player.state === 'summonerCast') state = '詠唱中';
        else if (count >= summonLimit) state = '上限';
        else if (cooldown > 0) state = `再召喚まで ${cooldown.toFixed(1)}秒`;
        else if (player.stamina < staminaCost) state = 'スタミナ不足';
        const text = `C / 十字↓ 召喚　味方 ${count}/${summonLimit} · ${state}`;
        if (status.textContent !== text) status.textContent = text;
      }
      bossHud.hidden = !boss;
      if (boss) {
        const text = `召喚兵 ${activeSummons(world, boss)}/${summonLimit} · HP ${Math.ceil(boss.hp)} / ${boss.maxHp}`;
        if (vitals.textContent !== text) vitals.textContent = text;
        fill.style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`;
      }
    },
    dispose() {
      const index = buttons?.indexOf(button) ?? -1;
      if (index >= 0) buttons.splice(index, 1);
      for (const node of [divider, label, button, style, status, bossHud, guide]) node.remove();
    }
  };
}
