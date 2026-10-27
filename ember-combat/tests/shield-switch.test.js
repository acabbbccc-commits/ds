import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CombatWorld} from '../src/combat/world.js';
const empty={pressed:{},held:{}};
const next={pressed:{shieldNext:true},held:{}};

test('shield switching works while guarding and two handed without resetting combat',()=>{
  const w=new CombatWorld(),p=w.player;
  p.hp=123;p.stamina=42;p.state='guard';p.guard=true;
  w.controls({...next,held:{guard:true}},0,0);
  assert.equal(p.shield,'cracked');assert.equal(p.guard,true);
  p.twoHand=true;w.controls(next,0,0);assert.equal(p.shield,'tower');assert.equal(p.twoHand,true);
  w.controls(next,0,0);assert.equal(p.shield,'kite');
  assert.equal(p.hp,123);assert.equal(p.stamina,42);assert.equal(p.weapon,'sword');
  assert.deepEqual(w.drainEvents().filter(e=>e.type==='shieldChanged').map(e=>e.shield),['cracked','tower','kite']);
});
test('shield changes wait for an action to finish, reset clears requests and dead players cannot switch',()=>{
  const w=new CombatWorld(),p=w.player;
  w.startAttack(p,'light');w.controls(next,0,0);assert.equal(p.shield,'kite');
  w.setState(p,'idle');w.controls(empty,0,0);assert.equal(p.shield,'cracked');
  w.startAttack(p,'light');w.controls(next,0,0);
  w.reset({shield:'tower'});w.controls(empty,0,0);assert.equal(w.player.shield,'tower');
  w.player.hp=0;w.controls(next,0,0);assert.equal(w.player.shield,'tower');assert.equal(w.pendingShieldSwitches,0);
});
