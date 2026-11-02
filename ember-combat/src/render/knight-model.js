import * as THREE from 'three';
const metal = (color, roughness = 0.48, metalness = 0.78) => new THREE.MeshStandardMaterial({
  color,
  roughness,
  metalness
});

function mesh(parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function plate(parent, points, depth, mat, pos = [0, 0, 0]) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y));
  s.closePath();
  return mesh(parent, new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 1,
    steps: 1
  }), mat, pos);
}

function tube(parent, points, mat, r = 0.009) {
  return mesh(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 20, r, 5, false), mat);
}

function sphere(parent, mat, pos, scale) {
  return mesh(parent, new THREE.SphereGeometry(1, 12, 8), mat, pos, scale);
}

function rod(parent, from, to, r, mat, end = r) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const v = b.clone().sub(a);
  const m = mesh(parent, new THREE.CylinderGeometry(end, r, v.length(), 9), mat, a.clone().add(b).multiplyScalar(0.5).toArray());
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
  return m;
}

function horn(parent, points, mat) {
  for (let i = 0; i < points.length - 1; i++) {
    rod(parent, points[i], points[i + 1], 0.037 * (1 - i / (points.length - 1)), mat, 0.037 * (1 - (i + 1) / (points.length - 1)));
  }
}

function chainMaterial() {
  const size = 16;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + (y >= 8 ? 4 : 0)) % 8 - 3.5;
      const dy = y % 8 - 3.5;
      const link = Math.abs(Math.hypot(dx, dy * 0.8) - 2.7) < 0.8;
      const n = (y * size + x) * 4;
      const v = link ? 112 : 64;
      data.set([
        v,
        v + 3,
        v + 2,
        255
      ], n);
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(14, 18);
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    color: 8357248,
    map,
    metalness: 0.65,
    roughness: 0.85
  });
}

