import assert from 'node:assert/strict';

const action = name => `[data-mobile-action="${name}"]`;
const stick = name => `[data-mobile-stick="${name}"]`;
const role = name => `#witch-player-mode label:has(input[value="${name}"])`;
const spell = name => `[data-mobile-spell="${name}"]`;

export async function scenarios(page, test) {
  const { tap, show, check, evaluate, drag, point, contact, touch, cancel } = page;
  const isMode = mode => check(`${mode} game mode`, desired => window.__ember.mode === desired, mode);
  const freezeAI = () => evaluate(() => { window.__ember.world.aiFrozen = true; });
  const selected = (selector, property, value) => check(
    `${selector} ${property} = ${value}`,
    (target, key, expected) => document.querySelector(target)?.[key] === expected, selector, property, value
  );
  async function closeDialog(id, selector = '.dialog-heading .close-dialog') {
    await tap(`${id} ${selector}`);
    await selected(id, 'open', false);
  }
  async function leaveBattle() {
    await tap(action('menu'));
    await selected('#pause-dialog', 'open', true);
    await tap('#pause-home');
    await isMode('title');
    await show('#mobile-controls', false);
  }

  await test('title sound and parry gauge settings', async () => {
    await show('#title-screen');
    await show('#mobile-controls', false);
    const muted = await evaluate(() => window.__ember.sound.muted);
    await tap('#sound-button');
    await check('sound toggle', prior => window.__ember.sound.muted === !prior, muted);
    await tap('#sound-button');
    await check('sound restored', prior => window.__ember.sound.muted === prior, muted);
    const gaugeOn = await evaluate(() => document.querySelector('#parry-gauge-on').checked);
    for (const enabled of [!gaugeOn, gaugeOn]) {
      const selector = enabled ? '#parry-gauge-on' : '#parry-gauge-off';
      await tap(`label:has(${selector})`);
      await selected(selector, 'checked', true);
    }
  });

  if (await evaluate(() => window.Capacitor?.getPlatform() === 'android')) {
    await test('Android fullscreen system bars', async () => {
      const pressed = desired => check('system bars state', expected =>
        document.querySelector('#fullscreen-button').getAttribute('aria-pressed') === expected, desired);
      await pressed('true');
      await tap('#fullscreen-button');
      await pressed('false');
      await tap('#fullscreen-button');
      await pressed('true');
    });
  } else if (await evaluate(() => document.fullscreenEnabled)) {
    await test('fullscreen on and off', async () => {
      await tap('#fullscreen-button');
      await check('enter fullscreen', () => Boolean(document.fullscreenElement));
      await tap('#fullscreen-button');
      await check('exit fullscreen', () => !document.fullscreenElement);
    });
  }

  await test('title settings dialogs and progression tabs', async () => {
    await tap('#controls-button');
    await selected('#controls-dialog', 'open', true);
    await closeDialog('#controls-dialog');
    await tap('#progression-button');
    await selected('#progression-dialog', 'open', true);
    for (const name of ['shop', 'equipment', 'level']) {
      await tap(`[data-progress-tab="${name}"]`);
      await show(`[data-progress-panel="${name}"]`);
    }
    await closeDialog('#progression-dialog');
    await tap('#weapon-upgrade-button');
    await selected('#weapon-upgrade-dialog', 'open', true);
    await show('#weapon-upgrade-list button');
    await closeDialog('#weapon-upgrade-dialog');
    await tap('#patch8-equipment-button');
    await selected('#patch8-equipment', 'open', true);
    await closeDialog('#patch8-equipment');
    await tap('#delete-save-button');
    await selected('#delete-save-dialog', 'open', true);
    await closeDialog('#delete-save-dialog', '.text-button');
  });

  await test('normal battle and pause menu actions', async () => {
    await tap('#start-button');
    await isMode('play');
    await freezeAI();
    await show('#mobile-controls');
    await tap(action('menu'));
    await isMode('pause');
    await show('#mobile-controls', false);
    await tap('#pause-controls');
    await selected('#controls-dialog', 'open', true);
    await closeDialog('#controls-dialog');
    await selected('#pause-dialog', 'open', true);
    await tap('#resume-button');
    await isMode('play');
    await show('#mobile-controls');
    await tap(action('menu'));
    await isMode('pause');
    await evaluate(() => {
      const { player } = window.__ember.world;
      player.hp = player.maxHp - 1;
    });
    await tap('#restart-button');
    await isMode('play');
    await freezeAI();
    await check('restarted battle with full HP', () => {
      const { mode, world } = window.__ember;
      return mode === 'play' && world.player.hp === world.player.maxHp;
    });
    await leaveBattle();
  });

  await test('loadout apply and wave start', async () => {
    await tap('#loadout-button');
    await selected('#loadout-dialog', 'open', true);
    await tap('#apply-loadout');
    await isMode('play');
    await freezeAI();
    await leaveBattle();
    await tap('[data-wave-difficulty="hard"][data-wave-stage="5"]');
    await check('selected wave difficulty and stage', () => {
      const { world } = window.__ember;
      return world.waveMode && world.waveDifficulty === 'hard' && world.waveStage === 5;
    });
    await freezeAI();
    await show('#wave-status');
    await leaveBattle();
  });

  await test('cutscene next and exit', async () => {
    await tap('[data-cutscene-id]');
    await show('#cutscene-overlay');
    const counter = await evaluate(() => document.querySelector('#cutscene-count').textContent);
    await tap('#cutscene-next');
    await check('next line of dialogue', previous => document.querySelector('#cutscene-count').textContent !== previous, counter);
    await tap('#cutscene-exit');
    await show('#cutscene-overlay', false);
    await show('#title-screen');
  });

  await test('knight preview controls', async () => {
    await tap('#enemy-preview-buttons button');
    await show('#enemy-preview');
    await tap('#enemy-pause');
    await check('preview paused', () => document.querySelector('#enemy-pause').getAttribute('aria-pressed') === 'true');
    const time = await evaluate(() => +document.querySelector('#enemy-time').value);
    await tap('#enemy-step');
    await check('preview moved one frame', previous => +document.querySelector('#enemy-time').value > previous, time);
    await tap('#enemy-loop');
    await selected('#enemy-loop', 'checked', false);
    const expanded = await evaluate(() => document.querySelector('#enemy-reference-toggle').getAttribute('aria-expanded'));
    await tap('#enemy-reference-toggle');
    await check('reference panel toggled', previous => document.querySelector('#enemy-reference-toggle').getAttribute('aria-expanded') !== previous, expanded);
    await tap('#enemy-exit');
    await isMode('title');
  });

  await test('black knight test and NPC team spectator starts', async () => {
    await tap('#black-knight-button');
    await show('#black-knight-panel');
    await tap('#knight-reset');
    await isMode('play');
    await freezeAI();
    await leaveBattle();
    await tap('#npc-team-battle-button');
    await show('#npc-team-battle-status');
    await check('NPC battle created', () => window.__ember.world.npcTeamBattle?.combatants.length > 0);
    await leaveBattle();
  });

  await test('input test opens and applies a repeatable group fixture', async () => {
    await tap('#test-mode-button');
    await isMode('play');
    await show('#debug-panel');
    await tap('.debug-setup summary');
    await selected('.debug-setup', 'open', true);
    // Select values set up a reproducible test arena. All actions under test use touch.
    await evaluate(() => {
      document.querySelector('#qa-weapon').value = 'sword';
      document.querySelector('#qa-shield').value = 'kite';
      document.querySelector('#qa-speed').value = '1';
      document.querySelector('#qa-scene').value = 'group';
    });
    await tap('#qa-apply');
    await selected('.debug-setup', 'open', false);
    await check('frozen three-opponent test arena', () => {
      const { world } = window.__ember;
      return world.aiFrozen && world.enemies.length === 3 && world.player.weapon === 'sword';
    });
    await evaluate(() => {
      const { world } = window.__ember;
      const drain = world.drainEvents;
      window.__mobileTouchEvents = [];
      world.drainEvents = function () {
        const events = drain.call(this);
        for (const event of events) {
          if (event.id === this.player.id) {
            window.__mobileTouchEvents.push({ type: event.type, motion: event.motion, kind: event.kind });
          }
        }
        return events;
      };
    });
  });

  const clearEvents = () => evaluate(() => { window.__mobileTouchEvents.length = 0; });
  const event = (type, key, value) => check(
    `${type} ${value ?? ''}`.trim(),
    (name, property, expected) => window.__mobileTouchEvents.some(item =>
      item.type === name && (!property || item[property] === expected)
    ), type, key, value
  );
  const idle = () => check('player ready for next action', () => window.__ember.world.player.state === 'idle');
  const replenish = () => evaluate(() => {
    const { player } = window.__ember.world;
    player.stamina = player.maxStamina;
  });

  await test('movement stick and touch release', async () => {
    const start = await evaluate(() => {
      const { x, z } = window.__ember.world.player;
      return [x, z];
    });
    await drag(stick('move'), [0, -0.42], () => check('player moved', ([x, z]) => {
      const player = window.__ember.world.player;
      return Math.hypot(player.x - x, player.z - z) > 0.25;
    }, start));
    await check('movement stops after release', () => window.__ember.world.locomotion === 'idle');
  });

  await test('camera stick changes the view', async () => {
    const yaw = await evaluate(() => window.__ember.scene.yaw);
    await drag(stick('camera'), [0.43, 0], () => check(
      'camera rotated', start => Math.abs(window.__ember.scene.yaw - start) > 0.1, yaw
    ));
  });

  await test('lock, change target with camera, then unlock', async () => {
    await tap(action('lock'));
    const locked = await check('locked enemy', () => window.__ember.world.lock?.id);
    await drag(stick('camera'), [0.45, 0], () => check('lock switched to a different enemy', prior => {
      const target = window.__ember.world.lock?.id;
      return target !== undefined && target !== prior;
    }, locked));
    await tap(action('lock'));
    await check('lock released', () => !window.__ember.world.lock);
  });

  for (const name of ['light', 'heavy']) {
    await test(`${name} attack tap starts combat motion`, async () => {
      await replenish();
      await clearEvents();
      await tap(action(name));
      await event('motionStarted', 'motion', name);
      await idle();
    });
  }

  await test('attack hold selects the alternate move', async () => {
    await evaluate(() => {
      const { world } = window.__ember;
      world.equip(world.player, { weapon: 'balderSideSword' });
      world.player.stamina = world.player.maxStamina;
    });
    await tap(action('light'), () => check('alternate attack move', () =>
      window.__ember.world.player.data.moveId === 'balderSword.doubleThrust'
    ));
    await idle();
    await evaluate(() => {
      const { world } = window.__ember;
      world.equip(world.player, { weapon: 'sword' });
    });
  });

  await test('guard hold, release and cancellation', async () => {
    const guarding = () => window.__ember.world.player.guard;
    await tap(action('guard'), () => check('guard raised', guarding));
    await check('guard lowered on release', () => !window.__ember.world.player.guard);
    await touch('touchStart', [contact(await point(action('guard')))]);
    try {
      await check('guard raised before cancellation', guarding);
    } finally {
      await cancel();
    }
    await check('guard lowered on cancellation', () => !window.__ember.world.player.guard);
  });

  await test('parry and dodge taps', async () => {
    await replenish();
    for (const [name, motion] of [['parry', 'parry'], ['dodge', 'backstep']]) {
      await clearEvents();
      await tap(action(name));
      await event('motionStarted', 'motion', motion);
      await idle();
    }
  });

  await test('parry combo covers the combat buttons with enlarged K and J touch targets', async () => {
    const buttons = ['heavy', 'light'].map(action);
    const covered = ['heal', 'lock', 'stance', 'parry', 'guard', 'dodge'].map(action);
    const normal = await Promise.all(buttons.map(point));
    const heal = await point(action('heal'));
    await evaluate(() => {
      const { world } = window.__ember;
      world.setState(world.enemies[0], 'parried', 2.6, { parriedBy: world.player.id });
    });
    try {
      await show('#combo-gauge');
      for (const selector of covered) await show(selector, false);
      const enlarged = await Promise.all(buttons.map(point));
      const [heavy, light] = enlarged;
      assert.ok(heavy.y < light.y);
      assert.equal(heavy.y - heavy.height / 2, heal.y - heal.height / 2);
      assert.equal(light.y + light.height / 2, normal[1].y + normal[1].height / 2);
      for (const [index, selector] of buttons.entries()) {
        const { x, y, width, height } = enlarged[index];
        assert.ok(width > normal[index].width && height > normal[index].height);
        const expandedPoint = { x, y: y - height / 2 + 2 };
        assert.equal(await evaluate((selector, { x, y }) =>
          Boolean(document.elementFromPoint(x, y)?.closest(selector)), selector, expandedPoint), true);
      }
    } finally {
      await evaluate(() => {
        const { world } = window.__ember;
        world.comboState.finish('skipped');
        world.setState(world.enemies[0], 'idle');
      });
    }
    await show('#combo-gauge', false);
    for (const selector of covered) await show(selector);
    for (const [index, selector] of buttons.entries()) {
      const { width, height } = await point(selector);
      assert.equal(width, normal[index].width);
      assert.equal(height, normal[index].height);
    }
  });

  await test('simultaneous movement and dodge hold produce a sprint', async () => {
    await replenish();
    await clearEvents();
    await drag(stick('move'), [0, -0.43], () => event('locomotion', 'motion', 'sprint'), action('dodge'));
    await check('sprint stopped after release', () => window.__ember.world.locomotion === 'idle');
  });

  await test('simultaneous movement and dodge tap produce a directional roll', async () => {
    await replenish();
    await idle();
    await clearEvents();
    // Use QA slow motion so compositor delays cannot turn the short touch into a sprint.
    await evaluate(() => { window.__ember.world.timeScale = 0.25; });
    try {
      await drag(stick('move'), [0.43, 0], async () => {}, action('dodge'));
      await event('motionStarted', 'motion', 'roll');
    } finally {
      await evaluate(() => { window.__ember.world.timeScale = 1; });
    }
    await idle();
  });

  await test('stance tap changes hands', async () => {
    const twoHanded = await evaluate(() => window.__ember.world.player.twoHand);
    await tap(action('stance'));
    await check('changed weapon stance', before => window.__ember.world.player.twoHand !== before, twoHanded);
    await idle();
  });

  await test('heal tap consumes a flask and restores HP', async () => {
    const startingFlasks = await evaluate(() => {
      const { world } = window.__ember;
      world.player.hp = 100;
      return world.flasks;
    });
    await tap(action('heal'));
    await check('heal spent one flask and restored HP', before => {
      const { world } = window.__ember;
      return world.flasks === before - 1 && world.player.hp > 100;
    }, startingFlasks);
    await idle();
  });

  for (const [name, property] of [['weaponNext', 'weapon'], ['shieldNext', 'shield'], ['armorNext', 'armorSet']]) {
    await test(`${name} tap changes equipped item`, async () => {
      const equipped = await evaluate(key => window.__ember.world.player[key], property);
      await tap(action(name));
      await check(`${property} changed`, (key, previous) => window.__ember.world.player[key] !== previous, property, equipped);
    });
  }

  await test('input log records touch, then clears and closes by tap', async () => {
    await show('#debug-history .debug-touch');
    await tap('#debug-clear');
    await selected('#debug-count', 'textContent', '0 EVENTS');
    await tap('#debug-close');
    await show('#debug-panel', false);
    await leaveBattle();
  });

  await test('battle result retry and title buttons', async () => {
    async function defeat() {
      await evaluate(() => {
        const { world } = window.__ember;
        world.player.hp = 0;
        world.kill(world.player);
      });
      await isMode('result');
      await show('#result');
      await show('#mobile-controls', false);
    }
    await tap('#start-button');
    await isMode('play');
    await defeat();
    await tap('#retry-button');
    await isMode('play');
    await defeat();
    await tap('#result-home');
    await isMode('title');
  });

  await test('summoner mode and summon tap', async () => {
    await tap(role('summoner'));
    await tap('#start-button');
    await check('summoner player created', () => window.__ember.world.player.summonerPlayer);
    await freezeAI();
    await clearEvents();
    await tap(action('summon'));
    await event('summonCast');
    await check('summoned ally joined', () => {
      const { world } = window.__ember;
      return world.enemies.some(actor => actor.summonOwner === world.player && actor.hp > 0);
    });
    await leaveBattle();
  });

  await test('witch mode opens dedicated spell controls', async () => {
    await tap(role('witch'));
    await tap('#start-button');
    await check('witch player created', () => window.__ember.world.player.witchPlayer);
    await freezeAI();
    // Give the spell fixture enough stamina to avoid the post-cast stun between taps.
    await evaluate(() => {
      const { player } = window.__ember.world;
      player.maxStamina = Math.max(player.maxStamina, 40);
    });
    await show(action('stance'), false);
  });

  for (const name of ['astral', 'lotus', 'frost', 'thunder', 'eclipse', 'spiral', 'prism', 'scythe', 'lance', 'hammer']) {
    await test(`witch ${name} tap starts the matching spell`, async () => {
      // End the previous spell so each control is exercised from the same ready state.
      await evaluate(() => {
        const { world } = window.__ember;
        world.setState(world.player, 'idle');
        world.player.stamina = world.player.maxStamina;
      });
      await clearEvents();
      await tap(spell(name));
      await event('attackStart', 'kind', name);
    });
  }

  await test('return to normal player after witch mode', async () => {
    await leaveBattle();
    await tap(role('normal'));
    await check('normal player selected', () => document.querySelector('#witch-player-mode input[value="normal"]').checked);
    assert.equal(await evaluate(() => window.__ember.mode), 'title');
  });
}
