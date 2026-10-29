import {EquipmentLab} from './ui/equipment-lab.js';
import {validateCatalog} from './combat/equipment-validation.js';
import {reportEquipmentError,equipmentDiagnostics} from './ui/equipment-diagnostics.js';
import {SHIELDS} from './data/weapons.js';
import { WAVE_DIFFICULTIES } from './data/waves.js';
import './style.css';
import { Input } from './core/input.js';
import { CombatWorld, WAVE_COUNTS } from './combat/world.js';
import { installParryRiposteAssist } from './patches/parry-riposte-assist.js';
import { installPatch2 } from './patches/Patch2.js';
import { Scene } from './render/scene.js';
import { Sound } from './audio/sound.js';
import { HUD } from './ui/hud.js';
import { WEAPONS, rollClass } from './data/combat.js';
import { DebugPanel } from './ui/debug.js';
import { QASetup } from './ui/qa.js';
import { BlackKnightTest } from './ui/black-knight-test.js';
import { KnightPreview } from './ui/knight-preview.js';
import { confirmTitle } from './ui/title-input.js';
import { menuDirection, moveMenuFocus, keyboardMenuInput } from './ui/menu-input.js';
import { WeaponUpgradeMenu } from './ui/weapon-upgrade-menu.js';
import { weaponAttack, weaponPoise } from './data/weapon-upgrades.js';
import { Progression } from './core/progression.js';
import { ProgressionMenu } from './ui/progression-menu.js';
import { equipmentStats } from './data/equipment.js';

