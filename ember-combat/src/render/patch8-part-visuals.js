const TAU = Math.PI * 2;
const outline = (sides, phase = 0) => Array.from({ length: sides + 1 }, (_, i) => {
  const angle = phase + TAU * i / sides;
  return [Math.cos(angle), Math.sin(angle)];
});
const star = (points, inner) => [Array.from({ length: points * 2 + 1 }, (_, i) => {
  const angle = Math.PI / 2 + Math.PI * i / points;
  const radius = i % 2 ? inner : 1;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
})];
const draw = (duration, draw, anchor = 'target') => ({ duration, draw, anchor });
const self = (duration, draw) => ({ duration, draw, anchor: 'player' });
const field = (ambient, burst) => ({ ambient, pulse: draw(0.52, burst) });
const arc = (cue, color, options) => cue.ring(color, { tilt: 0, height: 1, arc: 2.4, width: 0.15, ...options });

const cross = [[[-0.3, 0.9], [0.3, 0.9], [0.3, 0.3], [0.9, 0.3], [0.9, -0.3], [0.3, -0.3], [0.3, -0.9],
  [-0.3, -0.9], [-0.3, -0.3], [-0.9, -0.3], [-0.9, 0.3], [-0.3, 0.3], [-0.3, 0.9]]];
const heart = [[[-0.96, 0.27], [-0.73, 0.78], [-0.27, 0.86], [0, 0.48], [0.27, 0.86], [0.73, 0.78],
  [0.96, 0.27], [0.62, -0.24], [0, -0.88], [-0.62, -0.24], [-0.96, 0.27]]];
const bolt = [[[-0.04, 1], [-0.58, 0.04], [-0.04, 0.09], [-0.29, -1], [0.63, 0.29], [0.05, 0.23], [0.37, 1], [-0.04, 1]]];
const heartbeat = [[[-1, 0], [-0.52, 0], [-0.29, 0.54], [0, -0.61], [0.31, 0.32], [0.52, 0], [1, 0]]];
const sword = [[[0, 1.35], [0.23, 0.82], [0.15, -0.34], [-0.15, -0.34], [-0.23, 0.82], [0, 1.35]],
  [[-0.51, -0.34], [0.51, -0.34]], [[0, -0.34], [0, -0.91]], [[-0.18, -0.91], [0.18, -0.91]]];
const dagger = [[[0, 1], [0.27, 0.37], [0.13, -0.19], [0.01, -0.94], [-0.12, -0.19], [-0.27, 0.37], [0, 1]],
  [[-0.52, -0.2], [0.51, -0.2]]];
const shield = [[[-0.83, 0.77], [0, 1], [0.83, 0.77], [0.68, -0.2], [0, -0.94], [-0.68, -0.2], [-0.83, 0.77]],
  [[-0.42, 0.52], [0, 0.18], [0.42, 0.52]]];
const armor = [[[-1, 0.43], [-0.54, 0.93], [-0.27, 0.73], [0.27, 0.73], [0.54, 0.93], [1, 0.43],
  [0.67, 0.04], [0.62, -0.91], [-0.62, -0.91], [-0.67, 0.04], [-1, 0.43]],
  [[-0.6, -0.13], [0, -0.41], [0.61, -0.13]]];
const hourglass = [[[-0.73, 0.86], [0.73, 0.86], [0.6, 0.44], [-0.58, -0.46], [-0.73, -0.86], [0.73, -0.86],
  [0.58, -0.46], [-0.6, 0.44], [-0.73, 0.86]]];
const flame = [[[-0.66, -0.32], [-0.74, 0.19], [-0.31, 0.76], [-0.28, 0.24], [0.12, 0.61],
  [0.23, 1.13], [0.68, 0.38], [0.79, -0.37], [0.31, -0.86], [-0.23, -0.86], [-0.66, -0.32]]];
const drop = [[[-0.65, -0.15], [-0.37, 0.43], [0, 1], [0.37, 0.43], [0.65, -0.15], [0.48, -0.67],
  [0, -0.88], [-0.48, -0.67], [-0.65, -0.15]]];
const wings = [[[-0.04, -0.49], [-0.41, 0.01], [-1.15, 0.75], [-1.1, 0.11], [-0.87, -0.34], [-0.38, -0.64]],
  [[0.04, -0.49], [0.41, 0.01], [1.15, 0.75], [1.1, 0.11], [0.87, -0.34], [0.38, -0.64]]];
const crack = [[[-0.73, 0.95], [-0.08, 0.3], [-0.3, -0.04], [0.39, -0.17], [0.69, -0.96]],
  [[-0.3, -0.04], [-0.77, -0.51]], [[0.39, -0.17], [0.86, 0.43]]];
const fang = [[[-0.57, 0.8], [0.51, 0.8], [0.38, 0.06], [0.02, -0.94], [-0.02, -0.17], [-0.57, 0.8]]];
const gate = [[[-0.81, -0.89], [-0.81, 0.33], [-0.48, 0.77], [0, 1], [0.48, 0.77], [0.81, 0.33], [0.81, -0.89]],
  [[-0.48, -0.89], [-0.48, 0.19], [0, 0.52], [0.48, 0.19], [0.48, -0.89]]];
const chevron = [[[-0.86, -0.44], [0, 0.25], [0.86, -0.44]], [[-0.86, 0.12], [0, 0.81], [0.86, 0.12]]];
const target = [outline(20), [[0, -0.76], [0, -0.32]], [[0, 0.32], [0, 0.76]],
  [[-0.76, 0], [-0.32, 0]], [[0.32, 0], [0.76, 0]]];
const scythe = [[[0.47, -1.12], [0.4, 0.57], [0.68, 0.91], [0.26, 0.93], [-0.32, 0.71], [-0.92, 0.03], [-0.16, 0.48], [0.4, 0.57]]];
const lance = [[[0, -1.25], [0, 0.64]], [[-0.27, 0.42], [0, 1.28], [0.27, 0.42], [0, 0.57], [-0.27, 0.42]]];
const hammer = [[[-0.78, 0.74], [0.78, 0.74], [0.78, 0.19], [-0.78, 0.19], [-0.78, 0.74]],
  [[-0.14, 0.19], [-0.14, -1.02], [0.14, -1.02], [0.14, 0.19]]];
const crescent = [[[0.46, 0.97], [-0.15, 0.95], [-0.66, 0.58], [-0.87, 0], [-0.66, -0.58], [-0.15, -0.95],
  [0.46, -0.97], [0.03, -0.61], [-0.23, 0], [0.03, 0.61], [0.46, 0.97]]];
const eye = [[[-1, 0], [-0.53, 0.46], [0, 0.61], [0.53, 0.46], [1, 0], [0.53, -0.46], [0, -0.61],
  [-0.53, -0.46], [-1, 0]], [[0, 0.47], [0.27, 0], [0, -0.47], [-0.27, 0], [0, 0.47]]];
const prism = [[[0, 1.14], [0.92, -0.71], [-0.92, -0.71], [0, 1.14]], [[0, 1.14], [0.18, -0.38], [0.92, -0.71]],
  [[0.18, -0.38], [-0.92, -0.71]]];
const sprout = [[[0, -0.87], [0, 0.25], [0.48, 0.63], [0.96, 0.76], [0.7, 0.24], [0, -0.1], [-0.62, 0.02],
  [-0.92, 0.55], [-0.43, 0.5], [0, 0.25]]];
const petal = [[[0, -0.89], [-0.52, -0.32], [-0.47, 0.38], [0, 0.99], [0.47, 0.38], [0.52, -0.32], [0, -0.89]]];
const spiral = [Array.from({ length: 25 }, (_, i) => {
  const r = 0.07 + 0.039 * i;
  return [r * Math.cos(i * 0.34), r * Math.sin(i * 0.34)];
})];
const infinity = [[[-1, 0], [-0.78, 0.4], [-0.42, 0.36], [0.42, -0.36], [0.78, -0.4], [1, 0], [0.78, 0.4],
  [0.42, 0.36], [-0.42, -0.36], [-0.78, -0.4], [-1, 0]]];