export function buildKnightArmor(rig, family) {
  const spec = { family };
  const silver = spec.family === 'silver';
  const heavy = spec.family === 'heavy';
  const mats = {
    iron: metal(silver ? 11187117 : heavy ? 5725528 : 5001551),
    edge: metal(silver ? 12957835 : 10194288, 0.38),
    dark: metal(1383196, 0.85, 0.15),
    chain: chainMaterial(),
    cloth: metal(spec.family === 'balder' ? 7553839 : 3160885, 0.98, 0),
    blade: metal(silver ? 14277841 : 11055791, 0.28),
    wood: metal(6440235, 0.9, 0),
    bone: metal(8749941, 0.92, 0)
  };
  rig.armor = mats.iron;
  rig.knightMaterials = mats;
  rig.root.name = rig.actor.type;
  const width = heavy ? 0.35 : 0.255;
  sphere(rig.spine, mats.chain, [0, 0.14, -0.04], [width, 0.32, 0.13]);
  if (heavy) {
    sphere(rig.spine, mats.iron, [0, 0.17, 0.01], [0.39, 0.36, 0.22]);
    for (let i = 0; i < 6; i++) {
      tube(rig.spine, [
        [
          -0.32,
          0.08 + i * 0.045,
          0.14
        ],
        [
          0,
          0.03 + i * 0.045,
          0.24
        ],
        [
          0.32,
          0.08 + i * 0.045,
          0.14
        ]
      ], mats.edge, 0.009);
    }
    rod(rig.spine, [0, -0.05, 0.24], [0, 0.47, 0.15], 0.013, mats.edge);
  } else {
    plate(rig.spine, [
      [-width, -0.03],
      [
        -width - 0.025,
        0.3
      ],
      [-0.13, 0.44],
      [0.13, 0.44],
      [
        width + 0.025,
        0.3
      ],
      [width, -0.03],
      [0, -0.1]
    ], 0.22, mats.iron, [0, 0, -0.12]);
    if (silver) {
      for (let i = 0; i < 5; i++) {
        const y = 0.3 - i * 0.073;
        const w = 0.24 - i * 0.012;
        plate(rig.spine, [
          [
            -w,
            y + 0.07
          ],
          [
            0,
            y - 0.045
          ],
          [
            w,
            y + 0.07
          ],
          [
            w - 0.01,
            y + 0.02
          ],
          [
            0,
            y - 0.1
          ],
          [
            -w + 0.01,
            y + 0.02
          ]
        ], 0.025, mats.iron, [
          0,
          0,
          0.115 + i * 0.005
        ]);
        tube(rig.spine, [
          [
            -w,
            y + 0.07,
            0.15
          ],
          [
            0,
            y - 0.045,
            0.17
          ],
          [
            w,
            y + 0.07,
            0.15
          ]
        ], mats.edge, 0.008);
      }
    } else {
      for (const s of [-1, 1]) {
        tube(rig.spine, [
          [
            s * 0.12,
            0.39,
            0.13
          ],
          [
            s * 0.23,
            0.26,
            0.14
          ],
          [
            s * 0.19,
            0.02,
            0.14
          ],
          [0, -0.07, 0.15]
        ], mats.edge, 0.01);
      }
    }
  }
  for (let i = 0; i < 3; i++) {
    plate(rig.body, [
      [-width, -0.01],
      [
        -width - 0.025,
        0.045
      ],
      [
        width + 0.025,
        0.045
      ],
      [width, -0.01],
      [0, -0.07]
    ], 0.27, mats.iron, [
      0,
      -0.04 - i * 0.06,
      -0.15
    ]);
    for (const s of [-1, 1]) {
      sphere(rig.body, mats.edge, [
        s * (width - 0.025),
        -0.01 - i * 0.06,
        0.14
      ], [0.014, 0.014, 0.01]);
    }
  }
  const skirt = new THREE.CylinderGeometry(heavy ? 0.3 : 0.24, heavy ? 0.43 : 0.31, 0.48, 14, 1, true);
  mesh(rig.body, skirt, mats.chain, [0, -0.34, -0.015]);
  for (const s of [-1, 1]) {
    const p = plate(rig.body, [[-0.12,0], [0.12,0], [0.15,-0.28], [0,-0.37], [-0.14,-0.27]], 0.055, mats.iron, [
      s * (heavy ? 0.27 : 0.19),
      -0.14,
      0.07
    ]);
    p.rotation.y = s * 0.3;
    for (let i = 0; i < 3; i++) {
      tube(p, [
        [
          -0.1,
          -0.04 - i * 0.085,
          0.07
        ],
        [
          0,
          -0.08 - i * 0.085,
          0.08
        ],
        [
          0.1,
          -0.04 - i * 0.085,
          0.07
        ]
      ], mats.edge, 0.006);
    }
  }
  if (silver) {
    buildSilverHelm(rig, mats);
  } else if (heavy) {
    buildHeavyHelm(rig, mats);
  } else {
    buildBalderHelm(rig, mats);
  }
  for (const [arm, elbow, hand, s] of [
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
    sphere(arm, mats.chain, [0, -0.15, 0], [0.1, 0.22, 0.1]);
    const shoulder = heavy ? 0.275 : silver ? 0.22 : 0.18;
    for (let i = 0; i < 3; i++) {
      const p = mesh(arm, new THREE.SphereGeometry(1, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.65), mats.iron, [
        s * i * 0.02,
        -i * 0.055,
        0
      ], [shoulder, 0.14, shoulder]);
      p.rotation.z = -s * 0.18;
      tube(arm, [
        [
          -shoulder * 0.8,
          -i * 0.055,
          0.1
        ],
        [
          0,
          0.06 - i * 0.055,
          shoulder
        ],
        [
          shoulder * 0.8,
          -i * 0.055,
          0.1
        ]
      ], mats.edge, 0.008);
    }
    if (silver) {
      plate(arm, [[-0.18,0.04], [0,0.15], [0.22,0.03], [0.24,-0.13], [0,-0.075]], 0.1, mats.iron, [
        s * 0.03,
        0,
        -0.04
      ]);
    }
    sphere(elbow, mats.iron, [0, 0, 0.02], [0.13, 0.1, 0.13]);
    mesh(elbow, new THREE.CylinderGeometry(0.088, 0.065, 0.27, 10), mats.iron, [0, -0.14, 0]);
    for (let i = 0; i < 5; i++) {
      tube(elbow, [
        [
          -0.067,
          -0.04 - i * 0.043,
          0.06
        ],
        [
          0,
          -0.06 - i * 0.043,
          0.09
        ],
        [
          0.067,
          -0.04 - i * 0.043,
          0.06
        ]
      ], mats.edge, 0.006);
    }
    sphere(hand, mats.iron, [0, -0.025, 0.02], [0.079, 0.085, 0.096]);
    for (let i = 0; i < 3; i++) {
      mesh(hand, new THREE.TorusGeometry(0.058, 0.009, 4, 8), mats.edge, [
        0,
        -0.01 - i * 0.023,
        0.04
      ]).rotation.x = Math.PI / 2;
    }
  }
  for (const [leg, knee] of [
      [
        rig.rLeg,
        rig.rKnee
      ],
      [
        rig.lLeg,
        rig.lKnee
      ]
    ]) {
    mesh(leg, new THREE.CylinderGeometry(0.105, 0.08, 0.32, 10), mats.chain, [0, -0.17, 0]);
    plate(leg, [[-0.11,-0.02], [0.11,-0.02], [0.085,-0.29], [0,-0.34], [-0.085,-0.29]], 0.07, mats.iron, [0, 0, 0.045]);
    sphere(knee, mats.iron, [0, 0, 0.035], [0.125, 0.11, 0.14]);
    plate(knee, [[-0.09,-0.02], [0.09,-0.02], [0.07,-0.28], [0,-0.34], [-0.07,-0.28]], 0.09, mats.iron, [0, -0.025, 0.03]);
    tube(knee, [[0,-0.025,0.14], [0,-0.29,0.135]], mats.edge, 0.009);
    mesh(knee, new THREE.BoxGeometry(0.18, 0.11, 0.32), mats.iron, [0, -0.35, 0.07]);
    sphere(knee, mats.iron, [0, -0.35, 0.22], [0.092, 0.065, 0.15]);
  }
  if (spec.family === 'balder') {
    rig.cape = new THREE.Group();
    rig.spine.add(rig.cape);
    rig.cape.position.set(0, 0.37, -0.2);
    plate(rig.cape, [
      [-0.27, 0],
      [0.27, 0],
      [0.33, -0.61],
      [0.38, -1.2],
      [0.26, -1.13],
      [0.18, -1.34],
      [0.07, -1.17],
      [-0.03, -1.31],
      [-0.12, -1.15],
      [-0.24, -1.28],
      [-0.35, -1.13],
      [-0.3, -0.61]
    ], 0.018, mats.cloth);
    for (const x of [-0.21, -0.09, 0.06, 0.2]) {
      tube(rig.cape, [
        [x, 0, -0.01],
        [
          x * 1.3,
          -0.55,
          -0.035
        ],
        [
          x * 1.5,
          -1.15,
          -0.01
        ]
      ], mats.dark, 0.008);
    }
    mesh(rig.spine, new THREE.TorusGeometry(0.2, 0.045, 6, 16), mats.cloth, [0, 0.46, 0], [1, 1, 0.8]).rotation.x = Math.PI / 2;
  }
}

function buildBalderHelm(r, m) {
  sphere(r.head, m.bone, [0, 0.055, 0.02], [0.12, 0.18, 0.12]);
  for (const s of [-1, 1]) {
    sphere(r.head, m.dark, [
      s * 0.052,
      0.075,
      0.125
    ], [0.035, 0.027, 0.014]);
  }
  plate(r.head, [[-0.02,0.05], [0.02,0.05], [0.015,-0.015], [-0.015,-0.015]], 0.012, m.dark, [0, 0, 0.132]);
  sphere(r.head, m.dark, [0, -0.07, 0.125], [0.066, 0.037, 0.02]);
  for (let i = 0; i < 6; i++) {
    mesh(r.head, new THREE.BoxGeometry(0.012, 0.023, 0.017), m.bone, [
      -0.042 + i * 0.017,
      -0.067,
      0.145
    ]);
  }
  const cap = mesh(r.head, new THREE.SphereGeometry(0.18, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.45), m.iron, [0, 0.11, -0.025], [0.91, 1.25, 1]);
  cap.rotation.x = -0.16;
  mesh(r.head, new THREE.SphereGeometry(0.18, 12, 8, Math.PI, Math.PI, Math.PI * 0.4, Math.PI * 0.48), m.iron, [0, 0.11, -0.025], [0.91, 1.25, 1]);
  for (const s of [-1, 1]) {
    plate(r.head, [[-0.045,0.14], [0.045,0.14], [0.037,-0.13], [0,-0.18], [-0.04,-0.1]], 0.065, m.iron, [
      s * 0.13,
      0.005,
      0
    ]);
  }
  tube(r.head, [[-0.145,0.16,0.12], [0,0.2,0.15], [0.145,0.16,0.12]], m.edge, 0.014);
  plate(r.head, [[-0.045,0.15], [0,0.31], [0.045,0.15]], 0.15, m.iron, [0, 0.1, -0.12]);
}

function buildHeavyHelm(r, m) {
  mesh(r.head, new THREE.LatheGeometry([
    new THREE.Vector2(0.14, -0.14),
    new THREE.Vector2(0.19, -0.04),
    new THREE.Vector2(0.19, 0.18),
    new THREE.Vector2(0.13, 0.29),
    new THREE.Vector2(0, 0.34)
  ], 12), m.iron, [0, 0.02, 0]);
  plate(r.head, [[-0.16,0.2], [0.16,0.2], [0.14,-0.08], [0,-0.18], [-0.14,-0.08]], 0.05, m.iron, [0, 0, 0.13]);
  plate(r.head, [[-0.145,0.11], [0.145,0.11], [0.13,0.073], [-0.13,0.073]], 0.01, m.dark, [0, 0, 0.191]);
  rod(r.head, [0, -0.13, 0.2], [0, 0.26, 0.17], 0.014, m.edge);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      sphere(r.head, m.dark, [
        s * (0.05 + i * 0.03),
        -0.02,
        0.193
      ], [0.008, 0.013, 0.005]);
    }
  }
}

