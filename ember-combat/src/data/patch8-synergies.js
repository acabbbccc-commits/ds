function set(hint, effectIds, buttons) {
  return { hint, effectIds, buttons };
}

export const PATCH8_SYNERGIES = [
  {
    id: 'blaze', name: '炎印を付けて消費', sets: [
      set('炎印で焼印撃を強め、熔印解放で周囲にも追撃。', ['blaze_seed', 'blaze_brand', 'blaze_release']),
      set('周囲に炎印を重ね、火冠の開花で敵ごとに消費。', ['blaze_spread', 'witch_lotus_petals', 'witch_lotus_bloom']),
      set('炎印を付けた敵を導火線の爆発に巻き込む。', ['blaze_seed', 'blaze_spread', 'ground_flame_fuse'])
    ]
  },
  {
    id: 'blaze-venom', name: '炎印 × 毒印', sets: [
      set('炎印からコンボ毒を付け、毒を条件に蝕火を強化。', ['blaze_seed', 'venom_seed', 'blaze_caustic']),
      set('炎印と毒印をそろえ、紅花の毒火でコンボ毒を追加。', ['blaze_seed', 'venom_seed', 'witch_lotus_venom']),
      set('周囲の敵にも毒印を付け、炎の床の威力を上げる。', ['witch_scythe_arc', 'blaze_caustic', 'ground_flame_fan'])
    ]
  },
  {
    id: 'poison', name: 'コンボ毒を増幅', sets: [
      set('双発を2回発動。全弾命中で毒が最大8スタック。', ['repeat_next', 'magic_a_twice', 'poison_double']),
      set('毒印2つを蓄毒牙が参照し、増幅込みで毒6スタック。', ['venom_seed', 'venom_loaded_fang', 'poison_double']),
      set('月影蝕で先に毒印を付け、毒床の初回付与を増やす。', ['witch_eclipse_mark', 'ground_venom_pool', 'poison_double'])
    ]
  },
  {
    id: 'poison-spread', name: '毒を広げる・前倒しする', sets: [
      set('主対象のコンボ毒を条件に、近い敵にも毒を広げる。', ['poison_strike', 'witch_eclipse_contagion', 'poison_double']),
      set('周囲に炎印を配り、疫渡りで印持ちに毒を付ける。', ['blaze_spread', 'venom_spread', 'poison_double']),
      set('増幅した毒のダメージを、毒床の範囲内で前倒しする。', ['poison_strike', 'aoe_poison', 'poison_double'])
    ]
  },
  {
    id: 'poison-pressure', name: '毒状態への追撃', sets: [
      set('コンボ毒と破印をそろえて腐蝕の刻を強化。', ['poison_strike', 'execution_seed', 'venom_corrosion']),
      set('周囲に毒印を配り、印持ちへの黒月弾を強化。', ['witch_scythe_arc', 'venom_spread', 'witch_eclipse_veil'])
    ]
  },
  {
    id: 'poison-heal', name: '毒からHPを回復', sets: [
      set('毒吸いで回復し、残した毒印を月鎌の吸魂が使う。', ['venom_seed', 'venom_renewal', 'witch_scythe_drain']),
      set('コンボ毒で月鎌の返命を起動し、強化した致命で回復。', ['poison_strike', 'witch_scythe_reaping', 'execution_sentence']),
      set('主対象と周囲に毒印を付け、薬草床での回復量を増やす。', ['venom_seed', 'witch_scythe_arc', 'ground_remedy'])
    ]
  },
  {
    id: 'poison-build', name: '毒ビルド', sets: [
      set('重ね毒の秘印を先に使い、三連の痺れ針の命中ごとに付与を増やす。', ['venom_seal', 'venom_needles', 'venom_haste']),
      set('破印で霧の毒を増やし、消耗したHPを毒殻の護りで回復する。', ['venom_fracture', 'venom_mist', 'venom_shell']),
      set('強攻撃の濃縮毒を、毒脈破裂で即時ダメージに変える。', ['venom_spike', 'venom_rupture'], ['heavy', 'light'])
    ]
  },
  {
    id: 'poison-battle', name: '毒の拡散・連鎖', sets: [
      set('毒をランダムに散らし、主対象に当たった分を3倍にして毒狩りの追撃につなぐ。', ['venom_scatter', 'venom_triplicate', 'venom_second_strike']),
      set('敵全体を毒と脱力で弱らせ、葬毒を仕込んだ敵が倒れたときに残る敵を巻き込む。', ['venom_weakening_cloud', 'venom_death_seed']),
      set('敵全体への定期付与と、攻撃が通るたびに付く毒を戦闘終了まで重ねる。', ['venom_aura', 'venom_enduring_blade'])
    ]
  },
  {
    id: 'critical', name: '破印 × 致命強化', sets: [
      set('破印を介錯予告が参照し、断罪の刃と合わせて次の致命を強化。', ['execution_seed', 'execution_sentence', 'critical_power']),
      set('致命ダメージを増やし、その実ダメージでHPを回復。', ['critical_power', 'critical_drain', 'critical_momentum']),
      set('破印を持つ敵に猟陣の門を当て、処刑態勢と重ねる。', ['witch_lance_pair', 'ground_hunt', 'critical_stance'])
    ]
  },
  {
    id: 'poise', name: '体勢削りを蓄えて利用', sets: [
      set('破印を崩し杭で使って体勢削りを蓄え、魔槌を強化。', ['execution_seed', 'execution_pile', 'witch_hammer_pressure']),
      set('魔槌で蓄えた体勢削りを裂砕の輪で周囲にも加える。', ['witch_hammer_crush', 'aoe_fissure']),
      set('体勢崩しで削りを30蓄え、圧砕を最大強化。', ['poise_break', 'execution_seed', 'witch_hammer_pressure'])
    ]
  },
  {
    id: 'frost', name: '破印を維持・変換', sets: [
      set('先に付けた破印を氷晶破砕で使い、残る破印を霜の陣で延命。', ['execution_seed', 'witch_frost_shatter', 'aoe_preserve']),
      set('星標弾の拍印を破印へ変え、処刑床を強化。', ['witch_astral_mark', 'witch_astral_transmute', 'ground_execution']),
      set('霜針と魔槌の破印を重ね、余震を強化。', ['witch_frost_needles', 'witch_hammer_crush', 'witch_hammer_quake'])
    ]
  },
  {
    id: 'rhythm', name: '拍印で回復・防御・落雷', sets: [
      set('返拍でスタミナを回復し、残った拍印で防幕を2回分に。', ['rhythm_seed', 'rhythm_return', 'aoe_barrier']),
      set('周囲に拍印を配り、雷門渡りの落雷を周囲にも飛ばす。', ['rhythm_spread', 'witch_thunder_bridge', 'ground_tempo']),
      set('星標弾の拍印を使って連星追尾を1発追加。雷標落としで拍印を補う。', ['witch_astral_mark', 'witch_astral_seekers', 'witch_thunder_sigil'])
    ]
  },
  {
    id: 'marks', name: '複数の印を重ねる・広げる', sets: [
      set('炎印と毒印の2種類をそろえて虹光を強化。', ['blaze_seed', 'venom_seed', 'witch_prism_focus']),
      set('炎印と拍印を付けてから、周囲の敵に印を写す。', ['blaze_spread', 'witch_astral_mark', 'witch_prism_imprint']),
      set('炎印の上に虹門交差で未所持の印を付け、重ね拍を強化。', ['blaze_seed', 'witch_prism_cross', 'rhythm_layers'])
    ]
  },
  {
    id: 'mark-buffs', name: '複数の印で致命・設置を強化', sets: [
      set('2種類の印を参照し、致命でのHP吸収量を増やす。', ['blaze_seed', 'venom_seed', 'execution_harvest']),
      set('炎印と毒印で処断の門を強める。', ['blaze_seed', 'venom_seed', 'execution_gate']),
      set('2種類の印を付け、印持ちに対する杭の威力を2倍にする。', ['blaze_seed', 'venom_seed', 'ground_pursuit'])
    ]
  },
  {
    id: 'fields', name: '床を重ねる・延長する', sets: [
      set('共鳴陣と処刑床に重ねて導雷床を強化。', ['ground_resonance', 'ground_execution', 'ground_conductor']),
      set('先に置いた2種類の連続波を砂時計で1回分延長。', ['ground_execution', 'witch_hammer_quake', 'aoe_hourglass']),
      set('毒床と重ねた落雷の威力が上がり、命中先に拍印が付く。', ['ground_venom_pool', 'witch_thunder_convergence'])
    ]
  },
  {
    id: 'cadence', name: 'R1・R2と命中順をつなぐ', sets: [
      set('R1からR2へ切り替えて返し刃を強化し、2段命中で結び斬りを強化。', ['followup', 'cadence_switch', 'cadence_finish']),
      set('R1を続けて重ね斬りを強化し、R2で雷の輪を広げる。', ['stamina_return', 'cadence_same', 'aoe_wave'], ['light', 'light', 'heavy']),
      set('R1とR2を交互に命中させ、拍印で回復しながら雷の輪を広げる。', ['rhythm_seed', 'witch_spiral_offbeat', 'aoe_wave'])
    ]
  },
  {
    id: 'echo', name: '残響撃を蓄えて放つ', sets: [
      set('追撃を蓄えて強め、蓄えた回数で残響解放の威力を上げる。', ['echo_seed', 'echo_amplify', 'echo_release']),
      set('氷針で強化した残響撃を、鏡響陣で周囲にも放つ。', ['echo_seed', 'witch_frost_echo', 'aoe_echo'])
    ]
  },
  {
    id: 'formation', name: '隊列を崩して追撃', sets: [
      set('奥と左右の敵を攻撃し、命中先を掃討撃で追撃。', ['formation_pierce', 'formation_flank', 'formation_sweep']),
      set('両翼斬の命中先に金環の楔で破印を付け、処刑床を強める。', ['formation_flank', 'witch_lance_pin', 'ground_execution']),
      set('両翼斬で左右の敵に命中させ、重力の渦で強く引き寄せる。', ['formation_flank', 'aoe_gravity'])
    ]
  },
  {
    id: 'magic', name: '魔法の多段を強化', sets: [
      set('虹彩の門で螺旋の3発を強化。螺旋の拍印で吹返しも強化。', ['aoe_prism', 'witch_spiral_return', 'witch_spiral_gust']),
      set('星標弾で拍印を付け、門を置いてから連星追尾を追加発射。', ['witch_astral_mark', 'aoe_prism', 'witch_astral_seekers']),
      set('門の中にいる敵への貫槍と、続く氷針を強化。', ['aoe_prism', 'witch_lance_pierce', 'witch_frost_needles'])
    ]
  },
  {
    id: 'finish', name: 'HPを削って撃破を起点にする', sets: [
      set('陣を置いてからHP35%以下の敵を仕留め、周囲へ爆発。', ['aoe_death_nova', 'followup', 'fire_execute']),
      set('火纏いで次段の基本攻撃を強め、吸命の回復量を増やす。', ['fire_charge', 'lifesteal', 'fire_execute']),
      set('密集した敵を衝撃波で削り、飛び火で追撃。', ['shockwave', 'fire_chain'])
    ]
  },
  {
    id: 'defense', name: '直接被ダメージを軽減', sets: [
      set('備えを2回発動し、直接攻撃の軽減を2回分得る。', ['repeat_next', 'guard_charge']),
      set('炎印と毒印を付け、護拍の軽減率を25%に上げる。', ['blaze_seed', 'venom_seed', 'rhythm_guard'])
    ]
  },
  {
    id: 'summon-attack', name: '召喚 · 人数 × 攻撃力', sets: [
      set('最大3体を攻撃力45%増加で召喚。', ['summon_twin_gate', 'summon_twin_blades', 'summon_honed_blade']),
      set('最大4体を攻撃力25%増加で召喚。', ['summon_oath_host', 'summon_honed_blade']),
      set('最大2体の槍兵を攻撃力70%増加で召喚。', ['summon_twin_gate', 'summon_executioner', 'summon_spearmen'])
    ]
  },
  {
    id: 'summon-defense', name: '召喚 · 人数 × HP・体勢', sets: [
      set('最大2体の守備兵を最大HP35%・体勢30%増加で召喚。', ['summon_twin_shields', 'summon_anchor', 'summon_gatewatch']),
      set('最大2体を最大HP60%・体勢25%増加で召喚。', ['summon_twin_bulwarks', 'summon_giant']),
      set('最大2体の槌使いを体勢95%増加で召喚。', ['summon_twin_gate', 'summon_bastion', 'summon_hammers'])
    ]
  },
  {
    id: 'summon-lifetime', name: '召喚 · 人数 × 持続時間', sets: [
      set('最大2体の術師を持続時間24秒延長で召喚。', ['summon_twin_lanterns', 'summon_ember', 'summon_spellcasters']),
      set('最大2体の聖域の守人候補を持続時間22秒延長で召喚。', ['summon_twin_gate', 'summon_sanctuary', 'summon_ember']),
      set('最大3体を持続時間25秒延長で召喚。', ['summon_threefold_gate', 'summon_vigil'])
    ]
  },
  {
    id: 'summon-speed', name: '召喚 · 人数 × 移動速度', sets: [
      set('最大2体の斥候候補を移動速度50%増加で召喚。', ['summon_twin_winds', 'summon_windfoot', 'summon_scouts']),
      set('最大3体を移動速度45%増加で召喚。', ['summon_threefold_gate', 'summon_crosswind']),
      set('最大2体を移動速度50%増加・持続時間12秒延長で召喚。', ['summon_twin_gate', 'summon_long_hunt', 'summon_windfoot'])
    ]
  },
  {
    id: 'summon-mixed', name: '召喚 · 人数 × 複合強化', sets: [
      set('追加の味方にもHPと体勢の補正が乗る。', ['summon_twin_gate', 'summon_stone_guard', 'summon_guardian']),
      set('追加の味方にもHPと持続時間の補正が乗る。', ['summon_twin_gate', 'summon_vital_seal', 'summon_ember']),
      set('追加の味方にも攻撃力と体勢の補正が乗る。', ['summon_twin_gate', 'summon_iron_oath', 'summon_anchor'])
    ]
  },
  {
    id: 'summon-repeat', name: '召喚 · 複製・候補指定', sets: [
      set('双門の追加召喚を複製し、最大3体を攻撃力25%増加で召喚。', ['repeat_next', 'summon_twin_gate', 'summon_honed_blade']),
      set('城塞の軍旗の候補から最大2体を呼び、HP・攻撃力・移動速度を強化。', ['summon_twin_gate', 'summon_knights', 'summon_windfoot']),
      set('最大2体の斥候候補を攻撃力35%・移動速度40%増加で召喚。', ['summon_twin_gate', 'summon_raider', 'summon_scouts'])
    ]
  }
];
