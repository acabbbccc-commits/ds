import { Sound, COMBAT_SAMPLE_URLS } from './sound.js';
import { CombatWorld } from '../combat/world.js';

const sound = new Sound();
let timers = [];
const traces = {};
function trace(torch, kind) {
  const world = new CombatWorld({ encounter: torch ? 'torch' : 'soldier-solo', weapon: 'mace' });
  world.aiFrozen = true;
  const attacker = torch ? world.enemies[0] : world.player;
  const target = torch ? world.player : world.enemies[0];
  attacker.x = target.x = 0;
  attacker.z = 0;
  target.z = 1.25;
  attacker.angle = 0;
  target.angle = Math.PI;
  target.hp = target.maxHp = 100000;
  target.guard = false;
  target.poise = target.maxPoise = 100000;
  world.drainEvents();
  if (!world.startAttack(attacker, kind)) throw new Error('攻撃開始失敗');
  const events = [];
  for (let frame = 0; frame < 480; frame++) {
    for (const event of world.drainEvents()) events.push({ ...event, time: frame / 120 });
    world.step(1 / 120);
  }
  const audit = new Sound();
  audit.ctx = {};
  const selected = [];
  let current;
  audit.playSample = name => { if (!COMBAT_SAMPLE_URLS[name]) return false; selected.push({ name, time: current.time, event: current.type, source: current }); return true; };
  audit.noise = audit.tone = audit.metal = () => { throw new Error('合成音が混入'); };
  for (const event of events) { current = event; audit.play(event); }
  const swing = selected.find(x => x.event === 'swing');
  if (!swing || !selected.some(x => x.event === 'hit')) throw new Error('実命中を再現できません');
  return { events, selected: selected.map(x => ({ ...x, time: x.time - swing.time })) };
}
for (const kind of ['light', 'heavy']) {
  for (const actor of ['player', 'torch']) traces[actor + kind] = trace(actor === 'torch', kind);
  const a = traces['player' + kind].selected.map(x => x.name);
  const b = traces['torch' + kind].selected.map(x => x.name);
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('再生音が不一致: ' + kind + JSON.stringify({ a, b }));
}
document.getElementById('status').textContent = '実戦イベント照合: 通常・強攻撃とも振り音＋ヒット音が一致。炎・着地・合成音の追加なし。';
document.getElementById('log').textContent = JSON.stringify(traces, null, 2);
const actions = ['swing', 'hit', 'all'];
for (const kind of ['light', 'heavy']) {
  const section = document.createElement('section');
  section.innerHTML = '<h2>' + (kind === 'light' ? '通常攻撃' : '強攻撃') + '</h2>';
  for (const actor of ['player', 'torch']) {
    const row = document.createElement('p');
    row.append(actor === 'player' ? '通常メイス　' : '松明亡者　　');
    for (const action of actions) {
      const button = document.createElement('button');
      button.textContent = { swing: '振り音だけ', hit: 'ヒット音だけ', all: '振り→命中' }[action];
      button.onclick = async () => {
        await sound.unlock();
        for (const timer of timers) clearTimeout(timer);
        timers = [];
        const list = traces[actor + kind].selected.filter(x => action === 'all' || x.event === action);
        const origin = list[0].time;
        for (const item of list) timers.push(setTimeout(() => {
          sound.play(item.source);
          document.getElementById('playing').textContent = (actor === 'player' ? '通常メイス' : '松明亡者') + ': ' + item.name;
        }, (item.time - origin) * 1000));
      };
      row.append(button);
    }
    section.append(row);
  }
  document.getElementById('controls').append(section);
}
window.torchAudioCheck = { sound, traces };