function buildSilverHelm(r, m) {
  mesh(r.head, new THREE.LatheGeometry([
    new THREE.Vector2(0.085, -0.2),
    new THREE.Vector2(0.145, -0.1),
    new THREE.Vector2(0.16, 0.14),
    new THREE.Vector2(0.12, 0.29),
    new THREE.Vector2(0, 0.34)
  ], 14), m.iron, [0, 0.02, 0]);
  sphere(r.head, m.dark, [0, 0.065, 0.132], [0.108, 0.212, 0.035]);
  sphere(r.head, m.iron, [0, 0.065, 0.158], [0.084, 0.187, 0.023]);
  tube(r.head, [
    [0, -0.14, 0.15],
    [-0.106, -0.04, 0.15],
    [-0.105, 0.17, 0.15],
    [0, 0.29, 0.12],
    [0.105, 0.17, 0.15],
    [0.106, -0.04, 0.15],
    [0, -0.14, 0.15]
  ], m.edge, 0.009);
  for (const s of [-1, 1]) {
    horn(r.head, [
      [
        s * 0.12,
        0.22,
        -0.015
      ],
      [
        s * 0.22,
        0.42,
        0.015
      ],
      [
        s * 0.23,
        0.68,
        0.05
      ],
      [
        s * 0.18,
        0.85,
        0.09
      ]
    ], m.iron);
    tube(r.head, [
      [
        s * 0.11,
        -0.11,
        0.11
      ],
      [
        s * 0.15,
        -0.26,
        0.06
      ],
      [
        s * 0.09,
        -0.32,
        0.15
      ]
    ], m.edge, 0.012);
  }
}