const anchor = [[[0, 0.8], [0, -0.92]], [[-0.48, 0.32], [0.48, 0.32]], [[-0.87, -0.2], [-0.64, -0.71],
  [0, -0.92], [0.64, -0.71], [0.87, -0.2]], [[-0.27, 0.8], [0, 1.07], [0.27, 0.8], [0, 0.57], [-0.27, 0.8]]];
const battlement = [[[-1, -0.81], [-1, 0.8], [-0.62, 0.8], [-0.62, 0.41], [-0.22, 0.41], [-0.22, 0.8], [0.22, 0.8],
  [0.22, 0.41], [0.62, 0.41], [0.62, 0.8], [1, 0.8], [1, -0.81], [-1, -0.81]]];
const lantern = [[[-0.31, 0.84], [0.31, 0.84], [0.31, 0.53], [0.58, 0.21], [0.43, -0.81],
  [-0.43, -0.81], [-0.58, 0.21], [-0.31, 0.53], [-0.31, 0.84]], [[0, 0.25], [0.2, -0.34], [-0.2, -0.34], [0, 0.25]]];
const banner = [[[-0.68, -1], [-0.68, 1], [0.87, 0.89], [0.59, 0.32], [0.85, -0.21], [-0.68, -0.33]]];
const bell = [[[-0.92, -0.43], [-0.63, -0.04], [-0.55, 0.5], [-0.2, 0.87], [0.2, 0.87], [0.55, 0.5],
  [0.63, -0.04], [0.92, -0.43], [-0.92, -0.43]], [[-0.21, -0.6], [0, -0.84], [0.21, -0.6]]];
const helmet = [[[-0.7, -0.8], [-0.85, 0.24], [-0.49, 0.78], [0, 0.97], [0.49, 0.78], [0.85, 0.24], [0.7, -0.8],
  [0.24, -0.92], [0.24, -0.05], [-0.24, -0.05], [-0.24, -0.92], [-0.7, -0.8]], [[-0.61, 0.25], [0.61, 0.25]]];
const waves = [[[-1, 0.45], [-0.47, 0.55], [0.08, 0.31], [0.74, 0.41], [1.08, 0.79]],
  [[-0.87, -0.17], [-0.36, -0.07], [0.27, -0.28], [0.84, -0.05]], [[-0.54, -0.68], [0.08, -0.57], [0.59, -0.74]]];
const equalizer = [[[-0.81, -0.4], [-0.81, 0.27]], [[-0.41, -0.67], [-0.41, 0.58]], [[0, -0.91], [0, 0.91]],
  [[0.41, -0.67], [0.41, 0.58]], [[0.81, -0.4], [0.81, 0.27]]];

const GOLD = 0xffd778;
const PALE = 0xfff3cb;
const FIRE = 0xff7137;
const RED = 0xff566a;
const GREEN = 0x95fb8c;
const VENOM = 0xc4ed54;
const TEAL = 0x69ffda;
const BLUE = 0x75cfff;
const ICE = 0xbdf6ff;
const VIOLET = 0xc49eff;
const MAGENTA = 0xff83dc;

const attackVisuals = {
  repeat_next: self(0.8, c => {
    c.mark(chevron, GOLD, { x: -0.27, rise: 0.57 });
    c.mark(chevron, PALE, { x: 0.31, height: 1.51, rise: 0.7, size: 0.38, delay: 0.22 });
  }),
  magic_a_twice: self(0.64, c => {
    for (const x of [-0.59, 0.59]) c.mark(lance, VENOM, { x, height: 1.12, size: 0.49, rise: 0.43, roll: -x * 0.8 });
    c.ring(0xb283ff, { segments: 8, from: 0.78, to: 1.2, height: 0.18, spin: -1.4 });
  }),
  poison_double: self(0.83, c => {
    c.mark(drop, GREEN, { height: 1.71, size: 0.39 });
    for (const x of [-0.49, 0.49]) c.mark(drop, VENOM, { x, height: 2.03, size: 0.33, delay: 0.24, roll: -x * 0.6 });
  }),
  poison_strike: draw(0.54, c => {
    c.mark(fang, VENOM, { height: 1.71, rise: -0.91, size: 0.61, roll: -0.48 });
    c.swarm('needle', GREEN, { pieces: 4, to: 0.65, height: 0.53, rise: -0.39, delay: 0.24 });
  }),
  followup: draw(0.39, c => {
    arc(c, PALE, { start: -0.66, spin: 1.13, from: 0.69, to: 1.37, arc: 2.66, width: 0.21 });
    c.swarm('spark', GOLD, { pieces: 5, rise: 0.25, size: 0.085 });
  }),
  shockwave: draw(0.53, c => {
    c.ring(PALE, { from: 0.45, to: 3, width: 0.11 });
    c.ring(VIOLET, { from: 0.33, to: 2.67, width: 0.27, height: 0.16, delay: 0.08 });
    c.swarm('shard', VIOLET, { pieces: 9, from: 0.44, to: 2.7, height: 0.11, rise: 0.05 });
  }),
  lifesteal: self(0.77, c => {
    c.trace(RED, { arch: 0.88, width: 0.065, shape: 'orb' });
    c.mark(heart, 0xffa0af, { delay: 0.28, rise: 0.67 });
  }),
  stamina_return: self(0.72, c => {
    c.mark(waves, TEAL, { height: 1.34, rise: 1.15, size: 0.62 });
    c.swarm('spark', ICE, { pieces: 9, from: 0.84, to: 0.64, height: 0.2, rise: 1.4, spin: 0.3 });
  }),
  guard_charge: self(0.72, c => {
    c.mark(shield, BLUE, { height: 1.11, size: 0.74, rise: 0.12 });
    c.swarm('tile', ICE, { pieces: 4, from: 1.25, to: 0.62, height: 0.75, rise: 0.13, size: 0.2 });
  }),
  poise_break: draw(0.59, c => {
    c.mark(crack, GOLD, { floor: true, height: 0.075, size: 1.48, rise: 0 });
    c.swarm('stone', 0xff9c5c, { pieces: 7, from: 0.02, to: 0.92, height: 0.11, rise: 0.08, lift: 0.73 });
  }),
  fire_execute: draw(0.63, c => {
    c.mark(sword, 0xffa64c, { height: 2.75, rise: -2.04, size: 0.76, roll: Math.PI * 0.85 });
    c.swarm('flame', FIRE, { pieces: 8, from: 0.19, to: 0.8, height: 0.13, rise: 1.3, stretch: 2.8, delay: 0.26 });
  }),
  fire_chain: draw(0.45, c => {
    c.mark(flame, GOLD, { height: 1.19, size: 0.4, rise: 0.52 });
    c.swarm('spark', FIRE, { pieces: 3, to: 0.6, rise: 0.29, spin: -1 });
  }),
  fire_charge: self(0.69, c => {
    arc(c, FIRE, { tilt: -0.76, height: 0.42, from: 0.58, to: 1.15, spin: -4.9, rise: 0.8, arc: 4.7 });
    c.swarm('flame', GOLD, { pieces: 7, from: 0.51, to: 0.73, height: 0.28, rise: 1.13, spin: 3.6 });
  }),
  critical_power: self(0.76, c => {
    c.mark(sword, PALE, { height: 1.77, rise: 0.75, size: 0.72 });
    c.ring(GOLD, { tilt: 0, segments: 4, from: 1.26, to: 0.72, height: 1.54, rise: 0.63 });
  }),
  critical_drain: self(0.82, c => {
    c.mark(heart, MAGENTA, { size: 0.63, height: 1.21, rise: 0.38 });
    c.mark(dagger, PALE, { size: 0.51, height: 1.61, roll: 2.6, delay: 0.2 });
    c.swarm('orb', RED, { pieces: 5, from: 0.91, to: 0.15, height: 0.8, rise: 0.65 });
  }),
  critical_stance: self(0.9, c => {
    c.mark(helmet, GOLD, { height: 1.6, size: 0.55, rise: 0.57 });
    c.ring(0xff9e5c, { from: 1.05, to: 0.66, segments: 6, height: 0.08, width: 0.22 });
    c.swarm('tile', GOLD, { pieces: 6, from: 1.37, to: 0.7, height: 0.32, rise: 0.38 });
  }),
  critical_momentum: self(0.83, c => {
    c.mark(heartbeat, TEAL, { size: 0.88, height: 1.81, rise: 0.27 });
    for (const delay of [0, 0.17, 0.34]) c.ring(BLUE, { from: 0.46, to: 1.32, height: 0.15, rise: 0.95, delay });
  }),
  cadence_switch: draw(0.47, c => {
    arc(c, BLUE, { from: 0.64, to: 1.13, start: 0.1, spin: -1.3 });
    arc(c, GOLD, { from: 0.62, to: 1.03, start: 3.25, spin: 1.36, delay: 0.12, yaw: 0.56 });
  }),
  cadence_same: draw(0.49, c => {
    for (const delay of [0, 0.2, 0.39]) arc(c, ICE, { from: 0.75, to: 1.15, start: 0.8, spin: 0.67, height: 0.86 + delay, delay });
  }),
  cadence_finish: draw(0.6, c => {
    arc(c, GOLD, { from: 0.37, to: 1.57, tilt: -0.62, start: 0.2, arc: 5.1, spin: 2.15 });
    c.mark(star(4, 0.27), PALE, { height: 1.42, size: 0.56, delay: 0.27 });
  }),
  echo_seed: draw(0.72, c => {
    c.mark(spiral, VIOLET, { floor: true, height: 0.09, rise: 0, size: 1.02, turn: -2.9 });
    c.swarm('shard', MAGENTA, { pieces: 3, from: 1.04, to: 0.07, height: 1.14, rise: -1, spin: -2.5 });
  }),
  echo_amplify: draw(0.81, c => {
    c.mark(equalizer, MAGENTA, { size: 0.72, height: 1.47, rise: 0.43 });
    for (const delay of [0, 0.24, 0.44]) c.ring(VIOLET, { tilt: 0, from: 0.25, to: 1.19, segments: 4, height: 0.92, delay });
  }),
  echo_release: draw(0.52, c => {
    c.mark([outline(4, Math.PI / 4), ...crack], MAGENTA, { height: 1.19, size: 0.79, turn: 0.25 });
    c.swarm('tile', VIOLET, { pieces: 10, to: 1.65, height: 0.86, rise: 0.32, spin: 0.8, size: 0.19, delay: 0.18 });
  }),
  formation_pierce: draw(0.49, c => {
    c.trace(ICE, { width: 0.09, arch: 0, shape: 'needle', stretch: 2.5 });
    c.mark(lance, BLUE, { height: 1.03, roll: Math.PI / 2, size: 0.68 });
  }),
  formation_flank: draw(0.57, c => {
    c.mark(wings, ICE, { height: 1.13, rise: 0.28, size: 0.95 });
    for (const yaw of [-0.87, 0.87]) arc(c, TEAL, { yaw, start: yaw < 0 ? 1.6 : -0.8, tilt: -0.35, to: 1.42 });
  }),
  formation_sweep: draw(0.66, c => {
    arc(c, GOLD, { tilt: -1.33, height: 0.86, from: 0.75, to: 2.08, width: 0.22, arc: 4.65, spin: 2.9 });
    c.swarm('needle', PALE, { pieces: 8, to: 1.48, height: 0.75, rise: 0.23, spin: 2.1, stretch: 1.5 });
  })
};

