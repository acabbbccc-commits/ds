export const CRITICAL_SAMPLE_IMPACT_SECONDS = 0.18;
import { COMBAT_SAMPLE_URLS } from './samples.js';
import { WEAPONS } from '../data/weapons.js';
import { COMBO, COMBO_BUTTONS } from '../data/combo.js';
import { CRITICAL_CONTACT_SECONDS, CRITICAL_DURATION_SECONDS } from '../data/critical.js';
export { COMBAT_SAMPLE_URLS };

const WEAPON_AUDIO = {
  sword: 'straight_sword', axe: 'axe', curved: 'curved_sword', mace: 'hammer',
  dagger: 'dagger', spear: 'spear', greatsword: 'colossal_sword',
  blackKnightSword: 'greatsword', heavyKnightGreatsword: 'greatsword', rapier: 'thrusting_sword'
};

export function weaponSoundGroup(event) {
  if (event.projectile) return event.projectile === 'greatArrow' ? 'greatbow' : 'crossbow';
  return WEAPON_AUDIO[event.weapon] || WEAPON_AUDIO[WEAPONS[event.weapon]?.category] || 'straight_sword';
}

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.55;
    this.lastStep = 0;
    this.heartbeat = 0;
    this.samples = new Map();
    this.sampleLoad = null;
  }
  loadSamples() {
    if (!this.sampleLoad) {
      this.sampleLoad = Promise.all(Object.entries(COMBAT_SAMPLE_URLS).map(async ([name, url]) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Combat audio ${name}: ${response.status}`);
        const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
        this.samples.set(name, buffer);
      })).catch(error => {
        this.sampleLoad = null;
        console.error('Combat audio could not be loaded', error);
      });
    }
    return this.sampleLoad;
  }
  playSample(name, offset = 0) {
    const buffer = this.samples.get(name);
    if (!this.ctx || this.muted || !buffer) return false;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    source.onended = () => source.disconnect();
    source.start(this.ctx.currentTime, offset);
    return true;
  }
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const noiseSamples = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseSamples.length; i++) {
        noiseSamples[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    await this.loadSamples();
  }
  setMute(mute) {
    this.muted = mute;
    if (this.master) {
      this.master.gain.setTargetAtTime(mute ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }
  tone(frequencyHz, duration, volume = 0.15, type = 'sine', endFrequencyHz = frequencyHz, delay = 0) {
    if (!this.ctx) {
      return;
    }
    const startTime = this.ctx.currentTime + delay;
    const oscillator = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequencyHz, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(15, endFrequencyHz), startTime + duration);
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(volume, startTime + 0.003);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gainNode);
    gainNode.connect(this.master);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.01);
  }
  noise(duration, volume = 0.2, frequency = 1000, kind = 'bandpass', delay = 0) {
    if (!this.ctx) {
      return;
    }
    const startTime = this.ctx.currentTime + delay;
    const noiseSource = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gainNode = this.ctx.createGain();
    noiseSource.buffer = this.noiseBuffer;
    filter.type = kind;
    filter.frequency.value = frequency;
    filter.Q.value = 0.8;
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(volume, startTime + 0.008);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    noiseSource.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.master);
    noiseSource.start(startTime, Math.random());
    noiseSource.stop(startTime + duration);
  }
  metal(intensity = 1) {
    for (const f of [690, 1273, 2040, 3211]) {
      this.tone(f, 0.22 + Math.random() * 0.12, 0.055 * intensity, 'sine', f * 0.96);
    }
    this.noise(0.07, 0.2 * intensity, 3800);
  }
  play(event) {
    if (event.type === 'comboCue') {
      if (COMBO_BUTTONS.includes(event.button)) this.playSample(`combo:${event.button}`, 0);
      return;
    }
    if (event.type === 'comboEnd') {
      this.stopComboHit();
      return;
    }
    if (event.type === 'hit' && event.combo) {
      if (!event.comboSplash) this.playComboHit(event);
      return;
    }
    if (!this.ctx || this.muted) {
      return;
    }
    if (event.visualOnly) return;
    if (event.type === 'element' && event.element === 'fire') return;
    if (event.type === 'death' || event.type === 'cloth' || event.type === 'land' || event.type === 'groundContact') return;
    if (event.type === 'bossAttack' || (event.type === 'swing' && event.bossPattern)) {
      this.playSample(`witch:${event.pattern || event.bossPattern}`);
      return;
    }
    if (event.actorType === 'torch' && (event.type === 'swing' || (event.type === 'hit' && !event.critical))) {
      this.playSample(event.type === 'hit' ? 'hammer:hit' : `hammer:swing_${event.heavy ? 'heavy' : 'light'}`);
      return;
    }
    if (event.motion === 'shieldBash' && (event.type === 'swing' || (event.type === 'hit' && !event.critical))) {
      this.playSample(event.type === 'swing' ? 'parrySwing' : 'kickHit');
      return;
    }
    if (event.type === 'hit' && !event.critical && event.damageType === 'magic') {
      this.playSample('element:other');
      return;
    }
    const group = weaponSoundGroup(event);
    if (event.type === 'hit') {
      if (event.critical && this.playSample('critical', CRITICAL_SAMPLE_IMPACT_SECONDS)) return;
      if (!event.critical && this.playSample(`${group}:hit`)) {
        return;
      }
    } else if (event.type === 'parry') {
      if (this.playSample('parry')) return;
    } else {
      const sample = event.type === 'swing' ? `${group}:swing_${event.heavy ? 'heavy' : 'light'}`
        : event.type === 'element' ? 'element:other'
        : event.type;
      if (this.playSample(sample)) return;
    }
    switch (event.type) {
    case 'swing':
      this.noise(event.heavy ? 0.28 : 0.18, event.heavy ? 0.25 : 0.15, 850, 'bandpass');
      this.noise(0.12, 0.06, 4200);
      break;
    case 'hit':
      if (event.critical && this.playSample('critical', CRITICAL_SAMPLE_IMPACT_SECONDS)) break;
      this.noise(0.12, event.critical ? 0.7 : 0.32, 600, 'lowpass');
      this.tone(110, 0.16, 0.26, 'triangle', 38);
      if (event.critical) {
        this.tone(54, 0.5, 0.34, 'sine', 25);
        this.noise(0.35, 0.4, 1800);
      }
      break;
    case 'block':
      this.metal(1);
      this.tone(140, 0.18, 0.3, 'triangle', 60);
      break;
    case 'guardbreak':
      this.metal(1.5);
      this.noise(0.3, 0.4, 1700);
      this.tone(230, 0.3, 0.2, 'sawtooth', 65);
      break;
    case 'parry':
      if (this.playSample('parry')) break;
      this.metal(2);
      this.tone(1670, 0.75, 0.22, 'sine', 1150);
      this.tone(840, 0.6, 0.16, 'sine', 790);
      break;
    case 'parrySwing':
      this.noise(0.23, 0.12, 2600);
      break;
    case 'roll':
      this.noise(0.35, 0.18, 600, 'lowpass');
      this.metal(0.16);
      break;
    case 'drink':
      this.noise(0.4, 0.05, 700);
      break;
    case 'heal':
      this.tone(450, 0.65, 0.08, 'sine', 900);
      this.tone(675, 0.8, 0.05, 'sine', 1350);
      break;
    case 'lock':
      this.tone(820, 0.06, 0.045, 'sine', 610);
      break;
    case 'defeat':
      this.tone(70, 2, 0.18, 'triangle', 35);
      this.tone(105, 2, 0.1, 'sine', 52);
      break;
    case 'victory':
      for (let i = 0; i < 4; i++) {
        this.tone([220, 277, 330, 440][i], 1.7, 0.07, 'sine', undefined, i * 0.18);
      }
      break;
    case 'kickHit':
      this.tone(95, 0.18, 0.2, 'triangle', 40);
      this.noise(0.1, 0.2, 500);
      break;
    case 'element':
      this.noise(0.3, 0.22, 5500);
      break;
    case 'bleed':
      this.noise(0.35, 0.5, 500, 'lowpass');
      break;
    }
  }
  stopComboHit() {
    const source = this.comboSource;
    if (!source) return;
    this.comboSource = null;
    try { source.stop(); } catch {}
    source.disconnect();
  }
  playComboHit(event) {
    this.stopComboHit();
    const buffer = this.samples.get('critical');
    if (!this.ctx || this.muted || !buffer) return;
    const source = this.ctx.createBufferSource();
    this.comboSource = source;
    source.buffer = buffer;
    source.connect(this.master);
    source.onended = () => {
      source.disconnect();
      if (this.comboSource === source) this.comboSource = null;
    };
    const duration = event.comboFinisher ? CRITICAL_DURATION_SECONDS - CRITICAL_CONTACT_SECONDS :
      COMBO.strikeSeconds * (event.comboIndex === event.comboHits ? 0.55 : 1);
    source.start(this.ctx.currentTime, CRITICAL_SAMPLE_IMPACT_SECONDS);
    source.stop(this.ctx.currentTime + duration);
  }
  update(player, clock) {
    if (!this.ctx || this.muted) {
      return;
    }
    if (player.hp > 0 && player.hp / player.maxHp < 0.2 && clock > this.heartbeat) {
      this.playSample('heartbeat');
      this.heartbeat = clock + 0.86;
    }

  }
}
