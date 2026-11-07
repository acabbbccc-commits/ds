import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { incomingParryCue } from '../src/combat/parry-timing.js';
import { PARRY } from '../src/data/combat.js';
const dt=1/120;
const frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
function fixture(witch=false){
  const w=new CombatWorld();w.aiFrozen=true;
  Object.assign(w.player,{x:0,z:0,angle:0,witchPlayer:witch,hasShield:!witch});
  Object.assign(w.enemies[0],{x:0,z:1.5,angle:Math.PI});
  w.startAttack(w.enemies[0],'light');return w;
}
test('barehand witch receives exactly the normal gauge timing and every orange input parries',()=>{
  const normal=fixture(),witch=fixture(true),orange=[];
  for(let i=0;i<100;i++){
    const a=incomingParryCue(normal),b=incomingParryCue(witch);
    assert.deepEqual(b&&{...b,id:0},a&&{...a,id:0});
    if(b?.phase==='ready')orange.push(i);
    normal.step(dt,frame,0);witch.step(dt,frame,0);
  }
  assert.ok(orange.length>0);
  for(const tick of orange){
    const w=fixture(true);
    for(let i=0;i<tick;i++)w.step(dt,frame,0);
    w.step(dt,{...frame,pressed:{parry:true}},0);
    assert.equal(w.player.duration,PARRY.duration);
    for(let i=0;i<120;i++)w.step(dt,frame,0);
    assert.ok(w.events.some(e=>e.type==='parry'));
    assert.equal(w.player.hp,w.player.maxHp);assert.equal(w.player.hasShield,false);
  }
});
test('normal shield restrictions stay intact; witch parry uses the ordinary action buffer',()=>{
  const normal=fixture();normal.player.hasShield=false;
  assert.equal(normal.startParry(normal.player),false);assert.equal(incomingParryCue(normal),null);
  const w=fixture(true);w.setState(w.player,'stagger',0.1);
  w.step(dt,{...frame,pressed:{parry:true}},0);
  assert.equal(w.buffer.action,'parry');
  for(let i=0;i<18;i++)w.step(dt,frame,0);
  assert.equal(w.player.state,'parry');assert.equal(w.player.hasShield,false);
});
