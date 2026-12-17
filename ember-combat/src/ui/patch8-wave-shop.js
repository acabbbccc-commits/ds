const shopStyle = `
  #patch8-wave-shop {
    width:min(1050px,96vw);max-width:96vw;max-height:94vh;padding:0;overflow:hidden;
    background:linear-gradient(125deg,#252c23,#141d19 55%);border-color:#cfa66975;
    font-size:13px;line-height:1.5;--gold:#f0cc8f;--subtle:#b3c2ad;--edge:#aec39b38;
  }
  #patch8-wave-shop[open] {display:grid;grid-template-rows:auto minmax(0,1fr) auto}
  #patch8-wave-shop :is(header,footer,.shop-row) {display:flex;align-items:center;justify-content:space-between;gap:10px}
  #patch8-wave-shop :is(header,footer) {padding:12px 22px;background:#11191299}
  #patch8-wave-shop header {border-bottom:1px solid var(--edge)}
  #patch8-wave-shop h2 {margin:0;font-size:22px;letter-spacing:.08em}
  #patch8-wave-shop h3 {font-size:14px;font-weight:500;margin:0}
  #patch8-wave-shop p {margin:0}
  #patch8-wave-shop .shop-wave {font:11px Georgia,serif;letter-spacing:.18em;color:var(--gold)}
  #patch8-wave-shop .shop-wallet {display:flex;align-items:center;gap:12px;text-align:right;color:var(--subtle);white-space:nowrap;font-size:12px}
  #patch8-wave-shop .shop-wallet strong {font:28px Georgia,serif;color:var(--gold);margin-left:6px}
  #patch8-wave-shop .shop-body {
    overflow:auto;overscroll-behavior:contain;display:grid;align-items:start;gap:22px;
    grid-template-columns:minmax(0,1fr) minmax(0,1.18fr);padding:16px 22px;
  }
  #patch8-wave-shop section {display:grid;gap:9px;min-width:0}
  #patch8-wave-shop .shop-slots,#patch8-wave-shop .shop-offers {display:grid;gap:6px}
  #patch8-wave-shop :is(button,select) {padding:7px 10px;border:1px solid var(--edge);background:#10181299;min-width:0}
  #patch8-wave-shop :is(button,select):focus {outline-offset:1px}
  #patch8-wave-shop button:enabled:hover {background:#a3ae8822;border-color:#bbcba7}
  #patch8-wave-shop button:disabled {cursor:default;opacity:1;color:#abb1a4;border-color:#8b937c44;background:#212921}
  #patch8-wave-shop .shop-slot {display:flex;align-items:center;gap:12px;text-align:left}
  #patch8-wave-shop .shop-slot[aria-pressed=true] {background:#d6ae6720;border-color:#deb16e}
  #patch8-wave-shop .shop-slot b {font:21px Georgia,serif;color:var(--gold)}
  #patch8-wave-shop .shop-meta {display:block;font-size:12px;color:var(--subtle);margin-top:2px}
  #patch8-wave-shop .shop-detail {color:#d5dfcf;font-size:12px;overflow-wrap:anywhere;white-space:pre-line}
  #patch8-wave-shop .shop-upgrade {color:var(--gold);font-size:12px;flex-wrap:wrap}
  #patch8-wave-shop .shop-upgrade span {margin-right:auto}
  #patch8-wave-shop .shop-reserve {border-top:1px solid var(--edge);padding-top:10px;display:grid;gap:6px}
  #patch8-wave-shop select {width:100%;font:inherit;color:inherit;background:#161e19}
  #patch8-wave-shop .shop-offer {display:grid;gap:7px;padding:11px 13px;background:#10181385;border:1px solid var(--edge)}
  #patch8-wave-shop .shop-offer strong {font-size:14px;color:#efe0bf;font-weight:500}
  #patch8-wave-shop .shop-price {color:var(--gold);font:20px Georgia,serif;white-space:nowrap}
  #patch8-wave-shop .shop-action {border-color:#d5b07788;color:var(--gold);background:#c69b6212;white-space:nowrap}
  #patch8-wave-shop .shop-warning {color:#ffbf9a;font-size:12px}
  #patch8-wave-shop footer {border-top:1px solid var(--edge);color:var(--subtle);font-size:12px}
  #patch8-wave-shop .shop-continue {background:#e1bc80;color:#171d15;font-size:14px;padding:10px 22px;white-space:nowrap}
  #patch8-wave-shop .shop-continue:hover {background:#f5d396}
  @media (max-width:800px) {
    #patch8-wave-shop .shop-body {grid-template-columns:minmax(0,1fr);padding:12px;gap:16px}
    #patch8-wave-shop :is(header,footer) {padding:10px 12px}
    #patch8-wave-shop .shop-wallet {display:block;font-size:11px}
    #patch8-wave-shop .shop-wallet strong {font-size:20px}
    #patch8-wave-shop h2 {font-size:16px}
    #patch8-wave-shop .shop-continue {font-size:13px;padding:8px 10px}
    #patch8-wave-shop .shop-offer .shop-row {flex-wrap:wrap;gap:5px}
  }
`;

