import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { checkNpc } from './checks.js';
import { specialTypes } from './combat.js';
import { armorNames, headNames } from './equipment.js';
import { createNpcModel } from './model.js';
import { walkDuration } from './motions.js';
import { referenceImage, references } from './references.js';
import { NPCS, NPC_STATUS } from './registry.js';
import { motionReferences } from './video-references.js';
import { offhands, weapons } from './weapons.js';

const byId = id => document.getElementById(id);
const viewport = byId('viewport');
const search = byId('npc-search');
const list = byId('npc-list');
const motionSelect = byId('motion-select');
const motionPlay = byId('motion-play');
const motionTime = byId('motion-time');
const image = byId('reference-image');
const commonMotions = [
  { id: 'idle', label: '待機', duration: 2.8 },
  { id: 'guard', label: '防御', duration: 1 },
  { id: 'recoil', label: '攻撃を弾かれる', duration: .45 },
  { id: 'stagger', label: '被弾', duration: .55 },
  { id: 'guardbreak', label: 'ガード崩れ', duration: 1.2 },
  { id: 'parried', label: 'パリィを受ける', duration: 2.6 },
  { id: 'dead', label: '倒れる', duration: 1 },
];
const imageFailed = failed => {
  image.hidden = failed;
  byId('image-error').hidden = !failed;
};
image.addEventListener('error', () => imageFailed(true));
image.addEventListener('load', () => imageFailed(false));

let selected = null;
let model = null;
let animation = commonMotions[0];
let availableMotions = [];
let elapsed = 0;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let lastFrame;

function makeStage() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  } catch {
    const notice = document.createElement('p');
    notice.textContent = 'このブラウザーでは 3D 表示に必要な WebGL を開始できません。';
    viewport.replaceChildren(notice);
    return null;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  viewport.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x242823);
  scene.fog = new THREE.Fog(0x242823, 8, 25);
  const camera = new THREE.PerspectiveCamera(37, 1, .05, 35);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, .99, 0);
  controls.minDistance = 2;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI * .52;
  controls.enablePan = false;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(21, 72), new THREE.MeshStandardMaterial({ color: 0x3f4035, roughness: 1 }));
  ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.053;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.22, .09, 64), new THREE.MeshStandardMaterial({ color: 0x4c4a3d, roughness: .9 }));
  base.receiveShadow = true;
  base.position.y = -.045;
  const key = new THREE.DirectionalLight(0xffe4bd, 2.8);
  key.position.set(-2.2, 4, 3.1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = key.shadow.camera.bottom = -3;
  key.shadow.camera.right = key.shadow.camera.top = 3;
  key.shadow.normalBias = .02;
  const rim = new THREE.DirectionalLight(0x9fc0d2, 2.1);
  rim.position.set(2, 2.7, -3);
  scene.add(ground, base, new THREE.HemisphereLight(0xe0dbca, 0x736153, 2.2), key, rim);
  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = viewport;
    if (!clientWidth || !clientHeight) return;
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
  }).observe(viewport);
  return { renderer, scene, camera, controls };
}

const stage = makeStage();

function frameModel(back) {
  if (!stage || !model) return;
  const { camera, controls } = stage;
  const direction = back === undefined ? camera.position.clone().sub(controls.target).normalize()
    : new THREE.Vector3(back ? -.28 : .33, .12, back ? -1 : 1).normalize();
  const bounds = new THREE.Box3();
  for (let index = 0; index <= 8; index++) {
    model.pose(animation.id, animation.duration * index / 8, animation.attack);
    bounds.union(new THREE.Box3().setFromObject(model.root));
  }
  updateTime();
  const size = bounds.getSize(new THREE.Vector3());
  const fov = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
  const distance = Math.max(2, size.y * .56 / fov, Math.hypot(size.x, size.z) * .58 / (Math.max(.3, aspect) * fov));
  bounds.getCenter(controls.target);
  camera.position.copy(controls.target).addScaledVector(direction, Math.min(controls.maxDistance, distance));
  controls.update();
}

function renderRoster() {
  const query = search.value.trim().toLowerCase();
  const entries = NPCS.filter(npc => [npc.name, npc.alias, npc.id, weapons[npc.loadout.weapon]].some(value => value.toLowerCase().includes(query)));
  byId('npc-count').textContent = `${entries.length} / ${NPCS.length}`;
  list.replaceChildren(...entries.map(npc => {
    const button = document.createElement('button');
    const sub = document.createElement('small');
    button.type = 'button';
    button.className = 'roster-item';
    button.dataset.npc = npc.id;
    button.setAttribute('aria-current', String(npc === selected));
    sub.textContent = weapons[npc.loadout.weapon];
    button.append(npc.name, sub);
    button.addEventListener('click', () => selectNpc(npc, true));
    return button;
  }));
}

function setMotion(id) {
  animation = availableMotions.find(item => item.id === id);
  if (!animation) {
    const attack = selected.combat.attacks.find(item => item.id === id);
    animation = { id: 'attack', attack, duration: attack.windup + attack.active + attack.recovery };
  }
  motionSelect.value = id;
  elapsed = 0;
  motionTime.max = animation.duration;
  const attack = animation.attack;
  const info = byId('attack-info');
  info.replaceChildren();
  if (attack) {
    const category = specialTypes[attack.specialType] ?? (attack.projectile ? '飛翔体' : '近接');
    const timing = `予備動作 ${attack.windup.toFixed(2)}秒 ／ 判定 ${attack.active.toFixed(2)}秒 ／ 後隙 ${attack.recovery.toFixed(2)}秒`;
    info.append(`${category} ／ ${timing}`);
    const source = motionReferences[attack.reference];
    if (source) info.append(' ／ ', externalLink('動き・効果の参考 ↗', source.source));
  }
  updateTime();
}

