import { damage, PLAYER } from './combat.js';

// Damage estimates supplied by the user, calibrated against the default defense.
// Other defenses, guard, and counter damage still use the normal combat formula.
function attackPower(hp) {
  let low=0,high=2000;
  for(let i=0;i<32;i++){const mid=(low+high)/2;if(damage(mid,PLAYER.defense)<hp)low=mid;else high=mid;}
  return (low+high)/2;
}
const move=(label,referenceDamage,motion,windup,active,recovery,range,lunge,staminaDamage,extra={})=>({
  label,referenceDamage,motion,windup,active,recovery,range,lunge,staminaDamage,
  duration:windup+active+recovery,ar:attackPower(referenceDamage),poise:65,cost:0,
  kind:'blackKnight',combo:0,unparryable:false,unguardable:false,damageType:'normal',...extra,
});
export const BLACK_KNIGHT_ATTACKS = {
  combo:move('4連横斬りコンボ',420,'slash',.80,.28,.45,2.85,.35,95,{
    // Four contacts; the last leftward preparation feeds directly into the stab.
    sequence:[
      {start:0,windup:.80,active:.28,recovery:.40,motion:'slash',combo:0,lunge:.35},
      {start:1.48,windup:.48,active:.28,recovery:.32,motion:'slash',combo:1,lunge:.32},
      {start:2.56,windup:.48,active:.28,recovery:.32,motion:'slash',combo:0,lunge:.35},
      {start:3.64,windup:.64,active:.25,recovery:1.0,motion:'thrust',combo:1,lunge:.70,damageType:'thrust'},
    ],duration:5.53,
  }),
  pound:move('地面叩きつけ',450,'overhead',.88,.26,1.12,2.85,.52,135,{knockback:.75}),
  golf:move('ゴルフスイング',450,'underhand',1.02,.34,1.18,2.80,.60,120,{knockup:5.2,knockback:.45}),
  stab:move('前方向の突き',413,'thrust',.66,.23,.78,3.10,.65,90,{damageType:'thrust'}),
  charged:move('チャージ突き',420,'thrust',1.42,.26,1.12,3.45,1.0,120,{damageType:'thrust',charged:true,knockback:.85}),
  running:move('ランニングチャージ突き',420,'thrust',1.18,.28,1.02,3.45,1.25,130,{damageType:'thrust',charged:true,approach:2.8,knockback:1.0}),
  bash:move('盾バッシュ',210,'shieldBash',.56,.22,.84,1.15,.55,110,{damageType:'strike',knockback:.95,poise:90}),
};

export function blackKnightAttack(id) {
  const source=BLACK_KNIGHT_ATTACKS[id];
  if(!source)throw new RangeError(`Unknown black knight attack: ${id}`);
  const data={...source,attackId:id,hit:new Set(),swung:false};
  if(source.sequence)data.windows=source.sequence.map(s=>({...source,...s,poseStart:s.start,windup:s.start+s.windup,hit:new Set(),swung:false}));
  return data;
}
