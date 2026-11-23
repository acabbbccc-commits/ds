import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Box3, Matrix4, Vector3 } from 'three';
import { createNpcModel } from './model.js';
import { walkDuration } from './motions.js';
import { NPCS } from './registry.js';

const cellWidth = 206;
const cellHeight = 248;
const columns = 4;
const sheetWidth = cellWidth * columns;
const sheetHeight = cellHeight * 3;
const tint = [176, 160, 142];
const basis = new Vector3(-.31, .72, .61).normalize();

function polygon(pixel, buffer, a, b, c, shade, offsetX, offsetY) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area >= -1e-5) return;
  const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0])));
  const x1 = Math.min(cellWidth - 1, Math.floor(Math.max(a[0], b[0], c[0])));
  const y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1])));
  const y1 = Math.min(cellHeight - 1, Math.floor(Math.max(a[1], b[1], c[1])));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const s = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / area;
      const t = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
      if (s < 0 || t < 0 || s + t > 1) continue;
      const depth = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]);
      const index = y * cellWidth + x;
      if (depth <= buffer[index]) continue;
      buffer[index] = depth;
      const at = ((offsetY + y) * sheetWidth + x + offsetX) * 3;
      pixel[at] = shade[0];
      pixel[at + 1] = shade[1];
      pixel[at + 2] = shade[2];
    }
  }
}

function render(npc, pixel, index, mode) {
  const { root, pose, profile, dispose } = createNpcModel(npc);
  const attack = npc.combat.attacks[index % npc.combat.attacks.length];
  if (mode === 'attack') pose('attack', attack.windup + .8 * attack.active, attack);
  if (mode === 'walk') pose('walk', walkDuration(profile) * .73);
  if (mode === 'recovery') pose('attack', attack.windup + attack.active + .44 * attack.recovery, attack);
  root.updateMatrixWorld(true);
  const eye = new Vector3(mode === 'front' ? .09 : mode === 'walk' ? .85 : .47, .12, mode === 'back' ? -.86 : .87).normalize();
  const rotation = new Matrix4().lookAt(eye, new Vector3(), new Vector3(0, 1, 0)).invert();
  const bounds = new Box3();
  root.traverse(node => {
    if (!node.isMesh) return;
    const positions = node.geometry.attributes.position;
    const transformed = rotation.clone().multiply(node.matrixWorld);
    const vertex = new Vector3();
    for (let i = 0; i < positions.count; i++) bounds.expandByPoint(vertex.fromBufferAttribute(positions, i).applyMatrix4(transformed));
  });
  const extent = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = Math.min(96 / Math.max(1, npc.height / 1.86), (cellWidth - 24) / extent.x, (cellHeight - 30) / extent.y);
  const depth = new Float32Array(cellWidth * cellHeight).fill(-Infinity);
  const x0 = index % columns * cellWidth;
  const y0 = Math.floor(index / columns) * cellHeight;
  const points = new Vector3();
  const u = new Vector3();
  const v = new Vector3();
  const face = new Vector3();
  root.traverse(node => {
    if (!node.isMesh) return;
    const position = node.geometry.attributes.position;
    const matrix = rotation.clone().multiply(node.matrixWorld);
    const projected = Array.from({ length: position.count }, (_, i) => {
      points.fromBufferAttribute(position, i).applyMatrix4(matrix);
      return [cellWidth * .5 + scale * (points.x - center.x), cellHeight * .5 - scale * (points.y - center.y), points.z];
    });
    const color = node.material.color;
    const rough = node.material.roughness;
    const vertices = node.geometry.index?.array;
    const length = vertices?.length ?? position.count;
    for (let i = 0; i < length; i += 3) {
      const a = projected[vertices ? vertices[i] : i];
      const b = projected[vertices ? vertices[i + 1] : i + 1];
      const c = projected[vertices ? vertices[i + 2] : i + 2];
      u.set(b[0] - a[0], a[1] - b[1], (b[2] - a[2]) * scale);
      v.set(c[0] - a[0], a[1] - c[1], (c[2] - a[2]) * scale);
      face.crossVectors(u, v).normalize();
      if (face.z <= 0) continue;
      const lighting = .62 + Math.max(0, face.dot(basis)) * .99;
      const materials = [color.r, color.g, color.b];
      const shade = materials.map((value, channel) => {
        const specular = (1 - rough) * Math.pow(Math.max(0, face.dot(basis)), 12);
        return Math.min(255, (value * lighting + specular * .32) ** (1 / 2.2) * 237 + (tint[channel] - 140) * .1);
      });
      polygon(pixel, depth, a, b, c, shade, x0, y0);
    }
  });
  dispose();
}

const crcTable = Array.from({ length: 256 }, (_, entry) => {
  let bits = entry;
  for (let i = 0; i < 8; i++) bits = bits & 1 ? 0xedb88320 ^ (bits >>> 1) : bits >>> 1;
  return bits >>> 0;
});

function chunk(type, payload) {
  const result = Buffer.alloc(12 + payload.length);
  result.writeUInt32BE(payload.length, 0);
  result.write(type, 4, 'ascii');
  payload.copy(result, 8);
  let crc = 0xffffffff;
  for (const byte of result.subarray(4, -4)) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4);
  return result;
}

function makePng(rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(sheetWidth, 0);
  header.writeUInt32BE(sheetHeight, 4);
  header[8] = 8;
  header[9] = 2;
  const width = sheetWidth * 3;
  const scan = Buffer.alloc((width + 1) * sheetHeight);
  for (let y = 0; y < sheetHeight; y++) rgb.copy(scan, y * (width + 1) + 1, y * width, (y + 1) * width);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const [destination, ...requested] = process.argv.slice(2);
const modes = requested.length ? requested : ['front'];
if (!destination || !modes.every(mode => ['front', 'three-quarter', 'back', 'attack', 'walk', 'recovery'].includes(mode))) {
  throw new Error('node npc/review-sheet.mjs <directory> [front|three-quarter|back|attack|walk|recovery] …');
}
await mkdir(destination, { recursive: true });
const background = Buffer.alloc(sheetWidth * sheetHeight * 3);
for (let y = 0; y < sheetHeight; y++) {
  for (let x = 0; x < sheetWidth; x++) {
    const at = (y * sheetWidth + x) * 3;
    const floor = 12 * (y % cellHeight) / cellHeight;
    background[at] = 35 + floor;
    background[at + 1] = 38 + floor;
    background[at + 2] = 39 + floor;
    if (x % cellWidth === 0 || y % cellHeight === 0) background.fill(75, at, at + 3);
  }
}
for (const mode of modes) {
  for (let page = 0; page < 3; page++) {
    const pixel = Buffer.from(background);
    NPCS.slice(page * 11, page * 11 + 11).forEach((npc, index) => render(npc, pixel, index, mode));
    await writeFile(join(destination, `${mode}-${page + 1}.png`), makePng(pixel));
  }
}