export function createWaveShopMenu(doc, context, api) {
  const dialog = doc.createElement('dialog');
  dialog.id = 'patch8-wave-shop';
  dialog.className = 'panel-dialog';
  dialog.setAttribute('aria-labelledby', 'patch8-shop-title');
  dialog.innerHTML = `
    <style>${shopStyle}</style>
    <header>
      <div><span class="shop-wave"></span><h2 id="patch8-shop-title">コンボパーツ購入・強化</h2></div>
      <div class="shop-wallet"><span></span><div>所持金<strong></strong></div></div>
    </header>
    <div class="shop-body">
      <section>
        <div class="shop-row"><h3>装備する枠を選択</h3><span class="shop-cost"></span></div>
        <div class="shop-slots"></div>
        <p class="shop-detail shop-current"></p>
        <div class="shop-row shop-upgrade">
          <span></span><button type="button" class="shop-action"></button>
          <button type="button" class="shop-unequip">外す</button>
        </div>
        <div class="shop-reserve">
          <label for="patch8-shop-reserve">所持パーツと交換</label>
          <div class="shop-row">
            <select id="patch8-shop-reserve"></select><button type="button" class="shop-action"></button>
          </div>
          <p class="shop-detail"></p>
        </div>
      </section>
      <section>
        <h3 class="shop-heading"></h3>
        <p class="shop-warning shop-eviction"></p>
        <div class="shop-offers"></div>
      </section>
    </div>
    <footer>
      <div role="status"><p class="shop-message"></p><p class="shop-warning"></p></div>
      <button type="button" class="shop-continue"></button>
    </footer>`;
  doc.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const reserve = get('select');
  const swap = get('.shop-reserve button');
  const upgrade = get('.shop-upgrade .shop-action');
  const proceed = get('.shop-continue');
  let slot = 0;
  const letter = () => 'ABC'[slot];
  const metadata = part => `${part.button}　${part.rhythm}　コスト ${part.cost}`;
  const overLimit = (shop, part) => shop.cost - (shop.slots[slot]?.cost ?? 0) + part.cost > shop.costLimit;
  const shortage = (shop, price) => price > shop.gold ? `（${price - shop.gold} G 不足）` : '';
  const slots = Array.from('ABC', (label, index) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'shop-slot';
    button.innerHTML = `<b>${label}</b><span><span></span><small class="shop-meta"></small></span>`;
    button.onclick = () => {
      slot = index;
      render();
    };
    get('.shop-slots').append(button);
    return button;
  });

  function finishAction(success, message) {
    render(success ? message : '変更できませんでした。装備と所持金をご確認ください。');
    slots[slot].focus();
  }

  function previewReserve(shop) {
    const part = shop.reserves[reserve.selectedIndex];
    if (!part) return;
    get('.shop-reserve .shop-detail').textContent = `${metadata(part)}　基本攻撃 +${part.bonus}%\n${part.description}`;
    swap.disabled = overLimit(shop, part);
    swap.textContent = swap.disabled ? 'コスト超過' : `${letter()}枠に装備`;
    swap.onclick = () => finishAction(api.swapWavePart(part.id, slot), `${letter()}枠に「${part.name}」を装備しました。`);
  }

  function offerCard(shop, part) {
    const card = doc.createElement('div');
    card.className = 'shop-offer';
    card.innerHTML = `
      <div class="shop-row"><strong></strong><span class="shop-price"></span></div>
      <p class="shop-detail"></p>
      <div class="shop-row"><span class="shop-meta"></span><button type="button" class="shop-action"></button></div>`;
    card.querySelector('strong').textContent = part.name;
    card.querySelector('.shop-price').textContent = `${part.price} G`;
    card.querySelector('.shop-detail').textContent = part.description;
    card.querySelector('.shop-meta').textContent = metadata(part);
    const buy = card.querySelector('button');
    buy.disabled = overLimit(shop, part) || shop.gold < part.price;
    buy.textContent = overLimit(shop, part) ? 'コスト超過' : `購入${shortage(shop, part.price)}`;
    buy.setAttribute('aria-label', `${part.name}を${part.price} G で購入して${letter()}枠に装備`);
    buy.onclick = () => finishAction(api.buyWavePart(part.id, slot), `「${part.name}」を購入し、${letter()}枠に装備しました。`);
    return card;
  }

  function render(message = '') {
    const shop = api.waveShop;
    if (!shop) return;
    get('.shop-wave').textContent = `WAVE ${shop.wave} CLEAR`;
    get('.shop-wallet span').textContent = `獲得 +${shop.earned.toLocaleString()} G`;
    get('.shop-wallet strong').textContent = `${shop.gold.toLocaleString()} G`;
    get('.shop-cost').textContent = `装備コスト ${shop.cost} / ${shop.costLimit}`;
    slots.forEach((button, index) => {
      const part = shop.slots[index];
      button.setAttribute('aria-pressed', String(index === slot));
      button.querySelector('span span').textContent = part ? `${part.name}　Lv.${part.level}` : '空き枠';
      button.querySelector('small').textContent = part ? metadata(part) : '基本攻撃';
    });
    const current = shop.slots[slot];
    get('.shop-current').textContent = current?.description ?? '';
    get('.shop-upgrade').hidden = !current;
    if (current) {
      const price = current.upgradePrice;
      const next = price == null ? '' : ` → +${current.bonus + 20}%`;
      get('.shop-upgrade span').textContent = `${letter()}段の基本攻撃 +${current.bonus}%${next}`;
      upgrade.disabled = price == null || price > shop.gold;
      upgrade.textContent = price == null ? (current.level >= 3 ? '強化済み' : '強化不可') : `強化　${price} G${shortage(shop, price)}`;
      upgrade.onclick = () => finishAction(api.upgradeWavePart(slot), `${letter()}枠の「${current.name}」を強化しました。`);
      get('.shop-unequip').onclick = () => finishAction(api.unequipWavePart(slot), `${letter()}枠から「${current.name}」を外しました。`);
    }
    get('.shop-reserve').hidden = !shop.reserves.length;
    const selected = reserve.value;
    reserve.replaceChildren(...shop.reserves.map(part => {
      const option = doc.createElement('option');
      option.value = part.id;
      option.textContent = `${part.name}　Lv.${part.level}　#${part.id}`;
      return option;
    }));
    if (shop.reserves.some(part => String(part.id) === selected)) reserve.value = selected;
    reserve.onchange = () => previewReserve(shop);
    previewReserve(shop);
    get('.shop-heading').textContent = `購入して${letter()}枠に${current ? '入れ替え' : '装備'}`;
    const eviction = get('.shop-eviction');
    eviction.hidden = !shop.eviction || !shop.offers.length;
    eviction.textContent = eviction.hidden ? '' : `所持上限のため、購入すると「${shop.eviction}」がなくなります。`;
    const offers = get('.shop-offers');
    offers.replaceChildren(...shop.offers.map(part => offerCard(shop, part)));
    if (!shop.offers.length) offers.textContent = '今回購入できるパーツはありません。';
    get('.shop-message').textContent = message || '購入せずに進むこともできます。';
    get('footer .shop-warning').textContent = shop.saveError ? '変更を保存できませんでした。' :
      shop.trial ? '購入・強化・装備変更を行うと、シナジーの試用を解除します。' : '';
    proceed.textContent = shop.final ? 'リザルトへ' : shop.wave === 3 ? '難易度選択へ' : '次のウェーブへ';
  }

  proceed.onclick = () => api.closeWaveShop();
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    api.closeWaveShop();
  });
  return {
    show() {
      const shop = api.waveShop;
      if (!shop) return;
      slot = Math.max(0, shop.slots.indexOf(null));
      render();
      context.openDialog(dialog.id);
      slots[slot].focus();
      get('.shop-body').scrollTop = 0;
    },
    dispose() { dialog.remove(); }
  };
}
