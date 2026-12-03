import slateSentinel from './slate-sentinel/boss.js';
import cinderForgemaster from './cinder-forgemaster/boss.js';
import saltLancer from './salt-lancer/boss.js';
import glassDuelist from './glass-duelist/boss.js';
import chalkBrawler from './chalk-brawler/boss.js';
import copperReaper from './copper-reaper/boss.js';
import cloisterPenitent from './cloister-penitent/boss.js';
import reedCutthroat from './reed-cutthroat/boss.js';
import amberCantor from './amber-cantor/boss.js';
import winterMarshal from './winter-marshal/boss.js';
import { signatureChoreography } from './signature-motions.js';
import { bossSpecialMoves } from './special-moves.js';

export const PATCH11_BOSSES = Object.freeze([
  slateSentinel,
  cinderForgemaster,
  saltLancer,
  glassDuelist,
  chalkBrawler,
  copperReaper,
  cloisterPenitent,
  reedCutthroat,
  amberCantor,
  winterMarshal,
].map(profile => Object.freeze({
  ...profile,
  signatures: Object.freeze([profile.signature, ...bossSpecialMoves[profile.id].map(move => move.definition)]),
  attackChoreography: signatureChoreography,
})));