const $=id=>document.getElementById(id);
const settings={weapon:'sword',shield:'kite',load:35,encounter:'soldier',ring:'none',parryGauge:true};
try{Object.assign(settings,JSON.parse(localStorage.getItem('ember-settings')||'{}'));if(!WEAPONS[settings.weapon])settings.weapon='sword';}catch{}
settings.parryGauge=settings.parryGauge!==false;
let progressStorage;try{progressStorage=localStorage;}catch{}
try{validateCatalog();}catch(error){reportEquipmentError(error);throw error;}
const progression=new Progression(progressStorage,settings);
let mode='title',dialog=null,last=performance.now(),accumulator=0,visualClock=0,resultAt=Infinity,navAt=0,returnToPause=false;
let gameMode='normal',waveDifficulty='easy';
const waveButtons=[...document.querySelectorAll('[data-wave-difficulty]')];
let pendingEdges={pressed:{},released:{}};
let world;try{world=new CombatWorld({...settings,progression});}catch(error){reportEquipmentError(error);throw error;}
const input=new Input(),sound=new Sound(),hud=new HUD(settings);
const removeParryRiposteAssist=installParryRiposteAssist(world);
const debug=new DebugPanel();
input.bindCombatMouse($('game'),()=>mode==='play'&&!dialog);
addEventListener('error',event=>{if(reportEquipmentError(event.error,world))event.preventDefault();});
let scene;
try{scene=new Scene($('game'));scene.bind(world);hud.reset(world);}catch(error){if(reportEquipmentError(error,world))throw error;$('error').hidden=false;$('error').textContent='3D描画を開始できませんでした。WebGL 2が利用できるブラウザで開いてください。 '+error.message;throw error;}
$('shield-select').replaceChildren(...Object.entries(SHIELDS).map(([id,s])=>new Option(s.label,id)));
for(const [key,w] of Object.entries(WEAPONS)){const option=document.createElement('option');option.value=key;option.textContent=w.label+' / '+w.en;$('weapon-select').append(option);}
function syncSettings(){for(const [id,key] of [['weapon-select','weapon'],['shield-select','shield'],['encounter-select','encounter']])$(id).value=settings[key];updateWeaponStats();$('title-weapon').textContent=WEAPONS[settings.weapon].en;const stats=equipmentStats(progression.stats(),progression.data.armor,progression.data.ring);$('title-load').textContent=({light:'LIGHT ROLL',medium:'MEDIUM ROLL',heavy:'HEAVY ROLL'})[rollClass(stats.load)]||'OVERBURDENED';$('title-level').textContent=progression.level;$('title-souls').textContent=progression.data.souls.toLocaleString();}
function updateWeaponStats(){const w=WEAPONS[$('weapon-select').value];$('stat-ar').textContent=weaponAttack($('weapon-select').value,progression.data.weaponLevels[$('weapon-select').value]);$('stat-poise').textContent=weaponPoise($('weapon-select').value,progression.data.weaponLevels[$('weapon-select').value]);$('stat-cost').textContent=w.cost;}
function syncGaugeSetting(){for(const radio of document.querySelectorAll('input[name="parry-gauge"]'))radio.checked=(radio.value==='on')===settings.parryGauge;}
syncSettings();syncGaugeSetting();$('weapon-select').onchange=updateWeaponStats;
for(const radio of document.querySelectorAll('input[name="parry-gauge"]'))radio.addEventListener('change',()=>{settings.parryGauge=radio.value==='on';try{localStorage.setItem('ember-settings',JSON.stringify(settings));}catch{}});
const qa=new QASetup(world,scene,hud,debug,start,input);
const blackTest=new BlackKnightTest(world,scene,hud,input,debug,start);
const enemyPreview=new KnightPreview(world,scene,hud,input,(type,region)=>{settings.knightVariant=type;settings.knightRegion=region;gameMode='knight';debug.setEnabled(false);start();},home);
const equipmentLab=new EquipmentLab(world,()=>{gameMode='normal';start();});
syncSettings();
const progressionMenu=new ProgressionMenu(progression,()=>{syncSettings();world.reset({...settings,progression});scene.bind(world);hud.reset(world);});
const weaponUpgradeMenu=new WeaponUpgradeMenu(progression,()=>{syncSettings();world.reset({...settings,progression});scene.bind(world);hud.reset(world);});
$('weapon-upgrade-button').onclick=()=>{$('weapon-upgrade-message').textContent='';weaponUpgradeMenu.refresh();openDialog('weapon-upgrade-dialog');};
function dialogElements(){return [...dialog.querySelectorAll('select,button:not(.close-dialog),button.text-button')].filter(el=>!el.disabled&&el.getClientRects().length);}
function closeDialog(){if(dialog){dialog.close();dialog=null;}document.body.classList.remove('modal');if(mode==='title')$('start-button').focus({preventScroll:true});input.clear();if(world)world.attackHolds={};navAt=visualClock+.3;}
function openDialog(id){closeDialog();dialog=$(id);dialog.showModal();document.body.classList.add('modal');dialogElements()[0]?.focus();}
function start(){closeDialog();world.reset({...settings,progression,mode:gameMode,waveDifficulty});scene.bind(world);hud.reset(world);blackTest.reset();enemyPreview.reset();mode='play';resultAt=Infinity;document.body.classList.add('playing');$('title-screen').hidden=true;$('hud').hidden=false;$('result').hidden=true;input.clear();sound.unlock().catch(()=>{});accumulator=0;pendingEdges={pressed:{},released:{}};}
function home(){gameMode='normal';closeDialog();mode='title';enemyPreview.close();document.body.classList.remove('playing');$('title-screen').hidden=false;$('hud').hidden=true;$('result').hidden=true;$('black-knight-panel').hidden=true;world.reset({...settings,progression});scene.bind(world);hud.reset(world);syncSettings();syncGaugeSetting();$('start-button').focus({preventScroll:true});}
function pause(){if(mode!=='play'||world.finished)return;mode='pause';openDialog('pause-dialog');}
function resume(){closeDialog();mode='play';accumulator=0;}
function apply(){settings.weapon=$('weapon-select').value;settings.shield=$('shield-select').value;settings.encounter=$('encounter-select').value;try{localStorage.setItem('ember-settings',JSON.stringify(settings));}catch{}syncSettings();gameMode='normal';start();}
function result(){if(world.knightCatalogMode)enemyPreview.close();const victory=world.outcome==='victory';world.restoreAfterBattle();mode='result';$('result').hidden=false;$('retry-button').focus();$('result').classList.toggle('victory',victory);$('result-en').textContent=victory?'VICTORY ACHIEVED':'YOU DIED';$('result-jp').textContent=`${victory?`${world.waveMode?`${WAVE_DIFFICULTIES[world.waveDifficulty].label} · 全${WAVE_COUNTS.length}ウェーブクリア · `:''}${world.kills}体の敵を撃破`:'心が折れぬ限り、再び。'} · 獲得 ${world.souls.toLocaleString()} / 所持 ${world.totalSouls.toLocaleString()} SOULS`;$('result-restored').textContent='HP・持久力 全回復 / エスト瓶・消耗品 全補充';syncSettings();}
$('start-button').onclick=()=>{gameMode='normal';start();};for(const button of waveButtons)button.onclick=()=>{waveDifficulty=button.dataset.waveDifficulty;gameMode='wave';start();};$('apply-loadout').onclick=apply;$('loadout-button').onclick=()=>{syncSettings();openDialog('loadout-dialog');};
installPatch2({world,waveButtons});
$('delete-save-button').onclick=()=>{ $('delete-save-error').hidden=true;openDialog('delete-save-dialog');dialog.querySelector('.text-button').focus();};
$('confirm-delete-save').onclick=()=>{try{localStorage.removeItem('ember-progress');localStorage.removeItem('ember-settings');location.reload();}catch{$('delete-save-error').hidden=false;}};
$('progression-button').onclick=()=>{progressionMenu.open();openDialog('progression-dialog');};
$('test-mode-button').onclick=()=>{debug.setEnabled(true);gameMode='normal';start();};
$('black-knight-button').onclick=()=>{debug.setEnabled(true);gameMode='blackKnight';start();};
$('controls-button').onclick=()=>{returnToPause=false;openDialog('controls-dialog');};
for(const button of document.querySelectorAll('.close-dialog'))button.onclick=()=>{closeDialog();if(returnToPause){returnToPause=false;openDialog('pause-dialog');}};
for(const d of document.querySelectorAll('dialog'))d.addEventListener('cancel',e=>{e.preventDefault();if(mode==='pause')resume();else closeDialog();});
$('pause-button').onclick=pause;$('resume-button').onclick=resume;$('restart-button').onclick=start;$('retry-button').onclick=start;$('result-home').onclick=home;$('pause-home').onclick=home;
$('pause-controls').onclick=()=>{returnToPause=true;openDialog('controls-dialog');};
$('sound-button').onclick=()=>{sound.unlock().catch(()=>{});sound.setMute(!sound.muted);$('sound-button').setAttribute('aria-pressed',String(sound.muted));$('sound-button').textContent=sound.muted?'♩':'♪';};
$('fullscreen-button').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});else document.documentElement.requestFullscreen?.().catch(()=>{});};
addEventListener('blur',()=>{if(mode==='play')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='play')pause();});
function backFromMenu(){
  if(dialog){
    if(returnToPause){returnToPause=false;openDialog('pause-dialog');}
    else if(mode==='pause')resume();
    else closeDialog();
  }else if(mode==='result')home();
}
addEventListener('keydown',event=>{
  if(!dialog&&mode==='play'&&world.knightCatalogMode&&event.code==='Escape'){event.preventDefault();event.stopImmediatePropagation();pause();return;}
  if(!dialog&&mode!=='title'&&mode!=='result')return;
  const elements=dialog?dialogElements()
    :mode==='result'?[$('retry-button'),$('result-home')]
    :[$('start-button'),...waveButtons,$('progression-button'),$('delete-save-button'),$('weapon-upgrade-button'),$('loadout-button'),$('controls-button'),$('parry-gauge-on'),$('parry-gauge-off'),$('test-mode-button'),$('black-knight-button'),equipmentLab.button,...enemyPreview.buttons,$('sound-button'),$('fullscreen-button')];
  if(keyboardMenuInput(event,elements,document.activeElement,backFromMenu)){
    input.device='keyboard';document.body.classList.remove('gamepad-input');
  }
},true);
function dialogInput(frame){
  if(frame.pressed.dodge||frame.pressed.menu){backFromMenu();return;}
  if(frame.pressed.confirm){if(document.activeElement?.tagName==='SELECT'){const elements=dialogElements();elements[(elements.indexOf(document.activeElement)+1)%elements.length]?.focus();}else document.activeElement?.click();return;}
  if(!input.pad||visualClock<navAt)return;
  const {x:horizontal,y:vertical}=menuDirection(input.pad,input.dpad);
  const active=document.activeElement;
  if(horizontal&&active?.tagName==='SELECT'){active.selectedIndex=(active.selectedIndex+Math.sign(horizontal)+active.options.length)%active.options.length;active.dispatchEvent(new Event('change'));navAt=visualClock+.22;}
  else if(vertical||horizontal){moveMenuFocus(dialogElements(),active,vertical||horizontal);navAt=visualClock+.22;}
}
function loop(now){
  requestAnimationFrame(loop);const elapsed=(now-last)/1000,dt=Math.min(elapsed,.1);last=now;visualClock+=dt;const frame=input.poll();
  debug.input(input.drainHistory(),world);
  document.body.classList.toggle('gamepad-input',input.device==='gamepad');
  const status=$('pad-status');status.classList.toggle('off',!input.pad);status.innerHTML=input.pad?'<i></i> CONTROLLER CONNECTED':'<i></i> CONNECT A CONTROLLER';
  if(dialog)dialogInput(frame);
  else if(mode==='title'){
    const titleButtons=[$('start-button'),...waveButtons,$('progression-button'),$('delete-save-button'),$('weapon-upgrade-button'),$('loadout-button'),$('controls-button'),$('parry-gauge-on'),$('parry-gauge-off'),$('test-mode-button'),$('black-knight-button'),equipmentLab.button,...enemyPreview.buttons];
    if(input.pad&&visualClock>navAt){const direction=menuDirection(input.pad,input.dpad);const step=direction.y||direction.x;if(step){moveMenuFocus(titleButtons,document.activeElement,step);navAt=visualClock+.25;}}
    if(frame.pressed.confirm){confirmTitle(input.device,document.activeElement,titleButtons,start);}else if(frame.pressed.menu)start();else if(frame.pressed.help)openDialog('controls-dialog');
  }
  else if(mode==='result'){
    const buttons=[$('retry-button'),$('result-home')];
    if(input.pad&&visualClock>navAt){const direction=menuDirection(input.pad,input.dpad);const step=direction.y||direction.x;if(step){moveMenuFocus(buttons,document.activeElement,step);navAt=visualClock+.25;}}
    if(frame.pressed.confirm){if(buttons.includes(document.activeElement))document.activeElement.click();else start();}else if(frame.pressed.dodge)home();
  }
  else if(mode==='play'&&world.enemyDrill?.mode==='preview'){
    if(frame.pressed.menu)pause();else if(frame.pressed.dodge)home();else enemyPreview.navigate(frame,input,visualClock);
  }
  else if(mode==='play'){
    if(frame.pressed.menu)pause();else if(frame.pressed.help){mode='pause';returnToPause=true;openDialog('controls-dialog');}
    if(mode==='play'){
      accumulator+=Math.min(elapsed,.5)*(world.timeScale||1);let first=true;for(const edge of ['pressed','released'])for(const [key,value] of Object.entries(frame[edge]))if(value)pendingEdges[edge][key]=true;
      while(accumulator>=1/120){const consumed=world.step(1/120,first?{...frame,...pendingEdges}:{...frame,pressed:{},released:{}},scene.yaw);accumulator-=1/120;if(first&&consumed!==false){pendingEdges={pressed:{},released:{}};first=false;}}
      const events=world.drainEvents();for(const e of events){scene.event(e);sound.play(e);hud.event(e,world,scene);debug.event(e,world);if(['hit','block','parry','guardbreak'].includes(e.type))input.rumble(e.type==='parry'?.8:e.critical?.7:.25,e.type==='parry'?180:85);if(e.type==='victory'||e.type==='defeat')resultAt=world.clock+1.8;}
      if(world.clock>=resultAt)result();sound.update(world.player,world.clock);
    }
  }
  if(mode==='play'){blackTest.update(dt);enemyPreview.update(dt);}
  equipmentLab.update();
  progressionMenu.update(visualClock);
  scene.update(dt,mode==='title'?visualClock:world.clock,frame,mode==='title');if(mode!=='title')hud.update(dt,world,scene,mode==='play');debug.update(frame,world);
}
$('start-button').focus({preventScroll:true});
requestAnimationFrame(loop);
// Development-only inspection point; production bundles omit it.
if(import.meta.env.DEV)window.__ember={equipmentLab,equipmentDiagnostics,world,scene,input,sound,hud,start,home,blackTest,enemyPreview,progression,progressionMenu,removeParryRiposteAssist,get mode(){return mode;},settings};
