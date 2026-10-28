import { WAVE_DIFFICULTIES } from '../data/waves.js';
import { WEAPONS, SHIELDS, ENEMIES, ITEMS, rollClass } from '../data/combat.js';
import { WAVE_COUNTS } from '../combat/world.js';
import { ParryGauge } from './parry-gauge.js';
import { updateItemIcon } from './item-icons.js';
import { updateWeaponIcon } from './weapon-icons.js';
import { updateShieldIcon } from './shield-icons.js';
import { updateArmorIcon } from './armor-icons.js';
import { ARMOR_SETS } from '../data/equipment.js';
const $=id=>document.getElementById(id);
export class HUD {
  constructor(options={}){this.parryGauge=new ParryGauge($('parry-gauge'),options);this.hpTrail=1;this.stTrail=1;this.lastHP=1;this.lastST=1;this.hpDelay=0;this.stDelay=0;this.flash=0;this.numbers=[];this.enemyEls=new Map();}
  reset(world){this.parryGauge.hide();this.hpTrail=1;this.stTrail=1;this.flash=0;this.lastHP=1;this.lastST=1;this.numbers=[];$('damage-numbers').replaceChildren();$('enemy-labels').replaceChildren();this.enemyEls.clear();this.syncEnemies(world);this.updateWave(world);}
  syncEnemies(world){for(const a of world.enemies){if(this.enemyEls.has(a.id))continue;const el=document.createElement('div');el.className='enemy-health';const name=document.createElement('span');name.textContent=ENEMIES[a.type].label;const bar=document.createElement('i');el.append(name,bar);$('enemy-labels').append(el);this.enemyEls.set(a.id,el);}}
  updateWave(world){$('wave-status').hidden=!world.waveMode;$('wave-status').textContent=world.waveMode?`${WAVE_DIFFICULTIES[world.waveDifficulty].label} · WAVE ${world.wave} / ${WAVE_COUNTS.length} · 残り ${world.live().length}体`:'';}
  event(e,world,scene){if(e.type==='hit'){const a=[world.player,...world.enemies].find(a=>a.id===e.id);if(a){const el=document.createElement('span');el.className='damage-number'+(e.critical?' critical':'');el.textContent=e.damage;$('damage-numbers').append(el);this.numbers.push({el,actor:a,t:0});}if(e.id===world.player.id)this.flash=.65;}}
  update(dt,world,scene,active=true){
    this.syncEnemies(world);this.updateWave(world);
    const preview=world.knightDrill?.mode==='preview'||world.enemyDrill?.mode==='preview';
    this.parryGauge.update(world,active&&!preview);
    const p=world.player,hp=p.hp/p.maxHp,st=Math.max(0,p.stamina/p.maxStamina);
    updateArmorIcon($('armor-icon'),p.armorSet);
    if($('armor-name'))$('armor-name').textContent=ARMOR_SETS[p.armorSet].label+' · 十字↑で切替';
    if(hp<this.lastHP)this.hpDelay=.5;if(st<this.lastST)this.stDelay=.5;
    this.hpDelay-=dt;this.stDelay-=dt;
    if(this.hpDelay<=0)this.hpTrail+= (hp-this.hpTrail)*Math.min(1,dt*3);if(this.stDelay<=0)this.stTrail+=(st-this.stTrail)*Math.min(1,dt*5);
    if(hp>this.hpTrail)this.hpTrail=hp;if(st>this.stTrail)this.stTrail=st;
    $('hp-fill').style.transform=`scaleX(${hp})`;$('hp-trail').style.transform=`scaleX(${this.hpTrail})`;
    $('stamina-fill').style.transform=`scaleX(${st})`;$('stamina-trail').style.transform=`scaleX(${this.stTrail})`;
    $('stamina-fill').parentElement.classList.toggle('low',st<.2);this.lastHP=hp;this.lastST=st;
    $('hp-number').textContent=`${Math.ceil(p.hp)} / ${p.maxHp}`;$('stance-label').textContent=p.twoHand?'両手持ち':'片手持ち';
    updateWeaponIcon($('weapon-icon'),p.weapon);updateShieldIcon($('shield-icon'),p.shield);$('shield-name').textContent=SHIELDS[p.shield].label+' · 十字← / Zで切替';$('weapon-name').textContent=WEAPONS[p.weapon].label+(p.weaponLevels?' Lv.'+p.weaponLevels[p.weapon]:'');$('roll-label').textContent=`${({light:'軽量',medium:'中量',heavy:'重量'})[rollClass(p.load)]||'重量過多'}装備 · ${p.load}%`;
    $('shield-slot').style.opacity=p.twoHand?.35:1;const item=ITEMS[world.itemIndex];updateItemIcon($('consumable-icon'),item);$('flasks').textContent=item.id==='estus'?world.flasks:world.itemCounts[item.id];$('flask-label').textContent=item.label+' · 十字↓ / Vで切替';$('souls').textContent=world.totalSouls.toLocaleString();
    $('stamina-buff').hidden=!(p.staminaBuff>0||p.ring==='chloranthy');
    const statuses=[['bleed',p.bleed,0],['poison',p.poisonBuild||0,p.poison||0],['toxic',p.toxicBuild||0,p.toxic||0]];for(const [id,build,active] of statuses){const el=$(`status-${id}`);el.hidden=build<.1&&active<=0;el.querySelector('i').style.width=`${active>0?100:build}%`;el.querySelector('span').textContent=({bleed:'出血',poison:'毒',toxic:'猛毒'})[id]+(active>0?' 発症中':' 蓄積');}
    $('combat-message').textContent=world.clock<world.messageUntil?world.message:'';
    this.flash=Math.max(0,this.flash-dt*2);$('damage-flash').style.opacity=this.flash+(hp<.2&&hp>0?.2+Math.sin(world.clock*7)*.1:0);
    for(const a of world.enemies){const el=this.enemyEls.get(a.id),rig=scene.rigs?.find(r=>r.actor===a),screen=scene.project(a,a.large?5.5:2.5);el.hidden=(preview||!screen.visible||a.hp<=0||Math.hypot(a.x-p.x,a.z-p.z)>11);el.style.left=`${screen.x}px`;el.style.top=`${screen.y}px`;el.querySelector('i').style.width=`${Math.max(0,a.hp/a.maxHp)*100}%`;}
    $('reticle').hidden=!world.lock||preview;if(world.lock){const screen=scene.project(world.lock);$('reticle').style.left=`${screen.x}px`;$('reticle').style.top=`${screen.y}px`;}
    for(let i=this.numbers.length-1;i>=0;i--){const n=this.numbers[i];n.t+=dt;const screen=scene.project(n.actor,2.35);n.el.style.left=`${screen.x}px`;n.el.style.top=`${screen.y-n.t*26}px`;n.el.style.opacity=Math.min(1,(1.3-n.t)*3);if(n.t>1.3){n.el.remove();this.numbers.splice(i,1);}}
  }
}