const markVisuals = {
  blaze_seed: draw(0.67, c => {
    for (const x of [-0.34, 0.34]) c.mark(flame, FIRE, { x, height: 0.98, size: 0.38, rise: 0.95, roll: x });
    c.swarm('spark', GOLD, { pieces: 4, from: 0.37, to: 0.52, height: 0.16, rise: 1.28 });
  }),
  blaze_brand: draw(0.68, c => {
    c.mark([outline(4), ...flame], GOLD, { height: 1.85, size: 0.59, rise: -0.64 });
    c.swarm('spark', FIRE, { pieces: 7, height: 0.75, to: 0.83, delay: 0.38 });
  }),
  blaze_spread: draw(0.63, c => {
    c.mark(wings, FIRE, { height: 1.36, size: 0.77, rise: 0.48 });
    c.swarm('flame', 0xffae60, { pieces: 5, from: 0.16, to: 1.12, rise: 0.76, spin: 0.9 });
  }),
  blaze_caustic: draw(0.61, c => {
    c.mark(flame, VENOM, { height: 1.08, size: 0.7, rise: 0.46, roll: -0.54 });
    c.swarm('flame', FIRE, { pieces: 10, from: 0.25, to: 0.68, height: 0.41, rise: 1.1, spin: -2.3 });
  }),
  blaze_release: draw(0.7, c => {
    c.ring(GOLD, { segments: 6, from: 1.08, to: 0.34, height: 0.12, spin: -1.65 });
    c.swarm('stone', FIRE, { pieces: 9, from: 0.1, to: 1.61, height: 0.28, rise: 0.95, lift: 0.55, delay: 0.23, size: 0.18 });
  }),
  venom_seed: draw(0.69, c => {
    c.mark(sprout, VENOM, { height: 0.96, size: 0.64, rise: 0.5 });
    c.swarm('orb', GREEN, { pieces: 2, from: 0.63, to: 0.29, height: 1.16, rise: -0.89, spin: 1.6, size: 0.18 });
  }),
  venom_loaded_fang: draw(0.72, c => {
    for (const x of [-0.57, 0.57]) c.mark(fang, GREEN, { x, height: 2.1, size: 0.67, rise: -1.36, roll: 0.57 * x });
    c.swarm('orb', VENOM, { pieces: 4, from: 0.06, to: 0.9, height: 0.63, rise: 0.32, delay: 0.34, size: 0.15 });
  }),
  venom_spread: draw(0.59, c => {
    c.mark([outline(3, Math.PI / 2), ...eye], VENOM, { size: 0.57, height: 1.49 });
    c.swarm('orb', 0x9ab643, { pieces: 7, from: 0.34, to: 1.39, height: 0.51, rise: 0.58, size: 0.19, opacity: 0.41 });
  }),
  venom_renewal: self(0.84, c => {
    c.trace(VENOM, { arch: -0.52, shape: 'orb', width: 0.06, side: 0.54 });
    c.mark(sprout, TEAL, { height: 1.12, size: 0.61, rise: 1.04, delay: 0.27 });
    c.mark(cross, GREEN, { x: 0.58, size: 0.28, delay: 0.37 });
  }),
  venom_corrosion: draw(0.69, c => {
    c.mark(crack, VENOM, { height: 1.47, size: 0.75, rise: -0.65, roll: -0.56 });
    c.swarm('shard', 0xf1ff9c, { pieces: 8, from: 0.45, to: 0.93, height: 1.48, rise: -1.31, spin: 0.92 });
  }),
  execution_seed: draw(0.64, c => {
    c.mark([outline(4), ...crack], RED, { height: 0.89, size: 0.59, rise: 0.44, roll: -0.48 });
    c.ring(0xffa388, { segments: 4, from: 0.33, to: 0.98, height: 0.1, spin: 0.73 });
  }),
  execution_pile: draw(0.66, c => {
    c.mark(lance, GOLD, { height: 2.47, rise: -1.79, size: 0.87, roll: Math.PI });
    c.swarm('tile', RED, { pieces: 5, to: 1.03, height: 0.04, rise: 0.12, lift: 0.55, delay: 0.24 });
  }),
  execution_sentence: draw(0.82, c => {
    c.mark(target, RED, { height: 1.25, size: 0.73, rise: 0.14 });
    c.mark(chevron, GOLD, { height: 2.23, size: 0.48, roll: Math.PI, rise: -0.32 });
  }),
  execution_harvest: draw(0.81, c => {
    c.trace(MAGENTA, { reverse: true, arch: 0.72, shape: 'petal', side: -0.6, width: 0.053 });
    c.mark([outline(6), ...heart], 0xffbcb4, { height: 1.55, size: 0.54, rise: 0.54 });
  }),
  execution_gate: self(0.93, c => {
    c.mark(gate, RED, { height: 1.34, size: 1.28, rise: 0.13 });
    c.mark(bolt, PALE, { height: 1.78, size: 0.36, delay: 0.22 });
    c.swarm('spark', GOLD, { pieces: 7, from: 0.19, to: 0.92, height: 0.08, rise: 1.55 });
  }),
  rhythm_seed: draw(0.65, c => {
    c.mark(star(4, 0.36), BLUE, { x: -0.44, size: 0.35, height: 1.28 });
    c.mark(star(4, 0.36), ICE, { x: 0.43, size: 0.38, height: 1.62, delay: 0.22 });
    c.ring(TEAL, { from: 0.45, to: 0.96, rise: 0.4, width: 0.12 });
  }),
  rhythm_return: self(0.74, c => {
    c.trace(TEAL, { arch: 0.41, jagged: 0.16, side: -0.33, shape: 'spark' });
    c.ring(ICE, { segments: 5, height: 0.36, from: 1.38, to: 0.3, spin: 1.45, delay: 0.3 });
    c.mark(bolt, TEAL, { height: 1.41, size: 0.41, delay: 0.28 });
  }),
  rhythm_layers: draw(0.67, c => {
    [FIRE, GREEN, RED, BLUE].forEach((color, i) => c.ring(color, {
      from: 0.39, to: 0.94 + i * 0.12, height: 0.2 + i * 0.25, segments: 4, spin: i % 2 ? 1.7 : -1.7, delay: 0.1 * i
    }));
  }),
  rhythm_guard: self(0.79, c => {
    for (const yaw of [-0.53, 0.53]) arc(c, TEAL, { yaw, start: 0.25, tilt: -0.71, arc: 4.7, from: 0.84, to: 1.16, spin: yaw * 2 });
    c.mark([outline(4), ...heartbeat], ICE, { height: 1.6, size: 0.58, rise: 0.31 });
  }),
  rhythm_spread: draw(0.78, c => {
    for (let i = 0; i < 3; i++) c.ring(i % 2 ? BLUE : ICE, { from: 0.24, to: 1.15 + 0.46 * i, height: 0.11 + 0.08 * i, delay: 0.16 * i, segments: 8 });
    c.mark(equalizer, TEAL, { size: 0.52, height: 1.35, rise: 0.71 });
  })
};

