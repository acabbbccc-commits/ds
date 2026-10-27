import { incomingParryCue } from '../combat/parry-timing.js';

const NS = 'http://www.w3.org/2000/svg';
const SEGMENTS = 96;
const START = -72;
const SWEEP = -288;
const point = (radius, progress) => {
  const angle = (START + SWEEP * progress) * Math.PI / 180;
  return [120 + Math.cos(angle) * radius, 120 + Math.sin(angle) * radius];
};

export class ParryGauge {
  constructor(el, options) {
    this.el = el;
    this.options = options;
    this.label = el.querySelector('.parry-gauge-label');
    this.hint = el.querySelector('.parry-gauge-hint');
    this.pointer = el.querySelector('.parry-gauge-pointer');
    const bars = el.querySelector('.parry-gauge-bars');
    this.segments = Array.from({ length: SEGMENTS }, (_, i) => {
      const p = (i + .5) / SEGMENTS;
      const a = point(103, p - .0033), b = point(103, p + .0033);
      const segment = document.createElementNS(NS, 'path');
      segment.setAttribute('d', `M ${a} A 103 103 0 0 0 ${b}`);
      bars.append(segment);
      return segment;
    });
  }
  hide() { this.el.hidden = true; }
  update(world, active) {
    const cue = active && this.options.parryGauge !== false ? incomingParryCue(world) : null;
    if (!cue) { this.hide(); return; }
    this.el.hidden = false;
    this.el.dataset.phase = cue.phase;
    this.el.classList.toggle('busy', !cue.canInput);
    this.label.textContent = !cue.canInput ? (world.player.state === 'parry' ? 'パリィ中' : '動作中') : ({ wait: '構えて', ready: 'パリィ', danger: 'NG' })[cue.phase];
    this.hint.textContent = !cue.canInput ? '入力済み / 動作終了待ち' : ({ wait: 'オレンジで LT / R', ready: 'いま LT / R', danger: '入力が間に合わない' })[cue.phase];
    for (let i = 0; i < SEGMENTS; i++) {
      const p = (i + .5) / SEGMENTS;
      const zone = p < cue.orangeStart ? 'wait' : p <= cue.orangeEnd ? 'ready' : 'danger';
      this.segments[i].setAttribute('class', `parry-tick ${zone}${p < cue.progress ? ' elapsed' : ''}`);
    }
    const a = point(89, cue.progress), b = point(119, cue.progress);
    this.pointer.setAttribute('d', `M ${a} L ${b}`);
  }
}
