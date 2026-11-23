import * as THREE from 'three';

export function material(color, metalness = 0, roughness = .7) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

export function group(parent, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent?.add(node);
  return node;
}

export function mesh(parent, geometry, surface, x = 0, y = 0, z = 0) {
  const node = new THREE.Mesh(geometry, surface);
  node.position.set(x, y, z);
  node.castShadow = true;
  node.receiveShadow = true;
  parent.add(node);
  return node;
}

export function box(parent, surface, w, h, d, x = 0, y = 0, z = 0) {
  return mesh(parent, new THREE.BoxGeometry(w, h, d), surface, x, y, z);
}

export function oval(parent, surface, w, h, d, x = 0, y = 0, z = 0) {
  const node = mesh(parent, new THREE.SphereGeometry(1, 14, 10), surface, x, y, z);
  node.scale.set(w, h, d);
  return node;
}

export function tube(parent, surface, points, radius, segments = 16) {
  const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return mesh(parent, new THREE.TubeGeometry(path, segments, radius, 6), surface);
}

export function lathe(parent, surface, points, depth, x = 0, y = 0, z = 0, steps = 20) {
  const profile = points.map(point => new THREE.Vector2(...point));
  const node = mesh(parent, new THREE.LatheGeometry(profile, steps), surface, x, y, z);
  node.scale.z = depth;
  return node;
}

export function shell(parent, surface, sections, { facets = 20, folds = 0, foldDepth = 0 } = {}) {
  const positions = [];
  const faces = [];
  for (const [row, [height, width, depth, centerZ = 0]] of sections.entries()) {
    for (let column = 0; column < facets; column++) {
      const angle = column * Math.PI * 2 / facets;
      const ridge = 1 + foldDepth * Math.cos(angle * folds + row * .29);
      positions.push(Math.sin(angle) * width * ridge, height, centerZ + Math.cos(angle) * depth * ridge);
      if (row + 1 === sections.length) continue;
      const a = row * facets + column;
      const b = row * facets + (column + 1) % facets;
      faces.push(a, b, a + facets, b, b + facets, a + facets);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, surface);
}

export function drape(parent, surface, sections, thickness = .009) {
  const columns = 7;
  const layerSize = columns * sections.length;
  const positions = [];
  const faces = [];
  for (const sign of [1, -1]) {
    const start = positions.length / 3;
    for (const [row, [y, left, right, z, fold]] of sections.entries()) {
      for (let column = 0; column < columns; column++) {
        const across = column / (columns - 1);
        const wave = Math.cos(Math.PI * across * 2) * -.72 + Math.sin(Math.PI * across * 5 + row * .33) * .31;
        positions.push(left + (right - left) * across, y, z + wave * fold + sign * thickness * .5);
        if (row + 1 === sections.length || column + 1 === columns) continue;
        const a = start + row * columns + column;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        faces.push(...(sign > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
    }
  }
  const perimeter = [];
  for (let column = 0; column < columns; column++) perimeter.push(column);
  for (let row = 1; row < sections.length; row++) perimeter.push(row * columns + columns - 1);
  for (let column = columns - 2; column >= 0; column--) perimeter.push(layerSize - columns + column);
  for (let row = sections.length - 2; row > 0; row--) perimeter.push(row * columns);
  for (const [index, a] of perimeter.entries()) {
    const b = perimeter[(index + 1) % perimeter.length];
    faces.push(a, b, a + layerSize, b, b + layerSize, a + layerSize);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, surface);
}

export function ring(parent, surface, radius, thickness, x, y, z, steps = 20) {
  return mesh(parent, new THREE.TorusGeometry(radius, thickness, 6, steps), surface, x, y, z);
}

export function cutout(parent, surface, points, depth, x = 0, y = 0, z = 0) {
  const shape = new THREE.Shape();
  for (const [index, [px, py]] of points.entries()) {
    if (index === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  shape.closePath();
  return mesh(parent, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), surface, x, y, z);
}

export function disposeMeshes(root) {
  root.removeFromParent();
  const geometry = new Set();
  const surfaces = new Set();
  root.traverse(node => {
    if (node.geometry) geometry.add(node.geometry);
    if (node.material) surfaces.add(node.material);
  });
  for (const item of geometry) item.dispose();
  for (const item of surfaces) item.dispose();
}
