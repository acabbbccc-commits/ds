export function menuDirection(pad, dpad = {}) {
  const x = Number.isFinite(pad?.axes[0]) ? pad.axes[0] : 0;
  const y = Number.isFinite(pad?.axes[1]) ? pad.axes[1] : 0;
  const dx = Number(!!dpad.right) - Number(!!dpad.left);
  const dy = Number(!!dpad.down) - Number(!!dpad.up);
  if (dx || dy) {
    return {
      x: dx,
      y: dy
    };
  }
  if (Math.max(Math.abs(x), Math.abs(y)) < 0.35) {
    return {
      x: 0,
      y: 0
    };
  }
  return Math.abs(y) >= Math.abs(x) ? {
    x: 0,
    y: Math.sign(y)
  } : {
    x: Math.sign(x),
    y: 0
  };
}

export function moveMenuFocus(elements, active, direction) {
  if (!elements.length || !direction) {
    return;
  }
  const index = elements.indexOf(active);
  elements[index < 0 ? 0 : (index + direction + elements.length) % elements.length].focus();
}

export function adjustMenuRange(input, direction) {
  const value = input.value;
  input.stepUp(direction);
  if (input.value !== value) input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function keyboardMenuInput(event, elements, active, back) {
  const key = event.code;
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Space', 'Escape'].includes(key)) {
    return false;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  if (key === 'Escape') {
    if (!event.repeat) {
      back();
    }
    return true;
  }
  if (key === 'Enter' || key === 'Space') {
    if (event.repeat) {
      return true;
    }
    if (active?.tagName === 'SELECT' || active?.type === 'range') {
      moveMenuFocus(elements, active, 1);
    } else if (elements.includes(active)) {
      active.click();
    } else {
      elements[0]?.focus();
    }
    return true;
  }
  const horizontal = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft');
  if (horizontal && active?.type === 'range') {
    adjustMenuRange(active, horizontal);
  } else if (horizontal && active?.tagName === 'SELECT') {
    const count = active.options.length;
    if (count) {
      active.selectedIndex = (active.selectedIndex + horizontal + count) % count;
      active.dispatchEvent(new Event('change'));
    }
  } else {
    moveMenuFocus(elements, active, key === 'ArrowUp' || key === 'ArrowLeft' || key === 'Tab' && event.shiftKey ? -1 : 1);
  }
  return true;
}
