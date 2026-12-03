import { strike } from '../npc/combat.js';

export function bendLeg(rig, index, hip, knee, spread = 0) {
  rig.thighs[index].rotation.x += hip;
  rig.thighs[index].rotation.z += spread;
  rig.shins[index].rotation.x += knee;
  rig.ankles[index].rotation.x -= hip + knee;
}

function special(motion, options, pose) {
  const { id, label, cue, minRange = 0, maxRange, trigger, timing, ...attack } = options;
  return {
    definition: Object.freeze({
      id, label, cue, minRange, maxRange, trigger,
      steps: Object.freeze([strike(motion, { id, label, pose: id, ...attack })]),
    }),
    timing,
    pose,
  };
}

export const bossSpecialMoves = {
  'slate-sentinel': [
    special('bash', {
      id: 'slate-shield-drop', label: '石戸の盾落とし', cue: '盾が頭上に上がる · 横へかわす', maxRange: 1.75,
      windup: .64, active: .15, recovery: .62, reach: 1.3, advance: .38, damage: .91, staminaDamage: 72,
      timing: { chamber: .48, release: .82 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += -.19 * hold + .36 * strike;
      rig.shoulders[1].rotation.x -= 1.38 * hold;
      rig.forearms[1].rotation.x -= .34 * hold;
      rig.offhand.rotation.x += .52 * hold - .71 * strike;
      bendLeg(rig, 1, -.36 * strike, .47 * strike + .27 * follow);
    }),
    special('thrust', {
      id: 'slate-shield-point', label: '盾越しの刺突', cue: '盾の脇から剣先がのぞく · 横へかわす', maxRange: 2.15,
      windup: .51, active: .14, recovery: .55, reach: 1.66, advance: .53, guarded: true, damage: 1.03,
      timing: { chamber: .52, release: .89, windupPitch: .42 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.y -= .39 * hold + .22 * follow;
      rig.shoulders[0].rotation.x -= .53 * hold;
      rig.shoulders[1].rotation.x -= .51 * hold + .32 * strike;
      rig.shoulders[1].rotation.y -= .47 * hold;
      rig.offhand.rotation.x += 1.25 * hold + .67 * strike;
    }),
    special('cleave', {
      id: 'slate-wall-splitter', label: '城壁割り', cue: '剣を盾の背に隠す · 振り下ろしを待って回避', maxRange: 2.18,
      windup: .97, active: .18, recovery: .84, reach: 1.76, advance: .48, damage: 1.45, poise: 46,
      timing: { chamber: .6, release: .93, windupPitch: -.5 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z += .29 * hold - .23 * strike;
      rig.chest.rotation.y -= .48 * hold - .26 * strike;
      rig.shoulders[0].rotation.y -= .77 * hold;
      rig.shoulders[1].rotation.z += .65 * strike;
      bendLeg(rig, 0, -.24 * strike, .36 * strike + .29 * follow, -.18 * hold);
    }),
  ],
  'cinder-forgemaster': [
    special('thrust', {
      id: 'cinder-haft-press', label: '炉箸突き', cue: '大槌を腰で引く · 正面を外す', maxRange: 1.94,
      windup: .57, active: .14, recovery: .52, reach: 1.6, advance: .39, damage: .99, staminaDamage: 62,
      timing: { chamber: .46, release: .81, windupPitch: -.38 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .19 * hold + .33 * strike;
      rig.chest.rotation.y += .45 * hold - .29 * strike;
      rig.shoulders[0].rotation.x += .43 * hold;
      rig.forearms[0].rotation.x -= .46 * hold;
      bendLeg(rig, 1, -.3 * hold, .54 * hold + .25 * follow);
    }),
    special('hook', {
      id: 'cinder-hearth-scoop', label: '炉縁のすくい上げ', cue: '槌頭を地面近くに下げる · 間合いを離す', maxRange: 2.17,
      windup: .74, active: .23, recovery: .8, reach: 1.92, advance: .34, arc: 2.23, damage: 1.24,
      timing: { chamber: .51, release: .85, windupPitch: -.29, contactPitch: .56 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .41 * hold - .21 * strike - .16 * follow;
      rig.chest.rotation.z -= .28 * hold - .38 * strike;
      rig.shoulders[0].rotation.x += .42 * hold - .59 * strike;
      bendLeg(rig, 0, -.21 * hold, .58 * hold, -.15 * hold);
      bendLeg(rig, 1, -.26 * hold, .45 * hold, .19 * hold);
    }),
    special('cleave', {
      id: 'cinder-ash-ring', label: '灰輪の槌打ち', cue: '両足を開いて槌を掲げる · 衝撃の円から出る', maxRange: 2.2,
      windup: 1.08, active: .19, recovery: .99, reach: 0, advance: 0,
      zone: Object.freeze({ radius: 2.18, delay: .07, only: true, damage: 1.2, poise: 46 }),
      timing: { chamber: .42, release: .92, windupPitch: .19 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += -.23 * hold + .58 * strike + .35 * follow;
      rig.shoulders[0].rotation.x -= .45 * hold;
      rig.shoulders[0].rotation.z += .36 * hold;
      rig.head.rotation.x -= .38 * strike;
      bendLeg(rig, 0, -.42 * strike, .69 * strike + .29 * follow, -.31 * hold);
      bendLeg(rig, 1, -.39 * strike, .64 * strike + .27 * follow, .31 * hold);
    }),
  ],
  'salt-lancer': [
    special('thrust', {
      id: 'salt-wave-point', label: '波頭の跳ね突き', cue: '槍穂が跳ね上がる · 槍筋から横へ出る', minRange: 1.35, maxRange: 3.08,
      windup: .66, active: .17, recovery: .6, reach: 2.38, approach: .14, advance: .64, damage: 1.23, telegraph: 'lane',
      timing: { chamber: .54, release: .83, windupPitch: -.36, contactPitch: .25 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .27 * hold - .21 * strike;
      rig.shoulders[0].rotation.x += .39 * hold - .56 * strike;
      rig.forearms[0].rotation.x -= .4 * hold;
      bendLeg(rig, 0, -.56 * hold - .19 * strike, .69 * hold + .23 * follow);
      bendLeg(rig, 1, .19 * strike, .21 * hold);
    }),
    special('backcut', {
      id: 'salt-sandbar-sweep', label: '砂州の足払い', cue: '槍を足元まで下げる · 大きく退く', maxRange: 2.25,
      windup: .58, active: .23, recovery: .7, reach: 2.03, advance: .29, arc: 2.57, damage: 1.13,
      timing: { chamber: .47, release: .82, windupPitch: -.25, contactPitch: -.18 },
    }, (rig, { hold, strike, follow }) => {
      rig.pelvis.rotation.y -= .42 * hold - .47 * strike;
      rig.chest.rotation.x += .27 * hold + .29 * strike;
      rig.shoulders[0].rotation.x += .45 * hold;
      bendLeg(rig, 0, -.31 * hold, .65 * hold + .34 * strike, -.23 * hold);
      bendLeg(rig, 1, -.22 * strike, .35 * strike + .25 * follow, .18 * strike);
    }),
    special('cleave', {
      id: 'salt-crest-drop', label: '波返しの槍落とし', cue: '槍を頭上に立てる · 落ちる槍を横へかわす', maxRange: 2.12,
      windup: .84, active: .17, recovery: .75, reach: 1.91, advance: .29, damage: 1.31,
      timing: { chamber: .53, release: .9, windupPitch: .19, contactPitch: -.16 },
    }, (rig, { hold, strike, follow }) => {
      rig.head.rotation.x -= .26 * hold;
      rig.chest.rotation.y += .24 * hold - .18 * strike;
      rig.chest.rotation.x += .38 * strike + .17 * follow;
      rig.shoulders[0].rotation.x -= .35 * hold + .36 * strike;
      bendLeg(rig, 1, -.49 * hold - .2 * strike, .74 * hold + .26 * follow);
    }),
  ],
  'glass-duelist': [
    special('thrust', {
      id: 'glass-needle-line', label: '水平の一点', cue: '細剣を目の高さにそろえる · 横へかわす', minRange: .9, maxRange: 2.65,
      windup: .72, active: .13, recovery: .59, reach: 1.93, advance: .78, arc: .63, damage: 1.27, telegraph: 'lane',
      timing: { chamber: .4, release: .94, windupPitch: -.33 },
    }, (rig, { hold, strike, follow }) => {
      rig.shoulders[0].rotation.x -= .9 * hold + .19 * strike;
      rig.forearms[0].rotation.x -= .31 * hold;
      rig.shoulders[1].rotation.x += .64 * hold + .56 * strike;
      rig.chest.rotation.y += .49 * hold - .15 * strike;
      bendLeg(rig, 0, -.53 * strike, .31 * strike + .27 * follow);
    }),
    special('bash', {
      id: 'glass-buckler-flick', label: '拳盾の跳ね打ち', cue: '拳盾を引く · 一歩退く', maxRange: 1.49, trigger: 'attack',
      windup: .35, active: .13, recovery: .49, reach: 1.16, advance: .37, damage: .83, poise: 34,
      timing: { chamber: .45, release: .77 },
    }, (rig, { hold, strike, feint }) => {
      rig.chest.rotation.y -= .45 * hold - .43 * strike;
      rig.shoulders[1].rotation.x += .43 * hold - .43 * strike;
      rig.shoulders[1].rotation.y += .56 * hold;
      rig.offhand.rotation.z += .83 * hold - .62 * strike;
      rig.shoulders[0].rotation.x -= .7 * feint;
      bendLeg(rig, 1, -.35 * strike, .31 * strike);
    }),
    special('backcut', {
      id: 'glass-shard-return', label: '破片の切り返し', cue: '細剣を胸元で返す · 刃の外へ出る', maxRange: 1.9,
      windup: .55, active: .17, recovery: .59, reach: 1.58, approach: -.12, advance: .47, arc: 1.92, damage: 1.08,
      timing: { chamber: .57, release: .84, windupPitch: .47, contactPitch: -.15 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z += .21 * hold - .35 * strike;
      rig.pelvis.rotation.y -= .27 * hold - .39 * strike;
      rig.forearms[0].rotation.x -= .62 * hold;
      rig.shoulders[1].rotation.z += .72 * strike + .24 * follow;
      bendLeg(rig, 1, -.24 * hold, .47 * hold, .25 * hold);
    }),
  ],
  'chalk-brawler': [
    special('bash', {
      id: 'chalk-elbow', label: '白亜の肘打ち', cue: '戦棍を抱えて肩を引く · 一歩退く', maxRange: 1.53,
      windup: .41, active: .13, recovery: .51, reach: 1.13, advance: .42, damage: .9, poise: 39,
      timing: { chamber: .5, release: .83 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.y += .53 * hold - .7 * strike;
      rig.chest.rotation.x += .31 * strike + .16 * follow;
      rig.forearms[0].rotation.x -= 1.18 * hold + .9 * strike;
      rig.shoulders[0].rotation.z -= .89 * hold + .8 * strike;
      bendLeg(rig, 0, -.27 * strike, .33 * strike);
    }),
    special('kick', {
      id: 'chalk-round-kick', label: '外回し蹴り', cue: '膝を外に開く · 蹴りの間合いから出る', maxRange: 1.85,
      windup: .58, active: .18, recovery: .58, reach: 1.38, advance: .47, arc: 1.49, damage: 1.03, staminaDamage: 69,
      timing: { chamber: .5, release: .86 },
    }, (rig, { hold, strike, follow }) => {
      rig.pelvis.rotation.y += .42 * hold - .53 * strike;
      rig.chest.rotation.z -= .31 * hold + .27 * strike;
      rig.shoulders[1].rotation.z += .81 * strike;
      bendLeg(rig, 0, -.46 * hold - .34 * strike, .67 * hold - .24 * strike, -.49 * hold - .31 * strike);
      rig.ankles[0].rotation.z += .62 * strike;
      bendLeg(rig, 1, .16 * strike, .28 * follow, .15 * strike);
    }),
    special('cleave', {
      id: 'chalk-shouldered-maul', label: '担ぎ棍の打ち下ろし', cue: '戦棍を肩に担ぐ · 振り下ろしを横へかわす', maxRange: 1.99,
      windup: .88, active: .17, recovery: .8, reach: 1.53, advance: .55, damage: 1.43, poise: 51,
      timing: { chamber: .43, release: .93, windupPitch: -.49 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z -= .29 * hold - .34 * strike;
      rig.chest.rotation.x += -.14 * hold + .48 * strike;
      rig.shoulders[0].rotation.x += .8 * hold;
      rig.forearms[0].rotation.x -= .74 * hold;
      rig.shoulders[1].rotation.x -= .58 * hold - .69 * strike;
      bendLeg(rig, 0, -.31 * strike, .53 * strike + .3 * follow);
    }),
  ],
  'copper-reaper': [
    special('hook', {
      id: 'copper-stubble-hook', label: '刈り株の引き鉤', cue: '斧を突き出して引き寄せる · 刃の外へ出る', maxRange: 2.29,
      windup: .62, active: .22, recovery: .71, reach: 2.13, advance: .26, arc: 2.28, damage: 1.17,
      timing: { chamber: .46, release: .83, windupPitch: -.2, contactPitch: -.12 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .35 * hold - .19 * strike - .21 * follow;
      rig.shoulders[0].rotation.x -= .81 * hold;
      rig.forearms[0].rotation.x += .33 * hold - .73 * strike;
      rig.pelvis.rotation.y -= .35 * hold + .27 * strike;
      bendLeg(rig, 1, -.28 * hold, .44 * hold + .3 * follow);
    }),
    special('thrust', {
      id: 'copper-beak-slide', label: '嘴刃の送り突き', cue: '長柄を脇に抱える · 突きの線から外れる', minRange: 1.24, maxRange: 2.95,
      windup: .51, active: .16, recovery: .62, reach: 2.22, advance: .76, damage: 1.16, telegraph: 'lane',
      timing: { chamber: .56, release: .8, windupPitch: -.44, contactPitch: .12 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z -= .25 * hold + .18 * strike;
      rig.chest.rotation.y += .5 * hold - .56 * strike;
      rig.shoulders[0].rotation.y -= .5 * hold;
      rig.forearms[0].rotation.x -= .45 * hold;
      bendLeg(rig, 0, -.42 * strike, .42 * strike + .29 * follow, -.15 * strike);
    }),
    special('cleave', {
      id: 'copper-furrow-drop', label: '畝越えの振り下ろし', cue: '高く斧を回し込む · 斧が落ちる向きから外れる', maxRange: 2.27,
      windup: .92, active: .19, recovery: .78, reach: 1.9, advance: .44, damage: 1.45, poise: 48,
      timing: { chamber: .49, release: .94, windupPitch: .13 },
    }, (rig, { hold, strike, follow }) => {
      rig.pelvis.rotation.y -= .49 * hold - .31 * strike;
      rig.chest.rotation.y -= .55 * hold - .44 * strike;
      rig.chest.rotation.z += .36 * hold - .29 * strike;
      rig.shoulders[0].rotation.z -= .55 * hold;
      bendLeg(rig, 1, -.25 * strike, .32 * strike + .38 * follow, .22 * hold);
    }),
  ],
  'cloister-penitent': [
    special('bash', {
      id: 'cloister-rim-strike', label: '円盾の縁打ち', cue: '円盾を横向きに構える · 盾を振る側から離れる', maxRange: 1.55, trigger: 'attack',
      windup: .43, active: .14, recovery: .51, reach: 1.2, advance: .38, arc: 1.46, damage: .89, guarded: true,
      timing: { chamber: .52, release: .83 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.y -= .55 * hold - .57 * strike;
      rig.shoulders[1].rotation.y += .5 * hold - .72 * strike;
      rig.shoulders[1].rotation.z += .52 * hold;
      rig.offhand.rotation.z -= .92 * hold + .55 * strike;
      bendLeg(rig, 1, -.24 * strike, .39 * strike + .21 * follow);
    }),
    special('cleave', {
      id: 'cloister-kneeling-chop', label: '膝落としの斧', cue: '円盾を下げて斧を持ち上げる · 横へかわす', maxRange: 1.99,
      windup: .79, active: .17, recovery: .95, reach: 1.63, advance: .4, damage: 1.41, poise: 49,
      timing: { chamber: .45, release: .91, windupPitch: .24, contactPitch: -.19 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += -.18 * hold + .45 * strike + .3 * follow;
      rig.shoulders[0].rotation.x -= .38 * hold;
      rig.shoulders[1].rotation.x += .54 * hold + .41 * strike;
      rig.offhand.rotation.x -= .52 * hold;
      bendLeg(rig, 0, -.55 * strike - .28 * follow, .81 * strike + .48 * follow);
      bendLeg(rig, 1, .3 * strike, .63 * strike + .44 * follow);
    }),
    special('backcut', {
      id: 'cloister-sleeve-cut', label: '袖下の引き斬り', cue: '盾の下に斧を隠す · 足元の間合いを離す', maxRange: 1.84,
      windup: .53, active: .18, recovery: .67, reach: 1.57, advance: .31, arc: 1.97, damage: 1.12,
      timing: { chamber: .5, release: .81, windupPitch: -.41, contactPitch: -.17 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .29 * hold + .22 * strike;
      rig.chest.rotation.z -= .32 * hold - .2 * strike;
      rig.shoulders[0].rotation.y += .6 * hold;
      rig.shoulders[1].rotation.x -= .64 * hold - .39 * strike;
      rig.forearms[1].rotation.x -= .39 * hold;
      bendLeg(rig, 0, -.3 * hold, .55 * hold + .32 * follow);
    }),
  ],
  'reed-cutthroat': [
    special('thrust', {
      id: 'reed-crouch-point', label: '葦伏せの突き', cue: '深くしゃがむ · 飛び込む線から横へ出る', maxRange: 2.03,
      windup: .54, active: .14, recovery: .55, reach: 1.14, approach: .38, advance: .63, damage: 1.08,
      timing: { chamber: .46, release: .91, windupPitch: -.45, contactPitch: .16 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .41 * hold + .17 * strike;
      rig.head.rotation.x -= .32 * hold;
      rig.shoulders[1].rotation.x -= .72 * hold - .93 * strike;
      bendLeg(rig, 0, -.56 * hold - .31 * strike, .94 * hold + .19 * follow);
      bendLeg(rig, 1, -.28 * hold, .8 * hold, .17 * hold);
    }),
    special('slash', {
      id: 'reed-running-diagonal', label: '奔りの斜め切り', cue: '短刀を外に広げる · 駆け込む向きから横へ出る', maxRange: 2.1,
      windup: .46, active: .18, recovery: .55, reach: 1.27, approach: .37, advance: .54, arc: 2.17, damage: 1.11,
      timing: { chamber: .42, release: .79, windupPitch: .43, contactPitch: -.18 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z -= .38 * hold - .34 * strike;
      rig.chest.rotation.x += .22 * strike;
      rig.shoulders[0].rotation.z -= .65 * hold;
      rig.shoulders[1].rotation.y += .69 * hold - .42 * strike;
      bendLeg(rig, 0, -.3 * hold, .43 * hold, -.2 * hold);
      bendLeg(rig, 1, -.48 * strike, .33 * strike + .22 * follow);
    }),
    special('hook', {
      id: 'reed-knee-rake', label: '膝元の引き裂き', cue: '短刀を膝まで下げる · 一歩退く', maxRange: 1.48,
      windup: .4, active: .16, recovery: .64, reach: 1.25, approach: -.11, advance: .38, arc: 1.9, damage: 1.03,
      timing: { chamber: .5, release: .8, windupPitch: -.35, contactPitch: -.15 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.z += .3 * hold - .33 * strike;
      rig.chest.rotation.x += .37 * hold + .29 * strike;
      rig.forearms[0].rotation.x += .39 * hold - .63 * strike;
      rig.shoulders[1].rotation.x -= .74 * strike;
      bendLeg(rig, 0, -.29 * strike, .57 * strike + .37 * follow);
      bendLeg(rig, 1, -.39 * hold, .69 * hold + .33 * strike, .18 * hold);
    }),
  ],
  'amber-cantor': [
    special('cast', {
      id: 'amber-chorus-ring', label: '足元の輪唱', cue: '杖を立てて両腕を開く · 光る輪の外へ出る', minRange: .68, maxRange: 2.4,
      windup: .94, active: .19, recovery: .83, reach: 0,
      zone: Object.freeze({ radius: 2.45, innerRadius: .65, delay: .12, only: true, damage: 1.13, poise: 34 }),
      timing: { chamber: .45, release: .9, windupPitch: .43, contactPitch: .86 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x -= .29 * hold + .08 * strike;
      rig.head.rotation.x -= .33 * hold;
      rig.shoulders[0].rotation.z -= .48 * hold;
      rig.shoulders[1].rotation.z += 1.08 * hold + .71 * strike;
      rig.forearms[1].rotation.x += .48 * strike;
      bendLeg(rig, 0, -.19 * strike, .33 * strike + .26 * follow, -.18 * hold);
      bendLeg(rig, 1, -.18 * strike, .32 * strike + .23 * follow, .18 * hold);
    }),
    special('hook', {
      id: 'amber-staff-scoop', label: '輪石杖のすくい', cue: '杖を低く引く · 打ち上げの間合いから出る', maxRange: 2.07,
      windup: .59, active: .21, recovery: .64, reach: 1.82, advance: .31, arc: 2.17, damage: 1.15,
      timing: { chamber: .49, release: .84, windupPitch: -.28, contactPitch: .61 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .32 * hold - .24 * strike;
      rig.shoulders[0].rotation.x += .58 * hold - .51 * strike;
      rig.shoulders[1].rotation.x -= .63 * hold - .45 * strike;
      rig.pelvis.rotation.z += .17 * hold - .25 * strike;
      bendLeg(rig, 1, -.38 * hold, .64 * hold + .29 * follow);
    }),
    special('cast', {
      id: 'amber-projected-mark', label: '遠鳴りの印', cue: 'かがんで杖を前に伸ばす · 前方の印から離れる', minRange: 1.12, maxRange: 3.45,
      windup: .82, active: .17, recovery: .83, reach: 0,
      zone: Object.freeze({ offset: 2.22, radius: 1.24, delay: .11, only: true, damage: 1.14, poise: 35 }),
      timing: { chamber: .59, release: .87, windupPitch: -.29, contactPitch: -.31 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .32 * hold + .43 * strike;
      rig.head.rotation.x -= .26 * strike;
      rig.shoulders[0].rotation.x += .72 * hold - .33 * strike;
      rig.shoulders[1].rotation.y -= .68 * hold;
      rig.forearms[1].rotation.x -= .59 * hold;
      bendLeg(rig, 0, -.41 * strike, .54 * strike + .42 * follow);
      bendLeg(rig, 1, .21 * strike, .65 * strike + .35 * follow);
    }),
  ],
  'winter-marshal': [
    special('cleave', {
      id: 'winter-cornice-drop', label: '雪庇落とし', cue: '湾刀を片肩の上で止める · 落ちる刃を横へかわす', maxRange: 2.17,
      windup: .91, active: .18, recovery: .82, reach: 1.76, advance: .5, damage: 1.44, poise: 46,
      timing: { chamber: .43, release: .94, windupPitch: -.24 },
    }, (rig, { hold, strike, follow }) => {
      rig.pelvis.rotation.y += .37 * hold - .29 * strike;
      rig.chest.rotation.z += .35 * hold - .21 * strike;
      rig.shoulders[0].rotation.y -= .71 * hold;
      rig.shoulders[1].rotation.x -= .76 * hold;
      rig.forearms[1].rotation.x -= .41 * hold;
      bendLeg(rig, 0, -.31 * strike, .47 * strike + .35 * follow, -.2 * strike);
    }),
    special('thrust', {
      id: 'winter-ice-glide', label: '薄氷のすり足突き', cue: '刀を腰に引き付ける · すり足の進路から外れる', minRange: 1.05, maxRange: 2.59,
      windup: .55, active: .15, recovery: .61, reach: 1.69, approach: .22, advance: .7, damage: 1.18, telegraph: 'lane',
      timing: { chamber: .46, release: .89, windupPitch: -.46 },
    }, (rig, { hold, strike, follow }) => {
      rig.chest.rotation.x += .18 * hold + .24 * strike;
      rig.shoulders[0].rotation.x += .63 * hold;
      rig.forearms[0].rotation.x -= .54 * hold;
      rig.shoulders[1].rotation.x += .62 * strike;
      bendLeg(rig, 0, -.22 * hold - .33 * strike, .25 * hold + .23 * follow);
      bendLeg(rig, 1, .29 * strike, .26 * hold, .13 * strike);
    }),
    special('backcut', {
      id: 'winter-snow-gale', label: '吹雪の逆袈裟', cue: '湾刀を反対の腰へ引く · 大きく退く', maxRange: 2.22,
      windup: .63, active: .21, recovery: .71, reach: 1.86, advance: .39, arc: 2.4, damage: 1.26,
      timing: { chamber: .51, release: .84, windupPitch: -.42, contactPitch: .48 },
    }, (rig, { hold, strike, follow }) => {
      rig.pelvis.rotation.y -= .44 * hold - .43 * strike;
      rig.chest.rotation.z += .28 * hold - .46 * strike;
      rig.forearms[0].rotation.x -= .43 * hold;
      rig.shoulders[0].rotation.x -= .55 * strike;
      rig.shoulders[1].rotation.z += .66 * strike + .28 * follow;
      bendLeg(rig, 1, -.3 * hold, .44 * hold + .29 * follow, .17 * hold);
    }),
  ],
};