function selectNpc(npc, updateUrl = false) {
  selected = npc;
  for (const button of list.children) button.setAttribute('aria-current', String(button.dataset.npc === npc.id));
  if (updateUrl) history.replaceState(null, '', `#${npc.id}`);
  model?.dispose();
  model = createNpcModel(npc);
  stage?.scene.add(model.root);
  byId('npc-title').textContent = npc.name;
  byId('npc-alias').textContent = npc.alias;
  const status = NPC_STATUS[npc.id];
  byId('npc-stats').textContent = `HP ${status.maxHp}　スタミナ ${status.maxStamina}　攻撃力 ${status.attackPower}　強靭度 ${status.maxPoise}　報酬 ${status.soulReward}`;
  const reference = references[npc.reference];
  byId('reference-source').href = reference.source;
  byId('reference-name').textContent = reference.title;
  byId('reference-detail').textContent = reference.detail;
  byId('reference-credit').textContent = `${reference.credit} · ${reference.license}`;
  imageFailed(false);
  image.alt = reference.title;
  image.src = referenceImage(npc.reference).href;
  const { loadout } = npc;
  byId('equipment-list').replaceChildren(...[
    ['胴', armorNames[loadout.armor]], ['頭', headNames[loadout.head]], ['武器', weapons[loadout.weapon]], ['副装備', offhands[loadout.offhand]],
  ].flatMap(([label, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    return [dt, dd];
  }));
  byId('qc-list').replaceChildren(...checkNpc(npc, model).map(({ name, pass, detail }) => {
    const row = document.createElement('tr');
    const heading = document.createElement('th');
    const result = document.createElement('td');
    heading.scope = 'row';
    heading.textContent = name;
    result.className = pass ? 'pass' : 'fail';
    result.textContent = `${pass ? '合格' : '要修正'} · ${detail}`;
    row.append(heading, result);
    return row;
  }));
  availableMotions = [
    commonMotions[0],
    { id: 'walk', label: '歩行（CMU 計測）', duration: walkDuration(model.profile) },
    ...commonMotions.slice(1),
  ];
  motionSelect.replaceChildren(...[...availableMotions, ...npc.combat.attacks].map(item => {
    const category = specialTypes[item.specialType];
    return new Option(category ? `${item.label}（${category}）` : item.label, item.id);
  }));
  setMotion('idle');
  frameModel(false);
}

function updateTime() {
  motionTime.value = elapsed;
  const attack = animation.attack;
  const phase = attack && (elapsed < attack.windup ? '予備動作' : elapsed < attack.windup + attack.active ? '判定中' : '後隙');
  byId('motion-clock').textContent = phase ? `${phase} ${elapsed.toFixed(2)} 秒` : `${elapsed.toFixed(2)} 秒`;
  model?.pose(animation.id, elapsed, animation.attack);
}

function setPlaying(value) {
  playing = value;
  motionPlay.textContent = playing ? '一時停止' : '再生';
  motionPlay.setAttribute('aria-pressed', String(playing));
}

function externalLink(title, url) {
  const link = document.createElement('a');
  link.textContent = title;
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function showVideoSources() {
  byId('video-list').replaceChildren(...Object.values(motionReferences).map(source => {
    const card = document.createElement('article');
    const name = document.createElement('strong');
    const text = document.createElement('p');
    const credit = document.createElement('small');
    card.className = 'video-card';
    name.textContent = source.title;
    text.textContent = source.detail;
    credit.append(source.credit);
    if (source.licenseUrl) credit.append(' · ', externalLink(source.license, source.licenseUrl));
    card.append(name, text);
    if (source.video) {
      const video = document.createElement('video');
      video.src = source.video;
      video.preload = 'none';
      video.playsInline = true;
      video.controls = true;
      card.append(video);
    }
    card.append(externalLink(source.linkLabel ?? (source.image ? '連続写真 ↗' : '公開動画 ↗'), source.source));
    if (source.data) card.append('　', externalLink('BVH データ ↗', source.data));
    card.append(credit);
    return card;
  }));
}

search.addEventListener('input', renderRoster);
motionSelect.addEventListener('change', () => {
  setMotion(motionSelect.value);
  frameModel();
});
motionPlay.addEventListener('click', () => setPlaying(!playing));
motionTime.addEventListener('input', () => {
  setPlaying(false);
  elapsed = Number(motionTime.value);
  updateTime();
});
byId('front-view').addEventListener('click', () => frameModel(false));
byId('back-view').addEventListener('click', () => frameModel(true));
window.addEventListener('hashchange', () => {
  const match = NPCS.find(npc => `#${npc.id}` === location.hash);
  if (match && match !== selected) selectNpc(match);
});
setPlaying(playing);
renderRoster();
selectNpc(NPCS.find(npc => `#${npc.id}` === location.hash) ?? NPCS[0]);
showVideoSources();

function frame(now) {
  if (playing && lastFrame !== undefined) {
    elapsed = (elapsed + Math.min(.05, (now - lastFrame) / 1000)) % animation.duration;
    updateTime();
  }
  lastFrame = now;
  if (stage) stage.renderer.render(stage.scene, stage.camera);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
