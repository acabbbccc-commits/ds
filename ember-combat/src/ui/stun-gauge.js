import { STUN_DURATION_SECONDS } from '../combat/stamina-rules.js';

export function createStunGauge(documentAdapter) {
  function createTextElement(tag, text) {
    const node = documentAdapter.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  const stunGauge = createTextElement('div');
  stunGauge.id = 'combat-stun-gauge';
  stunGauge.hidden = true;
  stunGauge.setAttribute('role', 'meter');
  stunGauge.setAttribute('aria-label', 'スタン残り時間');
  stunGauge.setAttribute('aria-valuemin', '0');
  stunGauge.setAttribute('aria-valuemax', String(STUN_DURATION_SECONDS));
  const svgElement = tag => documentAdapter.createElementNS ? documentAdapter.createElementNS('http://www.w3.org/2000/svg', tag) : createTextElement(tag);
  const stunSvg = svgElement('svg');
  stunSvg.setAttribute('viewBox', '0 0 240 240');
  stunSvg.setAttribute('aria-hidden', 'true');
  const stunPoint = progress => {
    const angle = (-90 + 360 * progress) * Math.PI / 180;
    return [
      120 + Math.cos(angle) * 78,
      120 + Math.sin(angle) * 78
    ];
  };
  const stunSegments = Array.from({ length: 96 }, (_, i) => {
    const progress = (i + 0.5) / 96;
    const segment = svgElement('path');
    segment.setAttribute('d', `M ${ stunPoint(progress - 0.0033) } A 78 78 0 0 1 ${ stunPoint(progress + 0.0033) }`);
    segment.setAttribute('class', 'combat-stun-tick');
    stunSvg.append(segment);
    return segment;
  });
  const stunCopy = createTextElement('div');
  stunCopy.className = 'combat-stun-copy';
  stunCopy.setAttribute('aria-hidden', 'true');
  stunCopy.append(createTextElement('span', 'パリィ'), createTextElement('span', '可能'));
  stunGauge.append(stunSvg, stunCopy);
  documentAdapter.getElementById('hud')?.append(stunGauge);
  const styles = createTextElement('style');
  styles.id = 'combat-stun-gauge-style';
  styles.textContent = `
    #combat-stun-gauge{position:absolute;left:50%;top:50%;width:202px;height:202px;transform:translate(-50%,-50%);pointer-events:none;z-index:2}
    #combat-stun-gauge[hidden],#combat-stun-gauge [hidden]{display:none}
    #combat-stun-gauge svg{width:100%;height:100%;overflow:visible}
    .combat-stun-tick{fill:none;stroke:#56baff;color:#258dff;stroke-width:10.5;stroke-linecap:butt;filter:drop-shadow(0 0 2px currentColor) drop-shadow(0 0 5px currentColor)}
    .combat-stun-tick.elapsed{opacity:.15;filter:none}
    .combat-stun-copy{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:#a5dbff;font-size:22px;font-weight:500;letter-spacing:4px;line-height:1.2;text-align:center;text-shadow:0 1px 4px #000,0 0 12px #000}
    @media(max-width:600px){#combat-stun-gauge{width:176px;height:176px}.combat-stun-copy{font-size:19px}}
  `;
  (documentAdapter.head || documentAdapter.getElementById('hud')).append(styles);
  let lastElapsed = -1;
  function update(world, active, parryCueVisible = false) {
    const remaining = Math.max(0, Math.min(STUN_DURATION_SECONDS, world.player.stunRemaining || 0));
    stunGauge.hidden = !active || remaining <= 0 || world.player.hp <= 0 || world.finished;
    stunCopy.hidden = parryCueVisible;
    stunGauge.setAttribute('aria-valuenow', remaining.toFixed(2));
    stunGauge.setAttribute('aria-valuetext', `スタン残り${ remaining.toFixed(1) }秒`);
    const elapsed = Math.max(0, Math.ceil((1 - remaining / STUN_DURATION_SECONDS) * stunSegments.length - 0.5));
    if (elapsed !== lastElapsed) {
      for (let i = 0; i < stunSegments.length; i++) {
        stunSegments[i].setAttribute('class', `combat-stun-tick${ i < elapsed ? ' elapsed' : '' }`);
      }
      lastElapsed = elapsed;
    }
  }
  return { styles, stunGauge, update };
}
