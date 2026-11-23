const templates = {
  slash:   { label: '横斬り', windup: .43, active: .16, recovery: .45, reach: 1.82, arc: 1.8, damage: 1, advance: .42 },
  backcut: { label: '返し斬り', windup: .34, active: .13, recovery: .47, reach: 1.65, arc: 1.55, damage: .87, advance: .42 },
  cleave:  { label: '振り下ろし', windup: .72, active: .17, recovery: .76, reach: 1.95, arc: 1.06, damage: 1.42, advance: .48 },
  thrust:  { label: '踏み込み突き', windup: .49, active: .14, recovery: .46, reach: 2.12, arc: .78, damage: 1.08, advance: .68 },
  bash:    { label: '盾打ち', windup: .39, active: .13, recovery: .53, reach: 1.32, arc: 1.04, damage: .69, advance: .57 },
  hook:    { label: '引っ掛け払い', windup: .6, active: .19, recovery: .62, reach: 1.85, arc: 2.04, damage: 1.17, advance: .35 },
  cast:    { label: '印の投射', windup: .86, active: .14, recovery: .65, reach: 9, arc: .85, damage: 1.12, advance: 0 },
  punch:   { label: '前手の直打ち', windup: .32, active: .11, recovery: .34, reach: 1.16, arc: .95, damage: .76, advance: .38 },
  kick:    { label: '押し蹴り', windup: .49, active: .12, recovery: .52, reach: 1.36, arc: .87, damage: .89, advance: .31 },
  shoot:   { label: '矢を放つ', windup: .69, active: .14, recovery: .69, reach: 11, arc: .64, damage: 1, advance: 0 },
};

const shields = { buckler: 'buckler', round: 'cracked', heater: 'kite', tower: 'tower' };

export const specialTypes = Object.freeze({
  magic: '魔法',
  ranged: '特殊射撃',
  maneuver: '特殊行動',
  technique: '武器技',
});

export function strike(motion, options = {}) {
  const template = templates[motion];
  const { id = motion, tempo = 1, projectile, ...overrides } = options;
  return Object.freeze({
    ...template,
    id,
    motion,
    windup: template.windup * tempo,
    active: template.active * tempo,
    recovery: template.recovery * tempo,
    ...(projectile ? { projectile: Object.freeze({ ...projectile }) } : {}),
    ...overrides,
  });
}

export function bolt(color, speed = 9, radius = .15, range = 11) {
  return { color, speed, radius, range };
}

export function specialStrike(type, motion, options) {
  if (!Object.hasOwn(specialTypes, type)) throw new RangeError(`Unknown NPC special action type: ${type}`);
  return strike(motion, { ...options, specialType: type });
}

export function defineNpc(profile) {
  const shield = shields[profile.loadout.offhand] ?? null;
  const { hp, ar, speed, pause, souls, attacks, stamina = 95, poise = shield ? 28 : 19 } = profile.combat;
  return Object.freeze({
    ...profile,
    shape: Object.freeze({ width: 1, build: 1, ...profile.shape }),
    tailoring: Object.freeze({ ...profile.tailoring }),
    loadout: Object.freeze({ ...profile.loadout }),
    palette: Object.freeze({ ...profile.palette }),
    combat: Object.freeze({ hp, ar, speed, attackPause: pause, souls, stamina, poise, shield, attacks: Object.freeze(attacks) }),
    specialActions: Object.freeze(attacks.filter(attack => attack.specialType)),
  });
}
