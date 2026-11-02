import * as THREE from 'three';
const material = (color, metalness = 0.8, roughness = 0.53) => new THREE.MeshStandardMaterial({
  color,
  metalness,
  roughness
});

function mesh(parent, geometry, mat, position = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geometry, mat);
  m.position.set(...position);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function plate(parent, points, depth, mat, position = [0, 0, 0], bevel = 0.012) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return mesh(parent, new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel
  }), mat, position);
}

function line(parent, points, mat, radius = 0.009) {
  return mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 16, radius, 5, false), mat);
}

function horn(parent, points, mat) {
  for (let i = 0; i < points.length - 1; i++) {
    const from = new THREE.Vector3(...points[i]);
    const to = new THREE.Vector3(...points[i + 1]);
    const delta = to.clone().sub(from);
    const m = mesh(parent, new THREE.CylinderGeometry(i === points.length - 2 ? 0.001 : 0.035 * (1 - (i + 1) / (points.length - 1)), 0.035 * (1 - i / (points.length - 1)), delta.length(), 7), mat, from.clone().add(to).multiplyScalar(0.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  }
}

export function buildBlackKnightArmor(rig) {
  const iron = material(3423040, 0.67, 0.48);
  const rim = material(8087632, 0.76, 0.45);
  const black = material(527118, 0.35, 0.8);
  const chain = material(3554108, 0.65, 0.85);
  rig.armor = iron;
  rig.root.name = 'BlackKnight';
  rig.blackKnightMaterials = {
    iron,
    rim,
    black,
    chain
  };
  const chest = [[-0.25,-0.04], [-0.29,0.3], [-0.18,0.45], [0.18,0.45], [0.29,0.3], [0.25,-0.04], [0,-0.11]];
  plate(rig.spine, chest, 0.22, iron, [0, 0, -0.13]);
  for (const sign of [-1, 1]) {
    line(rig.spine, [
      [0, 0.43, 0.115],
      [
        sign * 0.2,
        0.32,
        0.125
      ],
      [
        sign * 0.25,
        0.08,
        0.12
      ],
      [
        sign * 0.12,
        -0.05,
        0.13
      ]
    ], rim, 0.013);
    line(rig.spine, [
      [0, 0.32, 0.13],
      [
        sign * 0.17,
        0.21,
        0.14
      ],
      [
        sign * 0.2,
        0.1,
        0.14
      ]
    ], rim, 0.006);
    for (let i = 0; i < 3; i++) {
      plate(rig.body, [[-0.24,-0.035], [-0.27,0.035], [0.27,0.035], [0.24,-0.035], [0,-0.07]], 0.24, iron, [
        0,
        0.03 - i * 0.065,
        -0.13
      ]);
    }
    const tasset = plate(rig.body, [[-0.125,0], [0.125,0], [0.15,-0.28], [0,-0.34], [-0.15,-0.28]], 0.055, iron, [
      sign * 0.19,
      -0.11,
      0.02
    ]);
    tasset.rotation.y = sign * 0.32;
    for (const x of [-0.08, 0, 0.08]) {
      line(tasset, [
        [x, -0.04, 0.07],
        [
          x * 0.9,
          -0.24,
          0.07
        ]
      ], rim, 0.006);
    }
  }
  mesh(rig.head, new THREE.LatheGeometry([
    new THREE.Vector2(0.13, -0.13),
    new THREE.Vector2(0.17, 0.03),
    new THREE.Vector2(0.15, 0.23),
    new THREE.Vector2(0.07, 0.34),
    new THREE.Vector2(0, 0.38)
  ], 10), iron, [0, 0.04, 0]);
  plate(rig.head, [[-0.13,0.17], [0,0.23], [0.13,0.17], [0.1,-0.06], [0,-0.2], [-0.1,-0.06]], 0.045, iron, [0, 0.01, 0.105]);
  plate(rig.head, [[-0.125,0.1], [0.125,0.1], [0.105,0.076], [-0.105,0.076]], 0.008, black, [0, 0.04, 0.164], 0.001);
  line(rig.head, [[0,0.3,0.1], [0,0.17,0.18], [0,-0.16,0.17]], rim, 0.01);
  for (const s of [-1, 1]) {
    horn(rig.head, [
      [
        s * 0.12,
        0.22,
        -0.02
      ],
      [
        s * 0.23,
        0.34,
        -0.02
      ],
      [
        s * 0.28,
        0.49,
        0.01
      ],
      [
        s * 0.27,
        0.66,
        0.08
      ]
    ], iron);
    line(rig.head, [
      [
        s * 0.1,
        -0.04,
        0.15
      ],
      [
        s * 0.07,
        -0.12,
        0.17
      ]
    ], rim, 0.006);
  }
  for (const [arm, elbow, hand, sign] of [
      [
        rig.rArm,
        rig.rElbow,
        rig.rHand,
        -1
      ],
      [
        rig.lArm,
        rig.lElbow,
        rig.lHand,
        1
      ]
    ]) {
    mesh(arm, new THREE.SphereGeometry(0.17, 10, 7), chain, [0, -0.12, 0], [0.75, 1.2, 0.8]);
    for (let i = 0; i < 3; i++) {
      const shoulder = mesh(arm, new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.65), iron, [
        sign * i * 0.015,
        -i * 0.055,
        0
      ], [
        0.225 + i * 0.008,
        0.14,
        0.23
      ]);
      shoulder.rotation.z = -sign * 0.2;
      line(arm, [
        [
          -0.17,
          -i * 0.055,
          0.14
        ],
        [
          0,
          0.06 - i * 0.055,
          0.22
        ],
        [
          0.17,
          -i * 0.055,
          0.14
        ]
      ], rim, 0.008);
    }
    mesh(elbow, new THREE.SphereGeometry(0.12, 8, 6), iron, [
      sign * 0.02,
      -0.01,
      0
    ], [1.2, 0.8, 1]);
    mesh(elbow, new THREE.CylinderGeometry(0.085, 0.065, 0.26, 8), iron, [0, -0.15, 0]);
    line(elbow, [
      [
        sign * 0.065,
        -0.03,
        0.06
      ],
      [
        sign * 0.055,
        -0.25,
        0.055
      ]
    ], rim, 0.009);
    mesh(hand, new THREE.SphereGeometry(0.087, 8, 6), iron, [0, -0.01, 0.025], [1, 1, 1.25]);
    for (let i = 0; i < 3; i++) {
      mesh(hand, new THREE.TorusGeometry(0.065, 0.009, 4, 8), rim, [
        0,
        -0.02 + i * 0.025,
        0.02
      ]).rotation.x = Math.PI / 2;
    }
  }
  for (const [leg, knee, sign] of [
      [
        rig.rLeg,
        rig.rKnee,
        -1
      ],
      [
        rig.lLeg,
        rig.lKnee,
        1
      ]
    ]) {
    mesh(leg, new THREE.CylinderGeometry(0.1, 0.08, 0.32, 8), chain, [0, -0.18, 0]);
    plate(leg, [[-0.1,-0.02], [0.1,-0.02], [0.08,-0.31], [0,-0.36], [-0.08,-0.31]], 0.06, iron, [0, 0, 0.07]);
    mesh(knee, new THREE.SphereGeometry(0.12, 8, 6), iron, [0, 0, 0.04], [1, 0.9, 1.3]);
    plate(knee, [[-0.08,-0.02], [0.08,-0.02], [0.075,-0.3], [0,-0.34], [-0.075,-0.3]], 0.09, iron, [0, -0.03, 0.025]);
    line(knee, [[0,-0.03,0.13], [0,-0.29,0.13]], rim, 0.01);
    mesh(knee, new THREE.BoxGeometry(0.18, 0.12, 0.32), iron, [0, -0.35, 0.07]);
    plate(knee, [[-0.095,0.04], [0,0.09], [0.095,0.04], [0.075,-0.035], [-0.075,-0.035]], 0.13, iron, [0, -0.35, 0.2]);
  }
}

export function buildBlackKnightShield(rig) {
  const {iron, rim} = rig.blackKnightMaterials;
  const outline = [[-0.34,0.45], [0,0.53], [0.34,0.45], [0.3,-0.17], [0,-0.63], [-0.3,-0.17]];
  plate(rig.shield, outline, 0.065, rim, [0, 0, 0]);
  plate(rig.shield, outline.map(([x, y]) => [
    x * 0.91,
    y * 0.92
  ]), 0.034, iron, [0, 0, 0.075]);
  line(rig.shield, [[0,0.44,0.125], [0,0,0.17], [0,-0.53,0.125]], rim, 0.015);
  for (const s of [-1, 1]) {
    line(rig.shield, [
      [0, -0.37, 0.13],
      [
        s * 0.2,
        -0.12,
        0.13
      ],
      [
        s * 0.22,
        0.27,
        0.13
      ],
      [
        s * 0.1,
        0.35,
        0.13
      ],
      [
        s * 0.07,
        0.17,
        0.14
      ],
      [
        s * 0.18,
        0.04,
        0.14
      ],
      [0, -0.09, 0.17]
    ], rim, 0.01);
    for (const y of [0.35, 0.05, -0.17]) {
      mesh(rig.shield, new THREE.SphereGeometry(0.015, 6, 4), rim, [
        s * (y < 0 ? 0.17 : 0.26),
        y,
        0.12
      ]);
    }
  }
}

export function buildBlackKnightSword(rig) {
  const {iron, rim, black} = rig.blackKnightMaterials;
  rig.weapon.clear();
  const blade = plate(rig.weapon, [[-0.085,0], [0.085,0], [0.105,1.35], [0.065,1.65], [0,1.91], [-0.065,1.65], [-0.105,1.35]], 0.035, material(6910070, 0.9, 0.38), [0, 0, 0.25], 0.006);
  blade.rotation.x = Math.PI / 2;
  line(rig.weapon, [[0,-0.02,0.28], [0,-0.02,1.8], [0,-0.02,2.12]], rim, 0.009);
  mesh(rig.weapon, new THREE.CylinderGeometry(0.033, 0.033, 0.34, 8), black, [0, 0, 0.03]).rotation.x = Math.PI / 2;
  for (let i = 0; i < 7; i++) {
    mesh(rig.weapon, new THREE.TorusGeometry(0.034, 0.005, 4, 8), rim, [
      0,
      0,
      -0.1 + i * 0.04
    ]);
  }
  const guard = mesh(rig.weapon, new THREE.BoxGeometry(0.38, 0.065, 0.06), iron, [0, 0, 0.22]);
  guard.rotation.y = 0.05;
  for (const s of [-1, 1]) {
    horn(rig.weapon, [
      [
        s * 0.1,
        0,
        0.22
      ],
      [
        s * 0.23,
        0,
        0.2
      ],
      [
        s * 0.29,
        0,
        0.14
      ]
    ], rim);
  }
  mesh(rig.weapon, new THREE.IcosahedronGeometry(0.065, 0), rim, [0, 0, -0.18], [1, 1, 1.4]);
}
