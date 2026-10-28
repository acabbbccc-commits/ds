// HP/equipment/attack categories: the linked DS1 community pages, checked 2026-10-28.
// Timings, reach, AI, and unspecified powers are authored approximations, not extracted game data.
export const KNIGHT_SOURCES = {
  balder: { title: 'Dark Souls Wiki · Balder Knight', url: 'https://darksouls.wikidot.com/balder-knight' },
  heavy: { title: 'Dark Souls Wiki · Heavy Knight', url: 'https://darksouls.wikidot.com/heavy-knight' },
  silver: { title: 'Dark Souls Wiki · Silver Knight', url: 'https://darksouls.wikidot.com/silver-knight' },
};
const region=(id,label,hp,souls)=>({id,label,hp,souls});
export const KNIGHT_ENEMIES = {
  balderSword: { label:'バルデル騎士 / 貫通直剣', family:'balder', equipment:'バルデルの貫通直剣 + バルデルの盾', hp:129, defense:105, ar:185, poise:26, souls:160, weapon:'sword', shield:true, scale:1.12,
    regions:[region('parish','城下不死教区',129,160),region('sens','センの古城',380,500)],
    appearance:'細身の黒鉄鎧、顔の開いた兜、赤褐色の擦り切れたマント。細長い直剣と縦長の盾。', image:'balder-knight-balder-side-sword.jpg' },
  balderRapier: { label:'バルデル騎士 / レイピア', family:'balder', equipment:'レイピア + バックラー', hp:151, defense:105, ar:160, poise:26, souls:200, weapon:'sword', shield:true, scale:1.12,
    regions:[region('parish','城下不死教区',151,200),region('sens','センの古城',380,500)],
    appearance:'バルデル鎧に細い刺突剣と小円盾。剣先を上げる待ちの構えを区別。', image:'balder-knight-rapier.jpg' },
  balderCrossbow: { label:'バルデル騎士 / クロスボウ', family:'balder', equipment:'ライトクロスボウ', hp:134, defense:105, ar:180, poise:26, souls:500, weapon:'sword', shield:false, ranged:true, scale:1.12,
    regions:[region('sens','センの古城',134,500)],
    appearance:'同じバルデル鎧で、盾を持たず木製の軽クロスボウを両腕で支持。', image:'balder-knight-crossbow.jpg' },
  heavyMace: { label:'ヘビーナイト / メイス', family:'heavy', equipment:'メイス + タワーシールド', hp:372, defense:165, ar:300, poise:100, souls:800, weapon:'mace', shield:true, scale:1.50, canRiposte:false,
    regions:[region('parish','城下不死教区',372,800),region('sens','センの古城',620,800)],
    appearance:'幅広い鋼鉄の鎧、大きな丸い肩当て、閉じた兜。フランジ付きメイスと全身を覆う塔盾。', image:'heavy-knight-sword.jpg', imageNote:'画像は大剣装備。鎧・盾を共通参照。メイス形状は装備ページも参照。' },
  heavyGreatsword: { label:'ヘビーナイト / 大剣', family:'heavy', equipment:'大剣 + タワーシールド', hp:686, defense:175, ar:340, poise:100, souls:1300, weapon:'greatsword', shield:true, scale:1.50, canRiposte:false,
    regions:[region('painted','エレーミアス絵画世界',686,1300)],
    appearance:'鋼鉄鎧とタワーシールドはメイス版と共通。幅広く長い両刃の大剣。', image:'heavy-knight-sword.jpg' },
  silverSword: { label:'シルバーナイト / 直剣', family:'silver', equipment:'シルバーナイトの直剣 + シルバーナイトの盾', hp:464, defense:155, ar:320, poise:60, souls:1000, weapon:'sword', shield:true, scale:1.22,
    regions:[region('anor','アノール・ロンド',464,1000)],
    appearance:'縦長の無表情な兜と上へ伸びる二本の角。銀色の山形胸甲、鎖帷子、装飾盾。', image:'silver-knight-sword.jpg' },
  silverSpear: { label:'シルバーナイト / 槍', family:'silver', equipment:'シルバーナイトの槍 + シルバーナイトの盾', hp:464, defense:155, ar:350, poise:60, souls:1000, weapon:'spear', shield:true, scale:1.22,
    regions:[region('anor','アノール・ロンド',464,1000)],
    appearance:'銀騎士鎧に長い黒色の柄と翼状の穂先を持つ槍。装飾盾を併用。', image:'silver-knight-spear.jpg' },
  silverGreatbow: { label:'シルバーナイト / 大弓', family:'silver', equipment:'ドラゴン狩りの大弓 / 近接時は直剣と盾', hp:464, defense:155, ar:380, poise:60, souls:1300, weapon:'sword', shield:false, ranged:true, scale:1.22,
    regions:[region('anor','アノール・ロンド',464,1300)],
    appearance:'銀騎士鎧に巨大な装飾弓と槍ほどの大矢。接近時に直剣と盾へ切替。', image:'silver-knight-greatbow.jpg' },
};
const move=(label,ar,motion,windup,active,recovery,range,lunge,staminaDamage,note,extra={})=>({
  label,ar,motion,windup,active,recovery,range,lunge,staminaDamage,note,
  duration:windup+active+recovery,poise:30,cost:0,combo:0,kind:'knight',damageType:motion==='thrust'?'thrust':'normal',
  powerSource:'estimate',unparryable:false,unguardable:false,continuous:true,...extra,
});
function combo(label,ar,motion,count,gap,windup,active,recovery,range,lunge,staminaDamage,note,extra={}) {
  const sequence=[];
  for(let i=0;i<count;i++){
    const previous=sequence[i-1];
    const start=previous?Math.max(i*gap,previous.start+previous.windup+previous.active+previous.recovery):0;
    sequence.push({start,windup:i?gap*.55:windup,active,recovery:i===count-1?recovery:.12,motion,combo:i%2,lunge});
  }
  const last=sequence.at(-1);
  return move(label,ar,motion,windup,active,recovery,range,lunge,staminaDamage,note,{
    sequence,duration:last.start+last.windup+last.active+last.recovery,...extra,
  });
}
const balderSword={
  thrust:move('突き / 単発',185,'thrust',.54,.18,.56,2.05,.36,62,'上体を前に乗せ、細い剣をまっすぐ伸ばす。'),
  doubleThrust:combo('突きコンボ / 2回',185,'thrust',2,.68,.54,.18,.64,2.05,.30,62,'同じ直線上へ二段。各段に独立した接触判定。'),
  heavySlash:move('両手持ちの大振り斬り',235,'slash',1.0,.28,.86,2.25,.35,90,'盾を腕の外へ下げ、左手を柄に添えて大きく振りかぶる。',{twoHanded:true,poise:45}),
  doubleSlash:combo('連続斬り / 2回',155,'slash',2,.62,.50,.23,.64,2.0,.24,48,'横斬りを左右へ交互に二回。'),
  tripleSlash:combo('連続斬り / 3回',155,'slash',3,.62,.50,.23,.78,2.0,.24,48,'腰の回転から三段。最後の振り終わりに隙。'),
  bash:move('盾バッシュ',70,'shieldBash',.48,.20,.65,1.05,.28,155,'盾面を前へ押し出す。低威力・高スタミナ削り。',{damageType:'strike',poise:45}),
};
const balderRapier={
  quickThrust:move('高速突き / 単発',150,'thrust',.26,.13,.38,1.98,.28,45,'細いレイピアを短い予備動作から突き出す。'),
  doubleThrust:combo('高速突き / 2回',150,'thrust',2,.42,.26,.13,.50,1.98,.24,45,'肘を引き、短い間隔で二段突き。'),
  parryStance:move('パリィ構え',0,'parryStance',.32,1.70,.40,0,0,0,'剣先を高くし、小円盾を前に置く。正面の近接攻撃を待ち、弾いた時だけリポスト。',{parryStance:true,parryOpen:.32,parryClose:2.02,unparryable:true}),
  riposte:move('反撃リポスト',390,'thrust',.42,.16,.90,1.95,.42,100,'パリィ成功後のみ発動する高威力の刺突。',{counterOnly:true,unparryable:true,unguardable:true,poise:100}),
};
function heavyMoves(great=false){const add=great?45:0,r=great?2.8:2.2,w=great?.16:0;return {
  swing:move('横振り / 単発',300+add,'slash',.92+w,.30,.88,r,.33,110,'重い武器を腰のひねりで横へ振る。'),
  doubleSwing:combo('横振り / 2回',300+add,'slash',2,1.04+w,.92+w,.30,1.0,r,.27,110,'大きな弧を二回。振り終わりに重い立て直し。'),
  slam:move(great?'大剣の縦振り':'メイス叩きつけ',404+add,'overhead',1.32+w,.30,1.12,r,.35,145,'頭上まで振りかぶり、膝と腰を沈めて真下へ叩く。',{powerSource:great?'estimate':'user-guide',poise:85,knockback:.55}),
  bash:move('タワーシールドバッシュ',378+add,'shieldBash',.78+w,.24,.96,1.35,.42,200,'大きな塔盾を体ごと押し出す。強いガード削り。',{powerSource:great?'estimate':'user-guide',damageType:'strike',poise:90,knockback:.65}),
  charge:move('踏み込みチャージ',350+add,great?'overhead':'slash',1.14+w,.28,1.05,r,.65,130,'いったん溜め、重い足取りで前方へ踏み込む。',{approach:1.6,poise:75}),
};}
const silverSword={
  thrust:move('直線突き',320,'thrust',.62,.20,.80,2.25,.40,85,'上体を前に乗せて突き、剣をゆっくり引く。'),
  rightSlash:move('右振り / 横斬り',330,'slash',.68,.27,.90,2.22,.30,80,'盾側から右腕側へ横一閃。追撃せず長い後隙。',{combo:0}),
  runningSlash:move('ランニングスラッシュ',370,'overhead',1.04,.26,.94,2.28,.50,95,'走り込み、剣を背後へ上げて縦に振り下ろす。',{approach:2.4,poise:55}),
  tripleSlash:combo('3連コンボ',360,'slash',3,.58,.44,.22,.94,2.18,.24,58,'比較的速い三段斬り。最終段を512に設定。',{powerSource:'user-guide',powers:[360,420,512]}),
  bash:move('盾バッシュ',272,'shieldBash',.50,.20,.68,1.12,.28,165,'盾を前へ打ち出す。',{powerSource:'user-guide',damageType:'strike',poise:55}),
  bashThrust:combo('盾バッシュ → 短い突き',272,'shieldBash',2,.74,.50,.20,.72,1.18,.25,150,'盾打ちの後に短い刺突。',{
    sequence:[{start:0,windup:.50,active:.20,recovery:.18,motion:'shieldBash',range:1.12,lunge:.25,ar:272,powerSource:'user-guide'},
      {start:.88,windup:.32,active:.18,recovery:.72,motion:'thrust',range:2.08,lunge:.28,ar:260,staminaDamage:65,powerSource:'estimate'}],duration:2.10,powers:[272,260],powerSource:'mixed'}),
  shieldPierce:move('スローウィンドアップ突き / 盾貫通',390,'thrust',1.42,.22,.98,2.50,.52,100,'盾を剣の上へ持ち上げてから突く。正面ガードを貫通。',{shieldLift:true,unguardable:true,approach:.32}),
};
const silverSpear={
  lunge:move('突進突き',400,'thrust',.94,.24,.90,3.55,.65,100,'長い槍を構え、大きく前へ踏み込む。',{approach:1.75,poise:50}),
  triplePoke:combo('3連突き',440,'thrust',3,.64,.52,.18,.92,3.50,.22,85,'向きを固定し、同じ線へ三段突き。追尾は予備動作の初期だけ。',{powerSource:'user-guide'}),
  spin:move('回転斬り',350,'slash',.76,.35,.82,3.2,.20,95,'長柄を大きく横へ払い、腰を回す。',{spin:true}),
  spinThrust:move('回転斬り → 突き',350,'slash',.76,.35,.82,3.2,.20,95,'横払いの後に正面の突きを追加。',{
    sequence:[{start:0,windup:.76,active:.35,recovery:.20,motion:'slash',lunge:.20,spin:true},
      {start:1.31,windup:.35,active:.20,recovery:.90,motion:'thrust',lunge:.35,ar:380}],duration:2.76,powers:[350,380]}),
  slowSpin:move('溜め回転斬り',390,'slash',1.28,.37,1.02,3.3,.25,110,'より長く溜める横払い。追撃を付けない。',{spin:true}),
  shieldPierce:move('盾上からの特殊突き / 盾貫通',420,'thrust',1.50,.22,1.0,3.60,.50,110,'槍と盾を上げてから直線へ伸ばす。ガードを貫通。',{shieldLift:true,unguardable:true}),
  bash:move('盾バッシュ',272,'shieldBash',.50,.20,.72,1.12,.28,165,'直剣版と同じ盾打ち。槍は体の外へ避ける。',{powerSource:'user-guide',damageType:'strike',poise:55}),
};
export const KNIGHT_ATTACKS={
  balderSword,balderRapier,
  balderCrossbow:{shot:move('ボルト射撃',180,'crossbow',.88,.10,1.05,18,0,70,'両腕で照準を定めてボルトを射出し、装填に戻る。',{projectile:'bolt',projectileSpeed:13,unparryable:true}),
    switchMelee:move('近接武器へ持ち替え',0,'switch',.40,0,.48,0,0,0,'接近時の持ち替えは今回の補完実装。資料には射手として記載。',{switchToMelee:true,unparryable:true}),...balderSword},
  heavyMace:heavyMoves(),heavyGreatsword:heavyMoves(true),silverSword,silverSpear,
  silverGreatbow:{greatShot:move('ドラゴン狩りの大矢射撃',380,'greatbow',1.50,.10,1.20,22,0,155,'大弓を引き絞り、槍ほどの矢を放つ。ガードしても後退。',{powerSource:'user-guide',projectile:'greatArrow',projectileSpeed:11,knockback:1.15,guardKnockback:.80,unparryable:true,poise:80}),
    switchMelee:move('直剣と盾へ持ち替え',0,'switch',.42,0,.48,0,0,0,'近接距離で大弓をしまい、直剣と盾で戦闘へ移る。',{switchToMelee:true,unparryable:true}),...silverSword},
};
export function knightAttack(type,id){
  const source=KNIGHT_ATTACKS[type]?.[id];if(!source)throw new RangeError(`Unknown knight attack: ${type}/${id}`);
  const data={...source,attackId:id,hit:new Set(),swung:false};
  if(source.sequence)data.windows=source.sequence.map((s,i)=>({...source,...s,ar:s.ar??source.powers?.[i]??source.ar,poseStart:s.start,windup:s.start+s.windup,hit:new Set(),swung:false}));
  return data;
}
export const knightRegion=(type,id)=>KNIGHT_ENEMIES[type]?.regions.find(r=>r.id===id)||KNIGHT_ENEMIES[type]?.regions[0];