export function buildKnightShield(r, m, family) {
  if (family === 'buckler') {
    const disk = mesh(r.shield, new THREE.CylinderGeometry(0.235, 0.235, 0.055, 24), m.iron);
    disk.rotation.x = Math.PI / 2;
    mesh(r.shield, new THREE.TorusGeometry(0.218, 0.018, 5, 24), m.edge, [0, 0, 0.04]);
    sphere(r.shield, m.edge, [0, 0, 0.065], [0.072, 0.072, 0.055]);
    return;
  }
  const heavy = family === 'heavy';
  const silver = family === 'silver';
  const outline = heavy ? [[-0.39,0.68], [0.39,0.68], [0.37,-0.65], [0.26,-0.78], [-0.26,-0.78], [-0.37,-0.65]] : silver ? [[-0.33,0.5], [0,0.58], [0.33,0.5], [0.29,-0.23], [0,-0.66], [-0.29,-0.23]] : [[-0.29,0.42], [0.29,0.42], [0.27,-0.3], [0,-0.61], [-0.27,-0.3]];
  plate(r.shield, outline, 0.06, m.edge);
  plate(r.shield, outline.map(([x, y]) => [
    x * 0.91,
    y * 0.93
  ]), 0.032, m.iron, [0, 0, 0.07]);
  tube(r.shield, [
    [
      0,
      heavy ? 0.62 : 0.47,
      0.12
    ],
    [0, 0, 0.17],
    [
      0,
      heavy ? -0.7 : -0.55,
      0.12
    ]
  ], m.edge, 0.014);
  for (const s of [-1, 1]) {
    tube(r.shield, [
      [0, -0.36, 0.135],
      [
        s * 0.2,
        -0.09,
        0.14
      ],
      [
        s * 0.23,
        0.3,
        0.13
      ],
      [
        s * 0.12,
        0.4,
        0.13
      ],
      [
        s * 0.08,
        0.2,
        0.14
      ],
      [
        s * 0.18,
        0.07,
        0.14
      ],
      [0, -0.08, 0.16]
    ], m.edge, 0.01);
    for (const y of [-0.25, 0, 0.28]) {
      sphere(r.shield, m.edge, [
        s * (heavy ? 0.32 : 0.25),
        y,
        0.115
      ], [0.014, 0.014, 0.011]);
    }
    if (heavy) {
      tube(r.shield, [
        [0, 0.3, 0.15],
        [
          s * 0.13,
          0.47,
          0.13
        ],
        [
          s * 0.31,
          0.49,
          0.12
        ],
        [
          s * 0.21,
          0.37,
          0.13
        ],
        [0, 0.23, 0.16]
      ], m.edge, 0.022);
    }
  }
}

