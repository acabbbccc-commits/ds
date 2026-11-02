import { CombatWorld } from '../../src/combat/world.js';
import { WAVE_DIFFICULTIES } from '../../src/data/waves.js';
import { createCombatInformation } from '../../src/ui/combat-information.js';
import { installParryRiposteAssist } from '../../src/patches/parry-riposte-assist.js';

class Element {
  constructor(doc, tag) {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.listeners = [];
  }
  set textContent(value) {
    this.text = value;
    this.children = [];
  }
  get textContent() {
    return (this.text || '') + this.children.map(child => child.textContent).join('');
  }
  append(...children) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }
  after(child) {
    child.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, child);
  }
  before(child) {
    child.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this), 0, child);
  }
  remove() {
    if (this.parent) {
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
    }
    this.parent = null;
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  addEventListener(type, fn, capture) {
    this.listeners.push({
      type,
      fn,
      capture
    });
  }
  removeEventListener(type, fn, capture) {
    this.listeners = this.listeners.filter(listener => listener.type !== type || listener.fn !== fn || listener.capture !== capture);
  }
  click() {
    for (const listener of this.listeners) {
      if (listener.type === 'click' && listener.capture) {
        listener.fn();
      }
    }
    this.onclick?.();
    for (const listener of this.listeners) {
      if (listener.type === 'click' && !listener.capture) {
        listener.fn();
      }
    }
  }
  focus() {
    this.doc.activeElement = this;
  }
}

export function createCombatFixture({assist = false} = {}) {
  const world = new CombatWorld({ weapon: 'blackKnightSword' });
  const remove = assist ? installParryRiposteAssist(world) : () => {};
  const doc = {
    activeElement: null,
    createElement(tag) {
      return new Element(this, tag);
    },
    createElementNS(namespace, tag) {
      return this.createElement(tag);
    }
  };
  doc.root = doc.createElement('main');
  doc.getElementById = id => {
    const find = element => element.id === id ? element : element.children.map(find).find(Boolean);
    return find(doc.root);
  };
  const description = doc.createElement('p');
  description.id = 'wave-description';
  const hud = doc.createElement('div');
  hud.id = 'hud';
  doc.root.append(description, hud);
  const waveButtons = Object.keys(WAVE_DIFFICULTIES).map(difficulty => {
    const button = doc.createElement('button');
    button.dataset.waveDifficulty = difficulty;
    button.onclick = () => world.reset({
      weapon: 'blackKnightSword',
      mode: 'wave',
      waveDifficulty: difficulty
    });
    return button;
  });
  const normalButtons = [...waveButtons];
  const presentation = createCombatInformation(doc);
  waveButtons.push(presentation.dpsButton);
  return { world, doc, waveButtons, normalButtons, waveStarts: normalButtons, presentation, remove };
}
