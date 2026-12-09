import './battle-damage-report.css';

const damageNumber = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 3 });
const copyAmount = amount => Number(amount.toFixed(3));

function formatReport({ heading, context = [], dealt, received, effectiveDealt, effectiveReceived, rows }) {
  return [
    heading,
    ...context,
    `集計\tダメージ\tHP減少`,
    `与ダメージ\t${copyAmount(dealt)}\t${copyAmount(effectiveDealt)}`,
    `被ダメージ\t${copyAmount(received)}\t${copyAmount(effectiveReceived)}`,
    '',
    `与ダメージ内訳\t回数\tダメージ\tHP減少`,
    ...rows.map(({ label, hits, damage, effective }) => [label, hits, copyAmount(damage), copyAmount(effective)].join('\t'))
  ].join('\n');
}

export function createBattleDamageReport(parent, { compact = false } = {}) {
  const doc = parent.ownerDocument;
  const element = doc.createElement('section');
  element.className = compact ? 'battle-damage-report battle-damage-report--compact' : 'battle-damage-report';
  element.setAttribute('aria-label', '戦闘ダメージ記録');
  element.hidden = true;
  element.innerHTML = `
    <header class="battle-damage-heading">
      <h2 aria-live="polite"></h2>
      <button class="battle-damage-copy" type="button">記録をコピー</button>
    </header>
    <dl class="battle-damage-totals">
      <div><dt>与ダメージ</dt><dd><strong></strong><small></small></dd></div>
      <div><dt>被ダメージ</dt><dd><strong></strong><small></small></dd></div>
    </dl>
    <details>
      <summary data-dialog-control>与ダメージ内訳</summary>
      <div class="battle-damage-table">
        <table aria-label="与ダメージ内訳">
          <thead><tr><th scope="col">攻撃・パーツ</th><th scope="col">回数</th><th scope="col">ダメージ</th><th scope="col">HP減少</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </details>
    <p class="battle-damage-copy-status" role="status"></p>
    <textarea aria-label="コピー用の戦闘ダメージ記録" rows="4" readonly hidden></textarea>`;
  parent.append(element);

  const title = element.querySelector('h2');
  const copyButton = element.querySelector('button');
  const [dealt, received] = element.querySelectorAll('strong');
  const [effectiveDealt, effectiveReceived] = element.querySelectorAll('small');
  const details = element.querySelector('details');
  const detailsButton = details.querySelector('summary');
  const tbody = element.querySelector('tbody');
  const status = element.querySelector('[role="status"]');
  const manualCopy = element.querySelector('textarea');
  let report;

  if (compact) {
    const isolatePointer = event => event.stopPropagation();
    element.addEventListener('pointerdown', isolatePointer);
    element.addEventListener('mousedown', isolatePointer);
  }

  manualCopy.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey) event.stopPropagation();
  });

  copyButton.addEventListener('click', async () => {
    if (!report) return;
    const snapshot = report;
    const content = [snapshot, ...(snapshot.history ?? [])].map(formatReport).join('\n\n');
    try {
      await doc.defaultView.navigator.clipboard.writeText(content);
      if (report !== snapshot) return;
      manualCopy.hidden = true;
      status.textContent = 'コピーしました';
      return;
    } catch {
      if (report !== snapshot) return;
    }

    manualCopy.value = content;
    manualCopy.classList.add('battle-damage-copy-attempt');
    manualCopy.hidden = false;
    manualCopy.focus({ preventScroll: true });
    manualCopy.select();
    let copied = false;
    try {
      copied = doc.execCommand('copy');
    } catch {
    }
    manualCopy.classList.remove('battle-damage-copy-attempt');
    manualCopy.hidden = copied;
    if (copied) copyButton.focus({ preventScroll: true });
    status.textContent = copied ? 'コピーしました' : '選択済みの記録を Ctrl+C または ⌘C でコピーできます';
  });

  return {
    element,
    copyButton,
    detailsButton,
    show(nextReport) {
      if (!report) details.open = !compact;
      report = nextReport;
      title.textContent = report.heading;
      dealt.textContent = damageNumber.format(report.dealt);
      received.textContent = damageNumber.format(report.received);
      effectiveDealt.textContent = `HP減少 ${damageNumber.format(report.effectiveDealt)}`;
      effectiveReceived.textContent = `HP減少 ${damageNumber.format(report.effectiveReceived)}`;
      details.hidden = !report.rows.length;
      tbody.replaceChildren(...report.rows.map(({ label, hits, damage, effective }) => {
        const row = doc.createElement('tr');
        const name = doc.createElement('th');
        name.scope = 'row';
        name.textContent = label;
        row.append(name);
        for (const amount of [hits, damage, effective]) row.insertCell().textContent = damageNumber.format(amount);
        return row;
      }));
      status.textContent = '';
      manualCopy.hidden = true;
      element.hidden = false;
    },
    hide() {
      report = undefined;
      element.hidden = true;
    }
  };
}