export function buildKnightWeapon(parent, spec, type, m) {
  const heavy = spec.family === 'heavy';
  const spear = type === 'silverSpear';
  const rapier = type === 'balderRapier';
  if (type === 'heavyMace') {
    rod(parent, [0, 0, -0.12], [0, 0, 1.1], 0.037, m.wood);
    rod(parent, [0, 0, 0.12], [0, 0, 1.16], 0.045, m.iron);
    rod(parent, [0, 0, 0.81], [0, 0, 1.29], 0.06, m.iron);
    for (let i = 0; i < 6; i++) {
      const radial = new THREE.Group();
      parent.add(radial);
      radial.rotation.z = i * Math.PI / 3;
      const fin = plate(radial, [[0.03,0], [0.13,0.07], [0.2,0.18], [0.17,0.32], [0.08,0.43], [0.03,0.46]], 0.035, m.iron);
      fin.rotation.x = Math.PI / 2;
      fin.position.z = 0.81;
    }
    sphere(parent, m.edge, [0, 0, 1.26], [0.08, 0.08, 0.08]);
    return;
  }
  if (spear) {
    rod(parent, [0, 0, -0.6], [0, 0, 2.14], 0.025, m.dark);
    rod(parent, [0, 0, 1.9], [0, 0, 2.16], 0.04, m.edge);
    const tip = plate(parent, [[-0.06,0], [-0.11,0.18], [-0.045,0.37], [0,0.72], [0.045,0.37], [0.11,0.18], [0.06,0]], 0.024, m.blade);
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 2.05;
    for (const s of [-1, 1]) {
      tube(parent, [
        [0, 0, 2.12],
        [
          s * 0.2,
          0,
          2.2
        ],
        [
          s * 0.26,
          0,
          2.42
        ]
      ], m.edge, 0.02);
    }
    return;
  }
  const length = heavy ? 1.6 : rapier ? 1.18 : spec.family === 'silver' ? 1.28 : 1.2;
  const width = heavy ? 0.11 : rapier ? 0.021 : 0.048;
  rod(parent, [0, 0, -0.13], [0, 0, 0.2], 0.03, m.dark);
  const blade = plate(parent, [
    [-width, 0],
    [width, 0],
    [
      width * 0.8,
      length * 0.85
    ],
    [0, length],
    [
      -width * 0.8,
      length * 0.85
    ]
  ], rapier ? 0.014 : 0.026, m.blade, [0, 0, 0.23]);
  blade.rotation.x = Math.PI / 2;
  if (rapier) {
    const cup = mesh(parent, new THREE.SphereGeometry(0.11, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), m.edge, [0, 0, 0.17], [1, 0.5, 1]);
    cup.rotation.x = Math.PI / 2;
  }
  rod(parent, [
    -(heavy ? 0.23 : 0.16),
    0,
    0.2
  ], [
    heavy ? 0.23 : 0.16,
    0,
    0.2
  ], 0.022, m.edge);
  sphere(parent, m.edge, [0, 0, -0.16], [0.052, 0.052, 0.07]);
  tube(parent, [
    [0, -0.02, 0.29],
    [
      0,
      -0.02,
      0.23 + length * 0.85
    ]
  ], m.edge, 0.005);
}

