import { incomingParryCue } from '../combat/parry-timing.js';
const NS = 'http://www.w3.org/2000/svg';
const SEGMENTS = 96;
const START = -72;
const SWEEP = -288;
const point = (radius, progress) => {
  const angle = (START + SWEEP * progress) * Math.PI / 180;
  return [
    120 + Math.cos(angle) * radius,
    120 + Math.sin(angle) * radius
  ];
};

export class ParryGauge {
  constructor(element, options) {
    this.el = element;
    this.options = options;
    this.label = element.querySelector('.parry-gauge-label');
    this.hint = element.querySelector('.parry-gauge-hint');
    this.pointer = element.querySelector('.parry-gauge-pointer');
    const bars = element.querySelector('.parry-gauge-bars');
    this.segments = Array.from({ length: SEGMENTS }, (_, i) => {
      const p = (i + 0.5) / SEGMENTS;
      const a = point(103, p - 0.0033);
      const b = point(103, p + 0.0033);
      const segment = document.createElementNS(NS, 'path');
      segment.setAttribute('d', `M ${ a } A 103 103 0 0 0 ${ b }`);
      bars.append(segment);
      return segment;
    });
  }
  hide() {
    this.el.hidden = true;
  }
  update(world, active, rangedCue = null) {
    const meleeCue = active && this.options.parryGauge !== false ? incomingParryCue(world) : null;
    const cue = active && rangedCue && (!meleeCue || rangedCue.remaining < meleeCue.remaining) ? rangedCue : meleeCue;
    if (!cue) {
      this.hide();
      return;
    }
    this.el.hidden = false;
    this.el.dataset.phase = cue.phase;
    this.el.classList.toggle('busy', !cue.canInput);
    this.label.textContent = !cue.canInput ? world.player.state === 'parry' ? 'パリィ中' : '動作中' : {
      wait: '構えて',
      ready: 'パリィ',
      danger: 'NG'
    }[cue.phase];
    this.hint.textContent = !cue.canInput ? '入力済み / 動作終了待ち' : {
      wait: 'オレンジで LT / R',
      ready: 'いま LT / R',
      danger: '入力が間に合わない'
    }[cue.phase];
    for (let segmentIndex = 0; segmentIndex < SEGMENTS; segmentIndex++) {
      const segmentProgress = (segmentIndex + 0.5) / SEGMENTS;
      const zone = segmentProgress < cue.orangeStart ? 'wait' : segmentProgress <= cue.orangeEnd ? 'ready' : 'danger';
      this.segments[segmentIndex].setAttribute('class', `parry-tick ${ zone }${ segmentProgress < cue.progress ? ' elapsed' : '' }`);
    }
    const pointerStart = point(89, cue.progress);
    const pointerEnd = point(119, cue.progress);
    this.pointer.setAttribute('d', `M ${ pointerStart } L ${ pointerEnd }`);
  }
}