const magicVisuals = {
  witch_astral_mark: draw(0.65, c => {
    c.mark(star(5, 0.42), GOLD, { height: 2.13, rise: -0.86, size: 0.62, turn: 0.85 });
    c.swarm('spark', PALE, { pieces: 5, from: 0.04, to: 0.94, height: 1.08, rise: 0.35, delay: 0.24 });
  }),
  witch_astral_seekers: draw(0.63, c => {
    c.trace(GOLD, { side: -0.49, arch: 0.31, delay: 0.03 });
    c.trace(PALE, { side: 0.52, arch: 0.58, delay: 0.15 });
    c.trace(VIOLET, { side: 0.1, arch: 1.03, delay: 0.27 });
  }),
  witch_lotus_petals: draw(0.72, c => {
    c.mark(petal, PALE, { height: 1.28, size: 0.53, rise: 0.57, roll: 0.2 });
    c.swarm('petal', MAGENTA, { pieces: 11, from: 0.14, to: 1.43, height: 1.11, rise: -0.77, spin: -2.6, size: 0.23 });
  }),
  witch_frost_needles: draw(0.56, c => {
    for (const [side, delay] of [[-0.37, 0], [0.39, 0.19]]) {
      c.trace(ICE, { side, arch: 0.18, width: 0.054, shape: 'needle', stretch: 2.7, delay });
    }
    c.ring(BLUE, { tilt: 0, height: 1.1, segments: 6, from: 0.24, to: 0.76, delay: 0.27 });
  }),
  witch_frost_shatter: draw(0.61, c => {
    c.mark([outline(6), ...crack], ICE, { height: 1.14, size: 0.82, rise: -0.12, turn: 0.49 });
    c.swarm('shard', BLUE, { pieces: 12, from: 0.36, to: 1.29, height: 0.93, rise: 0.6, stretch: 2.65, delay: 0.22 });
  }),
  witch_thunder_bridge: draw(0.62, c => {
    c.mark(gate, BLUE, { height: 1.14, size: 0.87, rise: 0.21 });
    c.trace(PALE, { jagged: 0.35, arch: 0.77, width: 0.062 });
    c.trace(VIOLET, { jagged: 0.23, arch: 0.41, side: 0.82, delay: 0.14 });
  }),
  witch_eclipse_mark: draw(0.71, c => {
    c.mark(crescent, VIOLET, { height: 1.47, size: 0.87, rise: 0.42, turn: 0.57 });
    c.swarm('orb', VENOM, { pieces: 2, from: 1.17, to: 0.75, height: 1.46, rise: -0.69, spin: 1.22, opacity: 0.64 });
  }),
  witch_eclipse_veil: draw(0.74, c => {
    arc(c, 0x9a79e9, { from: 1.78, to: 0.86, height: 1.17, arc: 4.95, width: 0.29, spin: -0.9, opacity: 0.62 });
    c.swarm('orb', 0x8c60dc, { pieces: 8, from: 0.34, to: 1.52, height: 1.24, rise: -0.93, spin: 2.45, size: 0.24, opacity: 0.41 });
  }),
  witch_spiral_return: draw(0.7, c => {
    c.mark(spiral, TEAL, { height: 1.21, size: 0.95, turn: 2.9, rise: 0.47 });
    c.swarm('spark', GREEN, { pieces: 3, from: 0.29, to: 1.03, height: 0.42, rise: 1.31, spin: 5.6, stretch: 1.7 });
  }),
  witch_spiral_gust: draw(0.67, c => {
    for (let i = 0; i < 3; i++) arc(c, i % 2 ? ICE : TEAL, {
      tilt: -1.32, from: 0.42, to: 1.64 - i * 0.14, height: 0.37 + i * 0.34, start: i * 0.58, arc: 3.3, spin: 2.4, delay: i * 0.12
    });
    c.swarm('shard', GREEN, { pieces: 7, from: 0.37, to: 1.63, height: 0.58, rise: 0.3, spin: 1.5 });
  }),
  witch_prism_cross: draw(0.61, c => {
    c.trace(ICE, { side: 0.8, arch: -0.37, width: 0.078 });
    c.trace(MAGENTA, { side: -0.8, arch: 0.93, width: 0.07, delay: 0.14 });
    c.mark([outline(4), ...star(4, 0.24)], GOLD, { height: 1.36, size: 0.54, delay: 0.2 });
  }),
  witch_prism_focus: draw(0.71, c => {
    const colors = [RED, FIRE, GOLD, GREEN, TEAL, BLUE, VIOLET];
    colors.forEach((color, i) => c.ring(color, { segments: 3, from: 1.21 - i * 0.05, to: 0.23,
      tilt: 0, yaw: i * 0.45, height: 1.15, rise: 0.43, delay: i * 0.068 }));
    c.mark(prism, PALE, { height: 1.52, size: 0.62, delay: 0.31 });
  }),
  witch_scythe_arc: draw(0.59, c => {
    arc(c, 0xd987ff, { height: 0.95, tilt: -0.83, from: 0.86, to: 1.66, arc: 4.3, width: 0.23, spin: -2.56 });
    c.mark(crescent, PALE, { height: 1.47, size: 0.52, roll: 0.99, rise: -0.41, delay: 0.14 });
  }),
  witch_scythe_drain: self(0.77, c => {
    c.trace(0xdb86ff, { arch: 0.54, side: 0.77, width: 0.06, shape: 'petal' });
    c.mark(scythe, MAGENTA, { height: 1.79, size: 0.63, roll: 0.78, rise: 0.61 });
    c.mark(cross, PALE, { x: -0.56, height: 1.2, size: 0.28, delay: 0.25 });
  }),
  witch_lance_pair: draw(0.65, c => {
    for (const lateral of [-0.64, 0.64]) c.trace(GOLD, { side: lateral, shape: 'needle',
      stretch: 4.1, arch: 0.47, width: 0.066, delay: lateral > 0 ? 0.17 : 0 });
    c.ring(PALE, { segments: 12, tilt: 0, from: 0.32, to: 0.81, height: 1.11, delay: 0.3 });
  }),
  witch_lance_pierce: draw(0.57, c => {
    c.trace(GOLD, { arch: 0, shape: 'needle', stretch: 5.6, width: 0.098 });
    for (const delay of [0, 0.17, 0.33]) c.ring(PALE, { tilt: 0, height: 1.12, from: 0.35, to: 0.88, segments: 10, delay });
  }),
  witch_hammer_crush: draw(0.68, c => {
    c.mark(hammer, VIOLET, { height: 2.61, size: 0.8, rise: -1.77, roll: -0.66 });
    c.mark(star(6, 0.38), GOLD, { height: 0.09, size: 1.16, floor: true, rise: 0, delay: 0.26 });
    c.swarm('stone', MAGENTA, { pieces: 8, height: 0.1, rise: 0.2, lift: 0.82, delay: 0.28 });
  }),
  witch_astral_transmute: draw(0.73, c => {
    c.mark(star(4, 0.34), BLUE, { height: 2.06, rise: -0.69, size: 0.63, turn: -2.4 });
    c.mark([outline(4), ...crack], RED, { height: 1.2, size: 0.65, delay: 0.34, rise: 0.1 });
  }),
  witch_lotus_venom: draw(0.69, c => {
    c.mark([outline(5), ...drop], VENOM, { height: 1.26, size: 0.62, turn: 0.83 });
    c.swarm('petal', FIRE, { pieces: 8, from: 0.88, to: 0.21, height: 0.74, rise: 0.97, spin: -3.7, size: 0.21 });
    c.swarm('orb', GREEN, { pieces: 4, from: 0.02, to: 0.89, height: 1.56, rise: -0.93, delay: 0.28 });
  }),
  witch_frost_echo: draw(0.69, c => {
    for (let i = 0; i < 3; i++) c.ring(i % 2 ? VIOLET : ICE, { tilt: -0.63, from: 0.34, to: 1.13,
      height: 0.42 + i * 0.48, segments: 3, spin: 1.7, delay: i * 0.16 });
    c.swarm('needle', ICE, { pieces: 5, from: 0.18, to: 0.88, height: 1.12, rise: 0.74, stretch: 2.8 });
  }),
  witch_eclipse_contagion: draw(0.72, c => {
    c.mark([outline(6), ...crescent], VENOM, { height: 1.32, size: 0.78, rise: 0.41, turn: -0.4 });
    c.swarm('orb', 0xb584e5, { pieces: 7, from: 0.12, to: 1.32, height: 0.42, rise: 1.12, spin: -2.8, size: 0.18, opacity: 0.5 });
  }),
  witch_spiral_offbeat: self(0.69, c => {
    c.trace(TEAL, { jagged: 0.43, side: 0.22, arch: 0.55, width: 0.05 });
    c.mark(spiral, BLUE, { x: -0.47, size: 0.53, height: 1.51, turn: -2.6 });
    c.mark(chevron, GREEN, { x: 0.47, size: 0.45, height: 1.8, roll: -0.86, delay: 0.23 });
  }),
  witch_prism_imprint: draw(0.71, c => {
    [FIRE, VENOM, MAGENTA, BLUE].forEach((color, i) => c.mark(prism, color, {
      x: (i - 1.5) * 0.36, height: 1.22 + i % 2 * 0.27, size: 0.37, rise: 0.75, delay: i * 0.12
    }));
  }),
  witch_scythe_reaping: draw(0.72, c => {
    c.mark(scythe, GREEN, { height: 2.02, size: 0.73, roll: -1.6, rise: -0.74 });
    c.mark([outline(4), ...heart], MAGENTA, { height: 1.07, size: 0.48, rise: 0.86, delay: 0.25 });
    c.ring(VIOLET, { from: 0.94, to: 0.32, segments: 3, spin: -0.97 });
  }),
  witch_lance_pin: draw(0.58, c => {
    c.mark([outline(4), ...lance], GOLD, { height: 2.57, size: 0.68, roll: Math.PI, rise: -1.76 });
    c.mark(target, PALE, { floor: true, height: 0.075, size: 1.11, rise: 0, delay: 0.25 });
    c.swarm('needle', GOLD, { pieces: 4, from: 0.77, to: 0.69, height: 1.16, rise: -0.96, stretch: 2.4, delay: 0.12 });
  }),
  witch_hammer_pressure: draw(0.68, c => {
    c.mark(hammer, GOLD, { height: 2.36, size: 0.77, roll: 0.22, rise: -1.29 });
    for (const delay of [0.13, 0.28, 0.41]) c.ring(RED, { from: 1.16, to: 0.56, height: 0.58 + delay * 2, rise: -0.42, segments: 6, delay });
  })
};

