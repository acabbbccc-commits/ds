export function installTest1Patch(context, target = globalThis, now = () => performance.now()) {
  if (context.test1Patch) return context.test1Patch;
  let presses = 0;
  let lastPress = -Infinity;
  let player = null;
  let wave = null;
  const reset = () => {
    presses = 0;
    lastPress = -Infinity;
  };
  const onKeyDown = event => {
    const { world } = context;
    const editable = event.target?.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target?.tagName);
    if (context.mode !== 'play' || !world.waveMode || world.finished || world.player.hp <= 0 || context.patch8_5?.isInputActive() || editable || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) {
      reset();
      return;
    }
    if (event.repeat) return;
    if (event.code !== 'KeyQ') {
      reset();
      return;
    }
    const time = now();
    if (player !== world.player || wave !== world.wave || time - lastPress > 1000) reset();
    player = world.player;
    wave = world.wave;
    lastPress = time;
    if (++presses < 3) return;
    reset();
    event.preventDefault();
    for (const enemy of [...world.live()]) {
      enemy.hp = 0;
      world.kill(enemy);
    }
  };
  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('blur', reset);
  context.test1Patch = {
    uninstall() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('blur', reset);
      reset();
      delete context.test1Patch;
    }
  };
  return context.test1Patch;
}