export function buildRanged(r, m, great) {
  const g = r.knightRanged;
  if (!great) {
    mesh(g, new THREE.BoxGeometry(0.105, 0.1, 0.65), m.wood, [0, 0, 0.2]);
    rod(g, [-0.48, 0, 0.38], [0.48, 0, 0.38], 0.028, m.iron);
    tube(g, [[-0.48,0,0.38], [0,0,-0.07], [0.48,0,0.38]], m.dark, 0.008);
    r.crossbowBolt = rod(g, [0, 0.06, -0.04], [0, 0.06, 0.76], 0.011, m.blade);
    mesh(g, new THREE.BoxGeometry(0.04, 0.1, 0.09), m.iron, [0, -0.08, 0.07]);
    return;
  }
  for (const s of [-1, 1]) {
    tube(g, [
      [0, 0, 0.04],
      [
        s * 0.05,
        s * 0.46,
        0.13
      ],
      [
        s * 0.1,
        s * 0.95,
        0.18
      ],
      [
        s * 0.02,
        s * 1.35,
        0.06
      ]
    ], m.iron, 0.055);
    tube(g, [
      [0, 0, 0.09],
      [
        s * 0.15,
        s * 0.43,
        0.18
      ],
      [
        s * 0.26,
        s * 0.8,
        0.22
      ],
      [
        s * 0.1,
        s * 1.08,
        0.15
      ]
    ], m.edge, 0.025);
    const panel = plate(g, [[-0.08,0.26], [0.08,0.26], [0.2,0.9], [0.02,1.1], [-0.14,0.94]], 0.028, m.iron, [0, 0, 0.1]);
    panel.scale.y = s;
    for (let i = 0; i < 4; i++) {
      tube(g, [
        [
          -0.05,
          s * (0.36 + i * 0.12),
          0.145
        ],
        [
          0.06,
          s * (0.4 + i * 0.12),
          0.15
        ],
        [
          0.13,
          s * (0.52 + i * 0.12),
          0.145
        ]
      ], m.edge, 0.008);
    }
  }
  r.bowString = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 1.35, 0.06),
    new THREE.Vector3(0, 0, -0.02),
    new THREE.Vector3(0, -1.35, 0.06)
  ]), new THREE.LineBasicMaterial({ color: 12563872 }));
  g.add(r.bowString);
  r.bowArrow = new THREE.Group();
  g.add(r.bowArrow);
  rod(r.bowArrow, [0, 0, -0.35], [0, 0, 1.35], 0.016, m.wood);
  const arrowTip = mesh(r.bowArrow, new THREE.ConeGeometry(0.055, 0.23, 4), m.blade, [0, 0, 1.46]);
  arrowTip.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    mesh(r.bowArrow, new THREE.BoxGeometry(0.11, 0.012, 0.22), m.dark, [
      s * 0.035,
      0,
      -0.22
    ]);
  }
}