const summonVisuals = {
  summon_twin_gate: draw(1.01, c => {
    for (const x of [-0.69, 0.69]) c.mark(gate, TEAL, { x, height: 0.97, size: 0.71, rise: 0.3, delay: x > 0 ? 0.14 : 0 });
    c.ring(GREEN, { segments: 8, from: 0.38, to: 1.52 });
  }),
  summon_threefold_gate: draw(1.08, c => {
    for (let i = 0; i < 3; i++) c.mark(gate, [BLUE, PALE, VIOLET][i], {
      x: (i - 1) * 0.8, height: i === 1 ? 1.62 : 0.76, size: 0.59, rise: 0.51, delay: i * 0.12
    });
    c.ring(VIOLET, { segments: 3, from: 0.54, to: 1.63, spin: 1.78 });
  }),
  summon_oath_host: draw(1.12, c => {
    c.mark(banner, GOLD, { height: 2.35, size: 0.83, rise: 0.46 });
    for (let i = 0; i < 4; i++) c.mark(helmet, PALE, { x: (i - 1.5) * 0.49, height: 1.15, size: 0.34, delay: i * 0.12 });
    c.ring(FIRE, { segments: 4, from: 0.75, to: 1.8, width: 0.24 });
  }),
  summon_guardian: draw(0.89, c => {
    c.mark([outline(6), ...cross], GREEN, { height: 1.75, size: 0.66, rise: 0.65 });
    c.swarm('spark', TEAL, { pieces: 5, from: 0.78, to: 0.49, height: 0.09, rise: 1.55, spin: 0.73 });
  }),
  summon_giant: draw(1.04, c => {
    c.mark(heart, RED, { height: 1.43, size: 1.0, rise: 0.95 });
    c.mark(heartbeat, GOLD, { height: 1.51, size: 0.66, rise: 0.95, delay: 0.21 });
    c.swarm('stone', FIRE, { pieces: 6, from: 0.25, to: 1.17, height: 0.1, rise: 0.4, lift: 0.63, size: 0.2 });
  }),
  summon_honed_blade: draw(0.8, c => {
    c.mark(sword, ICE, { height: 1.44, size: 0.61, roll: -0.73, rise: 0.76 });
    arc(c, BLUE, { height: 1.33, from: 0.91, to: 1.15, start: -0.56, spin: 2.23, width: 0.11 });
  }),
  summon_executioner: draw(0.93, c => {
    c.mark(scythe, RED, { height: 2.35, size: 0.85, roll: 1.34, rise: -0.44 });
    arc(c, FIRE, { from: 0.83, to: 1.68, start: -1.03, spin: 1.61, width: 0.26, tilt: -0.38, delay: 0.18 });
  }),
  summon_ember: draw(0.89, c => {
    c.mark(lantern, FIRE, { height: 1.25, size: 0.66, rise: 1.32, turn: 0.15 });
    c.swarm('flame', GOLD, { pieces: 5, from: 0.22, to: 0.58, height: 0.66, rise: 1.49, spin: 2.2 });
  }),
  summon_vigil: draw(1.1, c => {
    c.mark(crescent, BLUE, { height: 1.91, size: 0.75, rise: 0.58 });
    c.mark(lantern, PALE, { x: 0.33, height: 1.41, size: 0.53, rise: 0.72, delay: 0.18 });
    c.ring(VIOLET, { from: 0.52, to: 1.14, height: 0.31, rise: 1.37, width: 0.13, spin: -2.04, segments: 6 });
  }),
  summon_anchor: draw(0.82, c => {
    c.mark(anchor, BLUE, { height: 2.14, size: 0.78, rise: -1.16 });
    c.ring(ICE, { segments: 4, from: 0.57, to: 1.17, height: 0.085, width: 0.21, delay: 0.25 });
  }),
  summon_bastion: draw(0.94, c => {
    c.mark(battlement, GOLD, { height: 1.22, size: 0.91, rise: 0.49 });
    c.swarm('tile', 0xefaa68, { pieces: 8, from: 0.96, to: 0.98, height: 0.12, rise: 0.82, spin: 0.24, stretch: 2.1, size: 0.2 });
  }),
  summon_windfoot: draw(0.71, c => {
    c.mark(wings, TEAL, { height: 0.71, size: 0.72, rise: 0.35, roll: -0.18 });
    arc(c, GREEN, { tilt: -1.41, height: 0.19, from: 0.49, to: 1.4, arc: 4.8, spin: -1.92 });
  }),
  summon_crosswind: draw(0.82, c => {
    for (const [yaw, height, spin] of [[0.38, 0.63, 4.9], [-0.58, 1.12, -5.1]]) {
      arc(c, ICE, { tilt: -1.1, yaw, height, spin, arc: 3.35, from: 0.48, to: 1.49, width: 0.11 });
    }
    c.mark(chevron, BLUE, { height: 1.82, rise: 0.68, size: 0.55, roll: -0.7 });
  }),
  summon_stone_guard: draw(0.94, c => {
    c.mark(armor, 0xf2bc82, { height: 1.27, size: 0.83, rise: 0.51 });
    c.swarm('stone', GOLD, { pieces: 7, from: 1.08, to: 0.53, height: 0.13, rise: 1.08, spin: -0.9, size: 0.24 });
  }),
  summon_vital_seal: draw(1.02, c => {
    c.mark([outline(5, Math.PI / 2), ...hourglass], GREEN, { height: 1.58, size: 0.71, rise: 0.68 });
    c.mark(cross, PALE, { x: 0.55, size: 0.33, height: 1.28, rise: 0.65, delay: 0.19 });
    c.swarm('orb', TEAL, { pieces: 4, from: 0.43, to: 0.59, height: 1.63, rise: -1.35, spin: 0.58, size: 0.09 });
  }),
  summon_raider: draw(0.76, c => {
    c.mark([outline(3, Math.PI / 2), ...dagger], FIRE, { height: 1.36, size: 0.77, rise: 0.53, roll: -0.77 });
    c.swarm('needle', TEAL, { pieces: 6, from: 0.31, to: 1.43, height: 0.24, rise: 0.78, spin: 1.32, stretch: 2.5 });
  }),
  summon_iron_oath: draw(0.91, c => {
    c.mark(armor, ICE, { height: 1.36, size: 0.79, rise: 0.69 });
    c.mark(hammer, GOLD, { x: -0.57, height: 1.21, size: 0.62, rise: 0.68, roll: -0.92, delay: 0.15 });
    c.ring(PALE, { segments: 6, from: 1.48, to: 0.73, width: 0.2, spin: -1.02 });
  }),
  summon_long_hunt: draw(0.99, c => {
    c.mark(infinity, GREEN, { height: 1.59, size: 0.86, rise: 0.55, roll: 0.35 });
    c.mark(wings, BLUE, { height: 0.98, size: 0.72, rise: 0.55, delay: 0.19 });
    arc(c, TEAL, { tilt: -1.41, height: 0.55, from: 1.24, to: 1.42, arc: 5.2, spin: 4.13 });
  }),
  summon_twin_shields: draw(0.91, c => {
    for (const x of [-0.63, 0.63]) c.mark(shield, GREEN, { x, height: 1.17, size: 0.54, roll: x * 0.41, rise: 0.62 });
    c.mark(heart, PALE, { height: 2.14, size: 0.36, delay: 0.25 });
  }),
  summon_twin_blades: draw(0.88, c => {
    for (const roll of [-0.85, 0.85]) c.mark(sword, roll < 0 ? GOLD : FIRE, { height: 1.52, size: 0.69, roll, rise: 0.55 });
    c.ring(RED, { segments: 4, from: 0.41, to: 1.47, spin: -1.53 });
  }),
  summon_twin_lanterns: draw(1.03, c => {
    c.mark(lantern, GOLD, { x: -0.61, height: 0.97, size: 0.58, rise: 1.22, turn: 0.21 });
    c.mark(lantern, VIOLET, { x: 0.61, height: 1.46, size: 0.48, rise: 1.08, turn: -0.21, delay: 0.13 });
    c.mark(hourglass, PALE, { height: 1.73, size: 0.27, delay: 0.28 });
  }),
  summon_twin_bulwarks: draw(0.98, c => {
    c.mark(battlement, BLUE, { x: -0.73, height: 0.89, size: 0.58, rise: 0.41 });
    c.mark(battlement, ICE, { x: 0.73, height: 0.89, size: 0.58, rise: 0.41, delay: 0.17 });
    c.mark(anchor, PALE, { height: 1.7, size: 0.41, rise: -0.24, delay: 0.26 });
  }),
  summon_twin_winds: draw(0.86, c => {
    for (const x of [-0.61, 0.61]) c.mark(spiral, x < 0 ? BLUE : TEAL, { x, height: 1.46, size: 0.61, turn: x * 5, rise: 0.63 });
    c.swarm('spark', ICE, { pieces: 11, from: 0.32, to: 1.38, height: 0.18, rise: 1.24, spin: 3.45 });
  }),
  summon_spearmen: draw(0.94, c => {
    for (const x of [-0.56, 0, 0.56]) c.mark(lance, GOLD, { x, height: 1.19, size: 0.57, roll: x * 0.58, rise: 1.01, delay: Math.abs(x) * 0.28 });
    c.ring(0xf39c69, { from: 0.82, to: 1.34, segments: 3, width: 0.18 });
  }),
  summon_gatewatch: draw(0.99, c => {
    c.mark([outline(4, Math.PI / 4), ...gate], GOLD, { height: 1.27, size: 1.1, rise: 0.14 });
    c.mark(shield, TEAL, { height: 1.45, size: 0.46, rise: 0.29, delay: 0.27 });
  }),
  summon_spellcasters: draw(1.02, c => {
    c.mark(prism, VIOLET, { height: 1.41, size: 0.74, turn: 1.09, rise: 0.58 });
    c.mark(star(8, 0.36), ICE, { height: 1.37, size: 1.06, turn: -1.81, rise: 0.62, delay: 0.16 });
    c.swarm('spark', MAGENTA, { pieces: 6, from: 0.55, to: 0.87, height: 0.15, rise: 1.68, spin: 2.8 });
  }),
  summon_scouts: draw(0.89, c => {
    c.mark([outline(4), ...eye], VIOLET, { height: 1.56, size: 0.68, rise: 0.42 });
    c.mark(crescent, TEAL, { x: 0.77, height: 1.75, size: 0.36, rise: 0.56, delay: 0.15 });
    c.swarm('petal', BLUE, { pieces: 5, from: 0.62, to: 1.22, height: 0.35, rise: 0.19, spin: 1.62 });
  }),
  summon_hammers: draw(0.94, c => {
    for (const x of [-0.57, 0.57]) c.mark(hammer, FIRE, { x, height: 1.83, size: 0.66, roll: x * 0.88, rise: -0.51, delay: x > 0 ? 0.16 : 0 });
    c.swarm('spark', GOLD, { pieces: 13, from: 0.11, to: 1.3, height: 0.38, rise: 0.49, lift: 0.68, delay: 0.25 });
  }),
  summon_knights: draw(1.04, c => {
    c.mark([outline(5, Math.PI / 2), ...banner], RED, { height: 2.0, size: 0.78, rise: 0.61 });
    c.mark(helmet, GOLD, { height: 1.1, size: 0.44, rise: 0.29, delay: 0.21 });
    c.ring(FIRE, { segments: 5, from: 1.14, to: 1.61, width: 0.15, spin: 1.02 });
  }),
  summon_sanctuary: draw(1.12, c => {
    c.mark(bell, GOLD, { height: 1.63, size: 0.72, roll: -0.27, turn: 0.51, rise: 0.67 });
    for (const delay of [0, 0.22, 0.43]) c.ring(PALE, { from: 0.65, to: 1.6, height: 0.68, rise: 0.45, width: 0.08, delay });
  })
};

