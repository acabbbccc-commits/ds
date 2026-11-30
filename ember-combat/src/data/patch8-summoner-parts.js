export const SUMMONER_DROP_GROUP = 'summoning';

function summoningPart(name, cost, description, summoning) {
  return Object.freeze({
    name, cost, description: `コンボ全段成功時に発動。${description}`,
    summonerOnly: true, dropGroup: SUMMONER_DROP_GROUP, trigger: 'summoning',
    summoning: Object.freeze(summoning)
  });
}

export const PATCH8_SUMMONER_PARTS = Object.freeze({
  summon_twin_gate: summoningPart('双門の契約', 1, 'コンボで召喚する味方が1体増える。', {
    extraSummons: 1
  }),
  summon_threefold_gate: summoningPart('三重の召喚門', 2, 'コンボで召喚する味方が2体増える。', {
    extraSummons: 2
  }),
  summon_oath_host: summoningPart('盟兵の招集', 3, 'コンボで召喚する味方が3体増える。', {
    extraSummons: 3
  }),
  summon_guardian: summoningPart('守り手の誓い', 1, '召喚した味方の最大HPが25%増える。', {
    healthBonus: 0.25
  }),
  summon_giant: summoningPart('巨兵の魂', 2, '召喚した味方の最大HPが60%増える。', {
    healthBonus: 0.6
  }),
  summon_honed_blade: summoningPart('使い魔の研刃', 1, '召喚した味方の攻撃力が25%増える。', {
    damageBonus: 0.25
  }),
  summon_executioner: summoningPart('処刑人の盟約', 2, '召喚した味方の攻撃力が60%増える。', {
    damageBonus: 0.6
  }),
  summon_ember: summoningPart('残り火の灯', 1, '召喚した味方の持続時間が10秒延びる。', {
    lifetimeBonus: 10
  }),
  summon_vigil: summoningPart('不寝番の灯火', 2, '召喚した味方の持続時間が25秒延びる。', {
    lifetimeBonus: 25
  }),
  summon_anchor: summoningPart('錨の刻印', 1, '召喚した味方の体勢値が30%増える。', {
    poiseBonus: 0.3
  }),
  summon_bastion: summoningPart('不動の要塞', 2, '召喚した味方の体勢値が75%増える。', {
    poiseBonus: 0.75
  }),
  summon_windfoot: summoningPart('風足の刻印', 1, '召喚した味方の移動速度が20%上がる。', {
    speedBonus: 0.2
  }),
  summon_crosswind: summoningPart('疾風渡り', 2, '召喚した味方の移動速度が45%上がる。', {
    speedBonus: 0.45
  }),
  summon_stone_guard: summoningPart('石の従者', 2, '召喚した味方の最大HPが35%、体勢値が40%増える。', {
    healthBonus: 0.35, poiseBonus: 0.4
  }),
  summon_vital_seal: summoningPart('命脈の封印', 2, '召喚した味方の最大HPが30%増え、持続時間が15秒延びる。', {
    healthBonus: 0.3, lifetimeBonus: 15
  }),
  summon_raider: summoningPart('疾駆の刃', 2, '召喚した味方の攻撃力が35%、移動速度が25%上がる。', {
    damageBonus: 0.35, speedBonus: 0.25
  }),
  summon_iron_oath: summoningPart('鉄士の誓約', 2, '召喚した味方の攻撃力が30%、体勢値が45%増える。', {
    damageBonus: 0.3, poiseBonus: 0.45
  }),
  summon_long_hunt: summoningPart('狩人の長駆', 2, '召喚した味方の移動速度が30%上がり、持続時間が12秒延びる。', {
    speedBonus: 0.3, lifetimeBonus: 12
  }),
  summon_twin_shields: summoningPart('双盾の盟約', 2, '味方を1体追加召喚し、全員の最大HPが20%増える。', {
    extraSummons: 1, healthBonus: 0.2
  }),
  summon_twin_blades: summoningPart('双刃の盟約', 2, '味方を1体追加召喚し、全員の攻撃力が20%増える。', {
    extraSummons: 1, damageBonus: 0.2
  }),
  summon_twin_lanterns: summoningPart('双灯の盟約', 2, '味方を1体追加召喚し、全員の持続時間が8秒延びる。', {
    extraSummons: 1, lifetimeBonus: 8
  }),
  summon_twin_bulwarks: summoningPart('双壁の盟約', 2, '味方を1体追加召喚し、全員の体勢値が25%増える。', {
    extraSummons: 1, poiseBonus: 0.25
  }),
  summon_twin_winds: summoningPart('双風の盟約', 2, '味方を1体追加召喚し、全員の移動速度が15%上がる。', {
    extraSummons: 1, speedBonus: 0.15
  }),
  summon_spearmen: summoningPart('槍衆の呼び笛', 1, '赤銅の先駆兵か槍院の見習いを召喚候補にし、攻撃力を10%上げる。', {
    roster: ['copper-vanguard', 'pike-novice'], damageBonus: 0.1
  }),
  summon_gatewatch: summoningPart('砦門の呼び笛', 1, '樽壁砦の重衛兵か港門の番人を召喚候補にし、最大HPを15%増やす。', {
    roster: ['barrel-sentinel', 'harbor-warden'], healthBonus: 0.15
  }),
  summon_spellcasters: summoningPart('術師の呼び笛', 1, '燻灰の織り手か風見台の測星師を召喚候補にし、持続時間を6秒延ばす。', {
    roster: ['ash-weaver', 'veil-measurer'], lifetimeBonus: 6
  }),
  summon_scouts: summoningPart('夜道の呼び笛', 1, '葦原の斥候か排水路の運び屋を召喚候補にし、移動速度を15%上げる。', {
    roster: ['reed-shadow', 'drain-smuggler'], speedBonus: 0.15
  }),
  summon_hammers: summoningPart('炉場の呼び笛', 1, '炉場の職長か鋳造塔の大工頭を召喚候補にし、体勢値を20%増やす。', {
    roster: ['anvil-foreman', 'foundry-titan'], poiseBonus: 0.2
  }),
  summon_knights: summoningPart('城塞の軍旗', 2, '石門の傭兵か薄暮城の近衛を召喚候補にし、最大HPと攻撃力を20%上げる。', {
    roster: ['gate-mercenary', 'eventide-chevalier'], healthBonus: 0.2, damageBonus: 0.2
  }),
  summon_sanctuary: summoningPart('聖域の鐘', 2, '響鐘堂の守人か環天台の司祭を召喚候補にし、体勢値を20%増やして持続時間を12秒延ばす。', {
    roster: ['bell-caretaker', 'orbital-priest'], poiseBonus: 0.2, lifetimeBonus: 12
  })
});
