import { eventually } from './devtools.mjs';

export function touchPage(devtools) {
  const { send, evaluate } = devtools;
  const check = (label, fn, ...args) => eventually(label, () => evaluate(fn, ...args));
  const show = (selector, expected = true) => check(
    `${selector} to be ${expected ? 'visible' : 'hidden'}`,
    (target, desired) => {
      const node = document.querySelector(target);
      const visible = Boolean(node?.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
      return visible === desired;
    }, selector, expected
  );

  async function point(selector) {
    return check(`${selector} to have an unobstructed touch target`, target => {
      const node = document.querySelector(target);
      if (!node?.getClientRects().length || node.disabled) return null;
      function center() {
        const box = node.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return node.contains(document.elementFromPoint(x, y)) ? { x, y, width: box.width, height: box.height } : null;
      }
      const current = center();
      if (current) return current;
      node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      return center();
    }, selector);
  }

  const contact = ({ x, y }, id = 0) => ({ id, x, y, radiusX: 2, radiusY: 2 });
  const touch = (type, touchPoints = []) => send('Input.dispatchTouchEvent', { type, touchPoints });
  const release = () => touch('touchEnd');
  const cancel = () => touch('touchCancel');

  async function tap(selector, hold) {
    const at = await point(selector);
    await touch('touchStart', [contact(at)]);
    try {
      if (hold) await hold();
    } finally {
      await release();
    }
  }

  async function drag(selector, [dx, dy], hold, otherSelector) {
    const at = await point(selector);
    const other = otherSelector ? await point(otherSelector) : null;
    // End the button contact before the stick contact for a two-finger gesture.
    const stickId = other ? 1 : 0;
    const to = contact({ x: at.x + at.width * dx, y: at.y + at.height * dy }, stickId);
    await touch('touchStart', [contact(at, stickId)]);
    try {
      await touch('touchMove', [to]);
      if (other) await touch('touchStart', [to, contact(other)]);
      await hold();
    } finally {
      await release();
    }
  }

  return { evaluate, check, show, point, contact, touch, tap, drag, cancel };
}