export const activationVisuals = Object.freeze({ ...attackVisuals, ...markVisuals, ...magicVisuals, ...summonVisuals });

export const contactVisuals = {
  jump: {
    fire_chain: draw(0.49, c => {
      c.trace(FIRE, { arch: 0.69, width: 0.1, shape: 'flame', stretch: 1.5 });
      c.swarm('spark', GOLD, { pieces: 6, to: 0.62, height: 0.79, rise: 0.87, delay: 0.24 });
    })
  },
  impact: {
    magic_a_twice: draw(0.36, c => c.mark(fang, VIOLET, { height: 1.06, size: 0.43, roll: 1.48, rise: -0.35 })),
    fire_charge: draw(0.48, c => c.swarm('flame', GOLD, { pieces: 9, from: 0.21, to: 0.9, height: 0.81, rise: 0.92, spin: 2.3 })),
    echo_seed: draw(0.43, c => arc(c, VIOLET, { from: 0.32, to: 1.05, start: 0.52, arc: 5.6, spin: -2.61 })),
    echo_amplify: draw(0.44, c => {
      for (const delay of [0, 0.19, 0.39]) c.ring(MAGENTA, { tilt: 0, segments: 4, from: 0.4, to: 1.29, height: 0.9, delay });
    }),
    blaze_spread: draw(0.44, c => c.trace(FIRE, { arch: 0.25, side: 0.45, width: 0.053, shape: 'flame' })),
    formation_pierce: draw(0.39, c => c.trace(ICE, { arch: 0, width: 0.065, shape: 'needle', stretch: 3.1 })),
    formation_flank: draw(0.41, c => c.trace(TEAL, { arch: 0.08, side: 0.73, width: 0.064 })),
    formation_sweep: draw(0.41, c => arc(c, GOLD, { tilt: -1.12, height: 0.83, from: 0.57, to: 1.2, arc: 4.6, spin: -2.7 })),
    witch_thunder_bridge: draw(0.42, c => c.trace(BLUE, { arch: 0.91, jagged: 0.49, width: 0.07 })),
    witch_eclipse_contagion: draw(0.57, c => c.trace(VENOM, { arch: 0.19, side: -0.65, width: 0.059, shape: 'orb' })),
    witch_prism_imprint: draw(0.54, c => {
      c.trace(MAGENTA, { arch: 0.39, side: 0.61, width: 0.06 });
      c.mark(prism, ICE, { height: 1.11, size: 0.46, delay: 0.23 });
    })
  },
  guard: {
    guard_charge: draw(0.48, c => {
      c.mark(shield, ICE, { height: 1.09, size: 0.83, rise: 0.12 });
      c.swarm('tile', BLUE, { pieces: 5, from: 0.39, to: 1.14, height: 0.73, rise: 0.25 });
    }),
    rhythm_guard: draw(0.48, c => c.mark(heartbeat, TEAL, { height: 1.19, size: 0.77, rise: 0.71 })),
    venom_shell: draw(0.51, c => c.swarm('tile', VENOM, { pieces: 8, from: 0.51, to: 1.25, height: 0.69, rise: -0.33, size: 0.17 }))
  },
  critical: {
    critical_power: draw(0.53, c => c.mark(sword, GOLD, { height: 2.29, size: 0.82, roll: Math.PI, rise: -1.5 })),
    critical_drain: self(0.61, c => c.trace(MAGENTA, { arch: 0.78, width: 0.076, shape: 'orb' })),
    critical_stance: draw(0.48, c => c.swarm('tile', GOLD, { pieces: 6, from: 1.03, to: 0.17, height: 0.66, rise: 0.32 })),
    critical_momentum: self(0.58, c => c.mark(heartbeat, TEAL, { height: 1.62, size: 0.8, rise: 0.7 })),
    execution_sentence: draw(0.5, c => c.mark(chevron, RED, { height: 2.19, size: 0.67, roll: Math.PI, rise: -1.15 })),
    execution_harvest: self(0.62, c => c.trace(RED, { arch: 0.3, width: 0.059, side: 0.69, shape: 'petal' })),
    execution_gate: self(0.62, c => c.mark([outline(4), ...bolt], GOLD, { height: 1.76, size: 0.58, rise: 0.54 })),
    ground_hunt: draw(0.62, c => c.mark([outline(4), ...eye], MAGENTA, { height: 1.34, size: 0.62, rise: 0.37 })),
    witch_scythe_reaping: self(0.61, c => c.mark([outline(4), ...heart], GREEN, { height: 1.45, size: 0.57, rise: 0.8 }))
  }
};

