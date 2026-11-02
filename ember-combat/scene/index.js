import { cutsceneCatalog } from './catalog.js';
import afterBattleDefaults from './after-battle.json';
import {
  DialoguePlayer,
  validateBattleScenes
} from './dialogue.js';
import { CutsceneStage } from './stage.js';
import './style.css';

export function installCutscenes({renderer, input, onEnter, onLeave}) {
  const player = new DialoguePlayer(cutsceneCatalog);
  let afterBattle = validateBattleScenes(player, afterBattleDefaults);
  let stage;
  let source = 'title';
  let clock = 0;
  let armed = false;
  const choices = document.createElement('section');
  choices.id = 'cutscene-choices';
  choices.setAttribute('aria-label', 'カットシーンを選ぶ');
  const heading = document.createElement('p');
  heading.textContent = 'カットシーンを選ぶ';
  choices.append(heading);
  const buttons = player.list.map(({id, title, description}, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.cutsceneId = id;
    const number = document.createElement('span');
    number.className = 'cutscene-choice-number';
    number.textContent = String(index + 1).padStart(2, '0');
    const copy = document.createElement('span');
    const name = document.createElement('strong');
    name.textContent = title;
    const note = document.createElement('small');
    note.textContent = description;
    copy.append(name, note);
    button.append(number, copy);
    button.onclick = () => play(id);
    choices.append(button);
    return button;
  });
  document.querySelector('.start-buttons').after(choices);
  const overlay = document.createElement('section');
  overlay.id = 'cutscene-overlay';
  overlay.hidden = true;
  overlay.setAttribute('aria-label', '会話カットシーン');
  overlay.innerHTML = `
    <header class="cutscene-heading"><div><span>TALES OF THE COURTYARD</span><h2 id="cutscene-title"></h2></div><button id="cutscene-exit" type="button"></button></header>
    <div class="cutscene-speech" role="status" aria-live="polite" aria-atomic="true"><strong id="cutscene-speaker"></strong><p id="cutscene-text"></p><span class="cutscene-speech-tail" aria-hidden="true"></span></div>
    <div id="cutscene-nameplates" aria-hidden="true"></div>
    <footer class="cutscene-footer"><div><span class="cutscene-footer-label">DIALOGUE</span><span id="cutscene-count"></span><div id="cutscene-dots" aria-hidden="true"></div></div><div class="cutscene-actions"><small>Enter / Space · A / × で進む<br>Esc · B / ○ で終了</small><button id="cutscene-next" type="button"></button></div></footer>`;
  document.body.append(overlay);
  const $ = selector => overlay.querySelector(selector);
  const speech = $('.cutscene-speech');
  const next = $('#cutscene-next');
  const exit = $('#cutscene-exit');
  next.onclick = advance;
  exit.onclick = () => finish('cancelled');
  function showLine() {
    const line = player.line;
    const definition = player.scene;
    $('#cutscene-speaker').textContent = definition.characters[line.speaker].name;
    $('#cutscene-text').textContent = line.text;
    speech.dataset.speaker = line.speaker;
    $('#cutscene-count').textContent = `${ player.index + 1 } / ${ definition.dialogue.length }`;
    next.textContent = player.index === definition.dialogue.length - 1 ? '会話を終える　↵' : '次の台詞へ　↵';
    for (const [index, dot] of [...$('#cutscene-dots').children].entries()) {
      dot.classList.toggle('current', index === player.index);
    }
    for (const plate of $('#cutscene-nameplates').children) {
      plate.classList.toggle('speaking', plate.dataset.character === line.speaker);
    }
  }
  function play(id, options = {}) {
    player.start(id);
    try {
      stage ??= new CutsceneStage(renderer);
      stage.load(player.scene);
    } catch (error) {
      player.stop();
      throw error;
    }
    source = options.source === 'battle' ? 'battle' : 'title';
    clock = 0;
    armed = false;
    onEnter({
      source,
      id
    });
    input.clear();
    $('#cutscene-title').textContent = player.scene.title;
    exit.textContent = source === 'battle' ? '会話を終了　Esc' : 'スタートへ戻る　Esc';
    $('#cutscene-nameplates').replaceChildren(...Object.entries(player.scene.characters).map(([character, definition]) => {
      const plate = document.createElement('span');
      plate.dataset.character = character;
      plate.textContent = definition.name;
      return plate;
    }));
    $('#cutscene-dots').replaceChildren(...player.scene.dialogue.map(() => document.createElement('i')));
    document.body.classList.add('cutscene-active');
    overlay.hidden = false;
    showLine();
    next.focus({ preventScroll: true });
    render();
    return id;
  }
  function finish(reason) {
    if (!player.active && overlay.hidden) {
      return;
    }
    const returnSource = source;
    player.stop();
    overlay.hidden = true;
    document.body.classList.remove('cutscene-active');
    input.clear();
    onLeave({
      source: returnSource,
      reason
    });
  }
  function advance() {
    if (!player.active) {
      return;
    }
    if (player.advance()) {
      finish('completed');
    } else {
      showLine();
      render();
    }
  }
  function render() {
    if (!player.active) {
      return;
    }
    stage.render(clock, player.line.speaker);
    const anchor = stage.project(player.line.speaker, 2.25);
    const bubbleWidth = speech.getBoundingClientRect().width;
    const bubbleHeight = speech.getBoundingClientRect().height;
    const margin = 16 + bubbleWidth / 2;
    const center = Math.max(margin, Math.min(innerWidth - margin, anchor.x));
    speech.style.left = `${ center }px`;
    speech.style.top = `${ Math.max(108 + bubbleHeight, anchor.y) }px`;
    speech.style.setProperty('--tail-x', `${ Math.max(20, Math.min(bubbleWidth - 20, anchor.x - center + bubbleWidth / 2)) }px`);
    speech.style.visibility = anchor.visible ? 'visible' : 'hidden';
    for (const plate of $('#cutscene-nameplates').children) {
      const foot = stage.project(plate.dataset.character, -0.16);
      plate.style.left = `${ foot.x }px`;
      plate.style.top = `${ foot.y }px`;
      plate.style.visibility = foot.visible ? 'visible' : 'hidden';
    }
  }
  addEventListener('keydown', event => {
    if (!player.active || !['Enter', 'Space', 'Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.code)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) {
      return;
    }
    if (event.code === 'Escape') {
      finish('cancelled');
    } else if (event.code === 'Enter' || event.code === 'Space') {
      if (document.activeElement === exit) {
        finish('cancelled');
      } else {
        advance();
      }
    } else {
      (document.activeElement === next ? exit : next).focus({ preventScroll: true });
    }
  }, true);
  const api = {
    buttons,
    get active() {
      return player.active;
    },
    get list() {
      return player.list;
    },
    get state() {
      return player.active ? {
        id: player.scene.id,
        index: player.index,
        speaker: player.line.speaker,
        total: player.scene.dialogue.length,
        source
      } : null;
    },
    play,
    update(deltaTime, frame) {
      if (!player.active) {
        return;
      }
      clock += deltaTime;
      if (!armed) {
        armed = !frame.held.confirm && !frame.held.dodge && !frame.held.menu;
      } else if (frame.pressed.menu || frame.pressed.dodge) {
        finish('cancelled');
      } else if (frame.pressed.confirm) {
        advance();
      }
      render();
    },
    playAfterBattle(outcome) {
      const id = afterBattle[outcome];
      if (!id) {
        return false;
      }
      play(id, { source: 'battle' });
      return true;
    },
    setAfterBattle(outcome, id) {
      afterBattle = validateBattleScenes(player, {
        ...afterBattle,
        [outcome]: id
      });
    },
    get afterBattle() {
      return { ...afterBattle };
    }
  };
  window.emberCutscenes = api;
  return api;
}
