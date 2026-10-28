const BUTTONS = { 0: 'confirm', 1: 'dodge', 2: 'heal', 3: 'stance', 4: 'guard', 5: 'light', 6: 'parry', 7: 'heavy', 8: 'help', 9: 'menu', 11: 'lock', 12: 'armorNext', 13: 'itemNext', 14: 'shieldNext', 15: 'weaponNext' };
// Raw PlayStation/HORIPAD HID order is square, cross, circle, triangle.
const RAW_PS_BUTTONS = {...BUTTONS, 0:'heal', 1:'confirm', 2:'dodge'};
const rawPlayStation = pad => pad.mapping !== 'standard' && (/HORIPAD|Sony|DualShock|DualSense|Wireless Controller|054c/i.test(pad.id) || Number.isFinite(pad.axes[9]));
const KEYS = { Enter: 'confirm', Space: 'dodge', KeyE: 'heal', KeyF: 'stance', KeyQ: 'guard', KeyJ: 'light', KeyR: 'parry', KeyK: 'heavy', Tab: 'lock', Escape: 'menu', KeyH: 'help', Digit1: 'light', Digit2: 'heavy', KeyV:'itemNext',KeyC:'itemPrev',KeyZ:'shieldNext' };
const keyAction=code=>KEYS[code]||(['KeyW','KeyA','KeyS','KeyD'].includes(code)?'move':code.startsWith('Arrow')?'camera':'unmapped');
// Windows raw HID pads expose the POV hat on axis 9 instead of buttons 12–15.
// Decode like Chromium's DpadFromAxis; zero is also used for startup/no data.
export function readDpad(pad) {
  if(pad.mapping!=='standard' && Number.isFinite(pad.axes[9])) {
    const v=pad.axes[9];
    return {up:v!==0&&((v>=-1&&v<-.7)||(v>=.95&&v<=1)),
      right:v>=-.75&&v<-.1,down:v!==0&&v>=-.2&&v<.45,left:v>=.4&&v<=1};
  }
  const down=i=>!!(pad.buttons[i]?.pressed||pad.buttons[i]?.value>.4);
  return {up:down(12),down:down(13),left:down(14),right:down(15)};
}
export class Input {
  constructor() {
    this.keys = new Set(); this.held = {}; this.pressed = {}; this.released = {}; this.previous = {}; this.device = 'keyboard'; this.pad = null; this.label = ''; this.enabled = true; this.queuedPressed={}; this.queuedReleased={};this.history=[];this.padButtons=[];this.padAxes=[];this.axisAt=0;
    addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; if (KEYS[e.code] || ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault(); this.keys.add(e.code); if (!e.repeat) {this.device = 'keyboard';if(KEYS[e.code])this.queuedPressed[KEYS[e.code]]=true;this.rememberMove();if(['light','heavy'].includes(KEYS[e.code]))this.actionMove=this.keyMove();this.record('KEY',e.code,'DOWN',keyAction(e.code));} });
    addEventListener('keyup', e => {this.rememberMove();this.keys.delete(e.code);if(KEYS[e.code])this.queuedReleased[KEYS[e.code]]=true;if(KEYS[e.code]==='dodge'&&performance.now()-(this.moveAt||0)<100)this.dodgeMove=this.lastMove;this.record('KEY',e.code,'UP',keyAction(e.code));});
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
  }
  clear() {
    // Keep the last physical button state across menus. Clearing edge queues must
    // not turn a held confirm/cancel/menu button into a fresh press next frame.
    this.mouseLight=false; this.keys.clear(); this.held = {}; this.pressed = {}; this.released = {};this.queuedPressed={};this.queuedReleased={};this.actionMove=null;this.dodgeMove=null;this.lastMove=null;this.moveAt=0;this.testLatch='none'; }
  bindCombatMouse(target, isPlaying) {
    target.addEventListener('mousedown', e => {
      if(e.button!==0 || !isPlaying() || this.mouseLight)return;
      e.preventDefault();this.mouseLight=true;this.device='keyboard';
      this.queuedPressed.light=true;this.rememberMove();this.actionMove=this.keyMove();
      this.record('MOUSE','LEFT','DOWN','light');
    });
    addEventListener('mouseup', e => {
      if(e.button!==0 || !this.mouseLight)return;
      this.mouseLight=false;this.queuedReleased.light=true;
      this.record('MOUSE','LEFT','UP','light');
    });
  }
  setTestLatch(value){this.testLatch=value;this.record('TEST','INPUT HOLD','SET',value);}
  keyMove(){return{x:(this.keys.has('KeyD')?1:0)-(this.keys.has('KeyA')?1:0),y:(this.keys.has('KeyS')?1:0)-(this.keys.has('KeyW')?1:0)};}
  rememberMove(){const move=this.keyMove();if(move.x||move.y){this.lastMove=move;this.moveAt=performance.now();}}
  record(source,key,edge,action=''){this.history.push({at:performance.now(),source,key,edge,action});if(this.history.length>250)this.history.shift();}
  drainHistory(){return this.history.splice(0);}
  poll() {
    const pads = navigator.getGamepads?.() || [];
    const connected = Array.from(pads).filter(p => p?.connected);
    const active = p => p.buttons.some(button => button.pressed || button.value > .4)
      || p.axes.some((axis,i) => i!==9 && Math.abs(axis)<=1 && Math.abs(axis)>.25)
      || Object.values(readDpad(p)).some(Boolean);
    // Prefer the controller being used over an idle or virtual controller.
    const previousPad = this.pad;
    this.pad = connected.find(p => active(p) && p.mapping === 'standard')
      || connected.find(active)
      || connected.find(p => p.index === previousPad?.index && p.id === previousPad?.id)
      || connected.find(p => p.mapping === 'standard') || connected[0];
    if (this.pad && previousPad && (this.pad.index !== previousPad.index || this.pad.id !== previousPad.id)) {
      this.previous = {}; this.padButtons = []; this.padAxes = [];
    }
    const cur = {}; for (const [key, name] of Object.entries(KEYS)) if (this.keys.has(key)) cur[name] = true;
    if(this.mouseLight)cur.light=true;
    let mx = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let my = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
    let cx = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    let cy = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
    if(this.testLatch==='forward'||this.testLatch==='dash'){my=-1;if(this.testLatch==='dash')cur.dodge=true;}
    if(this.testLatch==='guard')cur.guard=true;
    this.dpad={up:false,down:false,left:false,right:false};
    if (this.pad) {
      this.dpad=readDpad(this.pad);
      this.label = this.pad.id;
      const buttonMap=rawPlayStation(this.pad)?RAW_PS_BUTTONS:BUTTONS;
      const names=['×','B / ○','X / □','Y / △','LB / L1','RB / R1','LT / L2','RT / R2','VIEW','MENU','L3','R3','D↑','D↓','D←','D→'];
      if(rawPlayStation(this.pad))names.splice(0,4,'□','×','○','△');
      this.pad.buttons.forEach((button,i)=>{const down=button.pressed||button.value>.4;if(down!==!!this.padButtons[i])this.record('PAD',names[i]||`B${i}`,down?'DOWN':'UP',buttonMap[i]||'navigation');this.padButtons[i]=down;});
      const quant=this.pad.axes.slice(0,4).map(v=>Math.abs(v)<.18?0:Math.round(v*4)/4);
      if(quant.some((v,i)=>v!==(this.padAxes[i]||0))&&performance.now()>this.axisAt){this.record('PAD','STICKS','AXIS',`L ${quant.slice(0,2).join(', ')} · R ${quant.slice(2).join(', ')}`);this.padAxes=quant;this.axisAt=performance.now()+120;}
      const dead = x => Math.abs(x || 0) < .18 ? 0 : Math.sign(x) * (Math.abs(x) - .18) / .82;
      const ax = dead(this.pad.axes[0]), ay = dead(this.pad.axes[1]);
      if (Math.hypot(ax, ay) > .05) { mx = ax; my = ay; this.device = 'gamepad'; }
      if (Math.abs(dead(this.pad.axes[2])) + Math.abs(dead(this.pad.axes[3])) > .05) this.device = 'gamepad';
      cx += dead(this.pad.axes[2]); cy += dead(this.pad.axes[3]);
      for (const [b, name] of Object.entries(buttonMap)) if (+b<12 && (this.pad.buttons[b]?.pressed || this.pad.buttons[b]?.value > .4)) { cur[name] = true; this.device = 'gamepad'; }
      for(const [direction,action] of [['up','armorNext'],['down','itemNext'],['left','shieldNext'],['right','weaponNext']]) {
        const down=this.dpad[direction];
        if(down){cur[action]=true;this.device='gamepad';}
        if(down!==!!this.previous[action])this.record('PAD',`D-${direction}`,down?'DOWN':'UP',action);
      }
    } else {if(this.padButtons.some(Boolean))this.record('PAD','DISCONNECTED','—');this.padButtons=[];this.padAxes=[];}
    const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    this.pressed = {}; this.released = {};
    for (const name of new Set([...Object.values(KEYS), ...Object.values(BUTTONS), 'armorNext'])) {
      this.pressed[name] = this.queuedPressed[name] || (!!cur[name] && !this.previous[name]);
      this.released[name] = this.queuedReleased[name] || (!cur[name] && !!this.previous[name]);
    }
    this.held = cur; this.previous = {...cur};this.queuedPressed={};this.queuedReleased={};
    const special={actionMove:this.actionMove,dodgeMove:this.dodgeMove};this.actionMove=null;this.dodgeMove=null;
    return { move: {x: mx, y: my}, camera: {x: cx, y: cy}, held: cur, pressed: this.pressed, released: this.released,...special };
  }
  rumble(strength = .3, ms = 100) { this.pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * .6 }).catch(() => {}); }
}