const floor = (c, glyph, color, size, options) => c.mark(glyph, color, { floor: true, height: 0.035, rise: 0, size, ...options });
const sweep = (c, color, options) => c.ring(color, { from: c.radius * 0.18, to: c.radius, width: 0.12, ...options });

export const fieldVisuals = {
  ground_resonance: field(c => {
    const inks = [FIRE, VENOM, RED, BLUE];
    inks.forEach((color, i) => floor(c, [outline(4)], color, c.radius * (0.32 + i * 0.17), { roll: i * 0.44, turn: 0.52 }));
  }, c => {
    sweep(c, VIOLET, { segments: 8, height: 0.16, rise: 0.26 });
    [FIRE, VENOM, RED, BLUE].forEach((color, i) => c.swarm('spark', color, { pieces: 3, from: 0.14,
      to: c.radius * 0.91, height: 0.25, rise: 0.33, size: 0.12, spin: i * 0.63, delay: i * 0.09 }));
  }),
  ground_flame_fan: field(c => {
    floor(c, [outline(3, Math.PI / 2), ...flame], FIRE, c.radius * 0.68, { turn: 0.48 });
    c.swarm('flame', GOLD, { pieces: 3, from: c.radius * 0.72, to: c.radius * 0.72, height: 0.09, rise: 0.2, size: 0.11 });
  }, c => {
    c.swarm('flame', FIRE, { pieces: 9, from: c.radius * 0.88, to: c.radius * 0.62,
      height: 0.12, rise: 0.91, spin: 1.48, stretch: 2.3 });
  }),
  ground_venom_pool: field(c => {
    floor(c, [outline(7), ...waves], VENOM, c.radius * 0.81, { turn: -0.42 });
    c.swarm('orb', 0x87a944, { pieces: 9, from: c.radius * 0.43, to: c.radius * 0.81,
      height: 0.17, rise: 0.22, size: 0.37, stretch: 0.39, opacity: 0.42 });
  }, c => {
    c.swarm('orb', VENOM, { pieces: 11, from: c.radius * 0.65, to: c.radius * 0.88,
      height: 0.16, rise: 0.82, size: 0.17, stretch: 0.67, opacity: 0.66 });
  }),
  ground_flame_fuse: field(c => {
    floor(c, [[[-0.88, 0.85], [0.8, 0], [-0.88, -0.85]], [[0.86, 0.64], [0.17, 0], [0.86, -0.64]]], GOLD, c.radius * 0.86);
    c.swarm('spark', FIRE, { pieces: 3, from: 0.18, to: c.radius * 0.82, height: 0.17, rise: 0.03, spin: -2.9, size: 0.11 });
  }, c => {
    c.swarm('stone', GOLD, { pieces: 8, from: 0.2, to: c.radius * 0.91, height: 0.12, rise: 0.4, lift: 0.97, size: 0.23 });
    sweep(c, FIRE, { segments: 6, width: 0.3, delay: 0.14 });
  }),
  ground_execution: field(c => {
    floor(c, [outline(4, Math.PI / 4), ...sword], RED, c.radius * 0.76, { roll: 0.61, turn: 0.58 });
    c.swarm('needle', 0xffad84, { pieces: 4, from: c.radius * 0.74, to: c.radius * 0.7, height: 0.18, rise: 0.14, stretch: 2.4 });
  }, c => {
    c.swarm('needle', RED, { pieces: 6, from: c.radius * 0.94, to: c.radius * 0.19,
      height: 2.09, rise: -1.87, size: 0.22, stretch: -3.4 });
    sweep(c, GOLD, { segments: 4, from: c.radius * 0.94, to: c.radius * 0.32, delay: 0.16, height: 0.15 });
  }),
  ground_tempo: field(c => {
    floor(c, [outline(8), ...equalizer], TEAL, c.radius * 0.72);
    c.ring(BLUE, { segments: 12, from: c.radius * 0.7, to: c.radius * 0.96, height: 0.08, width: 0.065 });
  }, c => {
    for (let i = 0; i < 3; i++) sweep(c, [TEAL, BLUE, ICE][i], { from: c.radius * 0.58,
      height: 0.08 + i * 0.09, rise: 0.64 + i * 0.2, delay: i * 0.16, segments: 12 });
  }),
  ground_remedy: field(c => {
    floor(c, [outline(6), ...sprout], GREEN, c.radius * 0.77, { turn: 0.64 });
    c.swarm('petal', TEAL, { pieces: 8, from: c.radius * 0.76, to: c.radius * 0.85, height: 0.16, rise: 0.37, size: 0.17 });
  }, c => {
    floor(c, cross, GREEN, c.radius * 0.72, { height: 0.15, rise: 0.61 });
    c.swarm('petal', PALE, { pieces: 11, from: c.radius * 0.46, to: c.radius * 0.85, height: 0.18, rise: 1.07, spin: 0.93 });
  }),
  ground_pursuit: field(c => {
    floor(c, target, GOLD, c.radius * 0.86);
    c.swarm('needle', PALE, { pieces: 4, from: c.radius * 0.79, to: c.radius * 0.7, height: 0.24, rise: 0.15, stretch: 1.96 });
  }, c => {
    c.swarm('needle', GOLD, { pieces: 4, from: c.radius * 0.88, to: 0.03, height: 0.44, rise: 0.41, stretch: 2.4, size: 0.19 });
    sweep(c, PALE, { from: c.radius, to: 0.12, segments: 8, height: 0.22 });
  }),
  ground_hunt: field(c => {
    floor(c, [outline(5, Math.PI / 2), ...eye], MAGENTA, c.radius * 0.79);
    c.swarm('spark', VIOLET, { pieces: 5, from: c.radius * 0.71, to: c.radius * 0.78, height: 0.33, rise: 0.47, stretch: 2.8 });
  }, c => {
    c.swarm('spark', MAGENTA, { pieces: 10, from: c.radius * 0.83, to: c.radius * 0.48,
      height: 0.19, rise: 1.57, spin: 1.51, stretch: 3.1 });
  }),
  ground_conductor: field(c => {
    floor(c, [outline(3, Math.PI / 2), ...bolt], BLUE, c.radius * 0.77, { turn: 0.25 });
    c.swarm('tile', ICE, { pieces: 3, from: c.radius * 0.78, to: c.radius * 0.78, height: 0.18, rise: 0.28, size: 0.17 });
  }, c => {
    sweep(c, BLUE, { segments: 3, spin: 1.8, width: 0.16 });
    c.swarm('spark', ICE, { pieces: 8, from: c.radius * 0.15, to: c.radius * 0.92,
      height: 0.2, rise: 0.92, spin: 2.25, stretch: 2.7 });
  }),
  witch_lotus_bloom: field(c => {
    floor(c, star(6, 0.58), FIRE, c.radius * 0.88, { turn: -0.65 });
    c.swarm('petal', MAGENTA, { pieces: 9, from: c.radius * 0.75, to: c.radius * 0.52, height: 0.12, rise: 0.31, size: 0.21 });
  }, c => {
    c.swarm('petal', FIRE, { pieces: 13, from: 0.15, to: c.radius * 0.91, height: 0.64, rise: 1.23, spin: 1.45, size: 0.23 });
    sweep(c, MAGENTA, { segments: 6, rise: 0.64, delay: 0.12, width: 0.19 });
  }),
  witch_thunder_sigil: field(c => {
    floor(c, [outline(4), ...bolt], GOLD, c.radius * 0.84, { turn: 0.58 });
    c.ring(PALE, { segments: 4, from: c.radius * 0.9, to: c.radius * 0.49, height: 0.13, spin: 0.72, width: 0.13 });
  }, c => {
    c.swarm('needle', PALE, { pieces: 1, from: 0, to: 0, height: 3, rise: -2.28, stretch: 11.7, size: 0.2 });
    sweep(c, GOLD, { segments: 5, width: 0.22, delay: 0.12, rise: 0.13 });
  }),
  witch_hammer_quake: field(c => {
    floor(c, [outline(6), ...crack], VIOLET, c.radius * 0.88);
    c.swarm('stone', 0xb09bd0, { pieces: 8, from: c.radius * 0.73, to: c.radius * 0.74,
      height: 0.17, rise: 0.19, size: 0.21, opacity: 0.64 });
  }, c => {
    sweep(c, VIOLET, { segments: 6, width: 0.22, spin: -0.78 });
    c.swarm('stone', 0xffbf88, { pieces: 12, from: c.radius * 0.41, to: c.radius * 0.91,
      height: 0.16, rise: 0.41, lift: 0.83, size: 0.24 });
  }),
  witch_thunder_convergence: field(c => {
    for (const roll of [0, Math.PI]) floor(c, [outline(3, Math.PI / 2)], VIOLET, c.radius * 0.93, { roll, turn: 0.43 });
    c.swarm('spark', MAGENTA, { pieces: 4, from: c.radius * 0.82, to: c.radius * 0.62, height: 0.26, rise: 0.3, stretch: 2.5 });
  }, c => {
    c.swarm('needle', VIOLET, { pieces: 6, from: c.radius * 0.87, to: 0.04,
      height: 1.87, rise: -1.58, spin: 1.75, stretch: 4.1, size: 0.19 });
    sweep(c, MAGENTA, { from: c.radius, to: 0.27, segments: 3, height: 0.22, spin: 1.67 });
  })
};
