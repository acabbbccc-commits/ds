import { smooth } from '../src/core/math.js';
import { bendLeg as leg, bossSpecialMoves } from './special-moves.js';

const timing = {
  ram: { chamber: .58, release: .82 },
  slam: { chamber: .46, release: .9 },
  retreat: { chamber: .57, release: .86 },
  feint: { chamber: .55, release: .92 },
  drive: { chamber: .59, release: .85 },
  brace: { chamber: .4, release: .96 },
  pivot: { chamber: .57, release: .83 },
  low: { chamber: .63, release: .79 },
  cast: { chamber: .51, release: .87 },
  rhythm: { chamber: .56, release: .88 }
};

const poses = {
  ram(rig, { hold, strike, follow }, attack) {
    if (attack.motion === 'bash') {
      rig.chest.rotation.x += hold * .19 + strike * .29;
      rig.chest.rotation.y -= hold * .26 + strike * .18;
      rig.shoulders[1].rotation.x -= hold * .58;
      rig.forearms[1].rotation.x -= hold * .31;
      rig.offhand.rotation.x += hold * 1.02;
      leg(rig, 1, -.39 * strike, .29 * strike);
      leg(rig, 0, .15 * strike, .18 * hold);
      return;
    }
    rig.pelvis.rotation.y += hold * .25 - strike * .45;
    rig.chest.rotation.y += hold * .36 - strike * .54;
    rig.chest.rotation.x += follow * .17;
  },
  slam(rig, { hold, strike, follow }) {
    rig.chest.rotation.x += -.33 * hold + .49 * strike + .25 * follow;
    rig.head.rotation.x += -.18 * hold - .24 * strike;
    rig.shoulders[0].rotation.x -= .38 * hold;
    rig.forearms[0].rotation.x -= .27 * hold;
    leg(rig, 0, -.31 * strike - .16 * follow, .52 * strike + .28 * follow, -.08 * hold);
    leg(rig, 1, -.26 * strike - .13 * follow, .47 * strike + .23 * follow, .08 * hold);
  },
  retreat(rig, { hold, strike, follow, feint }) {
    rig.chest.rotation.x += -.27 * hold + .25 * strike;
    rig.chest.rotation.y -= .21 * hold;
    rig.pelvis.rotation.z -= .09 * feint + .07 * strike;
    rig.shoulders[0].rotation.y += .26 * hold;
    leg(rig, 0, .25 * feint - .42 * strike, .24 * hold + .43 * strike);
    leg(rig, 1, -.22 * feint + .27 * strike, .37 * feint + .14 * follow);
  },
  feint(rig, { hold, strike, feint }) {
    rig.chest.rotation.x += .23 * feint - .14 * hold + .16 * strike;
    rig.head.rotation.y -= .18 * hold;
    rig.shoulders[0].rotation.x -= .46 * feint;
    rig.shoulders[1].rotation.x -= .46 * hold;
    rig.shoulders[1].rotation.y -= .24 * hold;
    rig.offhand.rotation.x += .91 * hold;
    leg(rig, 0, -.17 * feint - .32 * strike, .22 * hold + .27 * strike);
  },
  drive(rig, { hold, strike, follow }, attack) {
    if (attack.motion === 'kick') {
      rig.chest.rotation.x -= .16 * hold + .32 * strike;
      rig.shoulders[0].rotation.x += .35 * strike;
      rig.shoulders[1].rotation.x -= .43 * strike;
      leg(rig, 0, -.51 * hold - .24 * strike, .65 * hold - .23 * strike);
      leg(rig, 1, .09 * strike, .37 * hold + .22 * follow);
      return;
    }
    rig.chest.rotation.x += .39 * strike + .23 * follow;
    rig.pelvis.rotation.y -= .18 * strike;
    leg(rig, 0, -.24 * strike, .31 * strike);
  },
  brace(rig, { hold, strike, follow }, attack) {
    if (attack.stance) {
      rig.chest.rotation.y -= .34 * hold;
      rig.chest.rotation.x += .17 * hold;
      rig.shoulders[0].rotation.x += .48 * hold;
      rig.shoulders[1].rotation.x -= .53 * hold;
      rig.shoulders[1].rotation.y -= .45 * hold;
      rig.forearms[1].rotation.x -= .44 * hold;
      rig.offhand.rotation.x += 1.18 * hold;
      leg(rig, 1, -.23 * hold, .33 * hold);
      return;
    }
    rig.chest.rotation.x += .31 * strike + .22 * follow;
    rig.chest.rotation.z -= .22 * strike;
    leg(rig, 0, -.32 * strike, .39 * strike);
  },
  pivot(rig, { hold, strike, follow }, attack) {
    const side = attack.motion === 'backcut' ? -1 : 1;
    rig.pelvis.rotation.y += side * (.43 * hold - .38 * strike);
    rig.chest.rotation.y += side * (.52 * hold - .47 * strike - .25 * follow);
    rig.chest.rotation.z += side * (.14 * hold + .13 * strike);
    rig.head.rotation.y -= side * .44 * hold;
    leg(rig, 0, -.22 * hold, .34 * strike, -.21 * hold);
    leg(rig, 1, -.23 * strike, .25 * hold, .2 * strike);
  },
  low(rig, { hold, strike, follow }, attack) {
    const side = attack.motion === 'backcut' ? -1 : 1;
    rig.chest.rotation.x += .28 * hold + .25 * strike;
    rig.chest.rotation.z += side * (.13 * hold - .15 * strike);
    rig.pelvis.rotation.y += side * (.25 * hold - .34 * strike);
    rig.shoulders[1].rotation.x -= .5 * hold - .28 * strike;
    leg(rig, 0, -.27 * hold - .26 * strike, .49 * hold + .3 * strike);
    leg(rig, 1, -.15 * hold, .31 * hold + .2 * follow, .095 * strike);
  },
  cast(rig, { hold, strike, follow }) {
    rig.chest.rotation.x += -.22 * hold + .2 * strike;
    rig.chest.rotation.y += .24 * hold - .22 * strike;
    rig.shoulders[1].rotation.y += .53 * hold;
    rig.shoulders[1].rotation.z += .53 * hold - .33 * strike;
    rig.forearms[1].rotation.x -= .3 * hold + .24 * follow;
    rig.hands[0].rotation.x += .28 * strike;
    leg(rig, 0, -.14 * hold, .28 * strike, -.17 * hold);
    leg(rig, 1, -.13 * hold, .2 * strike, .17 * hold);
  },
  rhythm(rig, { hold, strike, follow }, attack) {
    const overheadLoad = attack.motion === 'slash' ? 1 : attack.motion === 'thrust' ? .55 : -.55;
    rig.pelvis.rotation.y += overheadLoad * (.38 * hold - .25 * strike);
    rig.chest.rotation.y += overheadLoad * (.55 * hold - .49 * strike);
    rig.chest.rotation.x += overheadLoad * (-.13 * hold + .28 * follow);
    rig.shoulders[0].rotation.x -= .23 * overheadLoad * hold;
    leg(rig, 0, -.32 * strike, .36 * strike + .21 * follow);
    leg(rig, 1, .14 * strike, .24 * hold, .1 * follow);
  }
};

for (const { definition, timing: motionTiming, pose } of Object.values(bossSpecialMoves).flat()) {
  timing[definition.id] = motionTiming;
  poses[definition.id] = pose;
}

function apply(rig, time, attack) {
  const pose = poses[attack.pose];
  if (!pose) return false;
  const { windup, active, recovery } = attack;
  const startup = time / windup;
  const impact = (time - windup) / active;
  const recoveryTime = (time - windup - active) / recovery;
  const hold = smooth((startup - .08) / .46) * (1 - smooth((startup - .86) / .23));
  const strike = smooth((impact + .12) / .51) * (1 - smooth((impact - .8) / .59));
  const follow = smooth((recoveryTime + .14) / .37) * (1 - smooth((recoveryTime - .23) / .7));
  const feint = smooth((startup - .12) / .18) * (1 - smooth((startup - .32) / .23));
  pose(rig, { hold, strike, follow, feint }, attack);
  return true;
}

export const signatureChoreography = { timing, apply };
