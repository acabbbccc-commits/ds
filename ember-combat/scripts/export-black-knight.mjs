import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import {
  mkdir,
  writeFile
} from 'node:fs/promises';
import { resolve } from 'node:path';
import { CombatWorld } from '../src/combat/world.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { attackRoot } from '../src/combat/attack-motion.js';
import { Rig } from '../src/render/rig.js';
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(value => {
      this.result = value;
      this.onloadend?.();
    });
  }
};
const world = new CombatWorld({ mode: 'blackKnight' });
const actor = world.enemies[0];
actor.x = actor.z = 0;
actor.angle = 0;
const rig = new Rig(actor);
const nodes = [];
rig.update(0, 0);
rig.root.traverse(o => {
  if (o.name) {
    nodes.push(o);
  }
});
const clips = [];

function bake(name, duration, state, id) {
  actor.speed = state === 'walk' ? 1.2 : 0;
  actor.guard = state === 'guard';
  if (id) {
    world.setState(actor, 'idle');
    world.startBlackKnightAttack(actor, id);
  } else {
    actor.state = state === 'walk' ? 'idle' : state;
    actor.duration = duration;
    actor.data = {};
  }
  const samples = new Map(nodes.map(o => [
    o,
    {
      position: [],
      quaternion: []
    }
  ]));
  const times = [];
  for (let i = 0; i <= Math.ceil(duration * 30); i++) {
    const time = Math.min(duration, i / 30);
    times.push(time);
    actor.time = time;
    actor.walkPhase = time * 4.44;
    actor.z = id ? attackRoot(actor.data, time) : 0;
    rig.update(1 / 30, time);
    for (const node of nodes) {
      const s = samples.get(node);
      s.position.push(...node.position.toArray());
      s.quaternion.push(...node.quaternion.toArray());
    }
  }
  const tracks = [];
  for (const node of nodes) {
    const s = samples.get(node);
    tracks.push(new THREE.VectorKeyframeTrack(`${ node.name }.position`, times, s.position), new THREE.QuaternionKeyframeTrack(`${ node.name }.quaternion`, times, s.quaternion));
  }
  clips.push(new THREE.AnimationClip(name, duration, tracks));
}
bake('Idle', 2, 'idle');
bake('Walk', 2, 'walk');
bake('Guard', 2, 'guard');
for (const [id, move] of Object.entries(BLACK_KNIGHT_ATTACKS)) {
  bake(id, move.duration, 'attack', id);
}
bake('Parried', 2.6, 'parried');
bake('Death', 1.2, 'dead');
actor.state = 'idle';
actor.data = {};
actor.z = 0;
actor.guard = false;
actor.speed = 0;
actor.time = 0;
rig.update(0, 0);
rig.root.userData = {
  hp: 710,
  souls: 800,
  source: 'reference/black_knight.mp4',
  animationFPS: 30,
  rootMotion: true,
  rig: 'articulated rigid meshes'
};
const binary = await new GLTFExporter().parseAsync(rig.root, {
  binary: true,
  animations: clips,
  onlyVisible: true
});
const out = resolve(import.meta.dirname, '../../reference/models');
await mkdir(out, { recursive: true });
await writeFile(resolve(out, 'black_knight.glb'), Buffer.from(binary));
await writeFile(resolve(out, 'black_knight.animations.json'), JSON.stringify({
  format: 'glTF 2.0',
  fps: 30,
  hp: 710,
  souls: 800,
  clips: clips.map(c => ({
    name: c.name,
    duration: c.duration,
    tracks: c.tracks.length
  })),
  notes: 'Rigid joint hierarchy, PBR materials, embedded geometry, no external textures. Attack clips include root translation.'
}, null, 2) + '\n');
console.log(`Exported black_knight.glb (${ binary.byteLength } bytes), ${ clips.length } animation clips.`);
