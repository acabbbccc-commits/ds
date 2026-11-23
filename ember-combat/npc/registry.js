import harborWarden from './harbor-warden/npc.js';
import roadDeserter from './road-deserter/npc.js';
import bellCaretaker from './bell-caretaker/npc.js';
import ivoryProctor from './ivory-proctor/npc.js';
import copperVanguard from './copper-vanguard/npc.js';
import alleyPeddler from './alley-peddler/npc.js';
import drainSmuggler from './drain-smuggler/npc.js';
import gildedCollector from './gilded-collector/npc.js';
import oathArbiter from './oath-arbiter/npc.js';
import anvilForeman from './anvil-foreman/npc.js';
import barrelSentinel from './barrel-sentinel/npc.js';
import ridgeCartographer from './ridge-cartographer/npc.js';
import cobaltApprentice from './cobalt-apprentice/npc.js';
import kilnHerbalist from './kiln-herbalist/npc.js';
import saltCaravaner from './salt-caravaner/npc.js';
import ashWeaver from './ash-weaver/npc.js';
import gateMercenary from './gate-mercenary/npc.js';
import veilMeasurer from './veil-measurer/npc.js';
import basaltRetainer from './basalt-retainer/npc.js';
import reedShadow from './reed-shadow/npc.js';
import boneTinsmith from './bone-tinsmith/npc.js';
import bridgeHustler from './bridge-hustler/npc.js';
import paleReliquary from './pale-reliquary/npc.js';
import pikeNovice from './pike-novice/npc.js';
import cairnBearer from './cairn-bearer/npc.js';
import glassGardener from './glass-gardener/npc.js';
import dawnRegent from './dawn-regent/npc.js';
import orbitalPriest from './orbital-priest/npc.js';
import eventideChevalier from './eventide-chevalier/npc.js';
import foundryTitan from './foundry-titan/npc.js';
import floodgateSealer from './floodgate-sealer/npc.js';
import ironcellArtificer from './ironcell-artificer/npc.js';
import frostOrnith from './frost-ornith/npc.js';

export const NPCS = Object.freeze([
  harborWarden,
  roadDeserter,
  bellCaretaker,
  ivoryProctor,
  copperVanguard,
  alleyPeddler,
  drainSmuggler,
  gildedCollector,
  oathArbiter,
  anvilForeman,
  barrelSentinel,
  ridgeCartographer,
  cobaltApprentice,
  kilnHerbalist,
  saltCaravaner,
  ashWeaver,
  gateMercenary,
  veilMeasurer,
  basaltRetainer,
  reedShadow,
  boneTinsmith,
  bridgeHustler,
  paleReliquary,
  pikeNovice,
  cairnBearer,
  glassGardener,
  dawnRegent,
  orbitalPriest,
  eventideChevalier,
  foundryTitan,
  floodgateSealer,
  ironcellArtificer,
  frostOrnith,
]);

export const NPC_STATUS = Object.freeze(Object.fromEntries(NPCS.map(npc => {
  const { hp, ar, speed, attackPause, souls, stamina, poise, shield } = npc.combat;
  return [npc.id, Object.freeze({
    id: npc.id, name: npc.name, maxHp: hp, attackPower: ar, moveSpeed: speed, attackPause,
    maxStamina: stamina, maxPoise: poise, soulReward: souls, shield, loadout: npc.loadout,
    specialActions: npc.specialActions,
  })];
})));
