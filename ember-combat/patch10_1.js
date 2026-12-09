import { strike } from './npc/combat.js';
import veilMeasurer from './npc/veil-measurer/npc.js';
import copperVanguard from './npc/copper-vanguard/npc.js';
import pikeNovice from './npc/pike-novice/npc.js';
import { createNpcCombatant, updateNpcAI } from './npc/runtime.js';
import { NPC_TEAM_BATTLE_MODE } from './npc_team_battle/battle.js';
import { ARENA_HALF_EXTENT } from './src/combat/ground-motion.js';
import { clamp, distance, facing, forward } from './src/core/math.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { createSummoningEffects } from './src/render/summoning-effects.js';
import { createSummonerUI } from './src/ui/summoner-ui.js';

export const SUMMONER_BOSS_MODE = 'summonerBoss';
const SUMMON_CAST_STATE = 'summonerCast';
const CAST_WINDUP_SECONDS = 0.62;
const CAST_RECOVERY_SECONDS = 0.42;
const SUMMON_LIFETIME_SECONDS = 25;
const SUMMON_CORPSE_SECONDS = 1.45;
const PLAYER_SUMMON_STAMINA_COST = 34;
const BOSS_SUMMON_STAMINA_COST = 22;
const PLAYER_SUMMON_COOLDOWN_SECONDS = 4.2;
const BOSS_SUMMON_COOLDOWNS_BY_PHASE = [7, 4.8];
const BOSS_HP = 420;
const PREFERRED_SUMMON_CLEARANCE = 1.05;

const bossProfile = {
  ...veilMeasurer,
  name: '盟約のサモナー',
  height: 2.15,
  palette: { ...veilMeasurer.palette, cloth: 0x4d2b62, trim: 0xc5a2d1, metal: 0x493b59 },
  combat: { ...veilMeasurer.combat, ar: 121, speed: 3, attackPause: 0.73 }
};
const manualSummonProfiles = [copperVanguard, pikeNovice];
const castMotion = strike('cast', {
  id: SUMMON_CAST_STATE, windup: CAST_WINDUP_SECONDS, active: 0.1, recovery: CAST_RECOVERY_SECONDS - 0.1
});
const summonComboSessions = new WeakMap();

function livingSummonsOf(world, caster) {
  return world.enemies.filter(enemy => enemy.summonOwner === caster && enemy.hp > 0);
}

export function summonPosition(world, caster, target) {
  const aimAngle = target ? facing(caster, target) : caster.angle;
  const arenaCoordinateLimit = ARENA_HALF_EXTENT - 0.8;
  const searchStartAngle = aimAngle + 0.75 + (caster.summonsCast ?? 0) * 2.4;
  const livingActors = [world.player, ...world.enemies].filter(actor => actor.hp > 0);
  let bestAvailablePosition = null;
  let bestClearance = -1;
  for (const radius of [2.1, 3.6, 5.1, 6.6]) {
    for (let angleIndex = 0; angleIndex < 8; angleIndex++) {
      const direction = forward(searchStartAngle + angleIndex * Math.PI / 4);
      const x = clamp(caster.x + direction.x * radius, -arenaCoordinateLimit, arenaCoordinateLimit);
      const z = clamp(caster.z + direction.z * radius, -arenaCoordinateLimit, arenaCoordinateLimit);
      const y = world.ground(x, z);
      if (!Number.isFinite(y)) continue;
      const groundPosition = { x, y, z };
      let clearance = Infinity;
      for (const actor of livingActors) clearance = Math.min(clearance, distance(actor, groundPosition));
      const position = { ...groundPosition, angle: target ? facing(groundPosition, target) : aimAngle };
      if (clearance >= PREFERRED_SUMMON_CLEARANCE) return position;
      if (clearance > bestClearance) {
        bestClearance = clearance;
        bestAvailablePosition = position;
      }
    }
  }
  return bestAvailablePosition;
}

function startSummonCast(world, caster) {
  if (world.finished || !world.available(caster) || caster.player && world.comboState?.session) return false;
  if (world.clock < caster.summonReadyAt) {
    if (caster.player) world.say('再召喚の準備中');
    return false;
  }
  const target = caster.player ? world.lock || world.attackTarget(caster) : world.attackTarget(caster);
  const position = summonPosition(world, caster, target);
  if (!position) {
    if (caster.player) world.say('召喚できる場所がありません');
    return false;
  }
  if (!world.spend(caster, caster.player ? PLAYER_SUMMON_STAMINA_COST : BOSS_SUMMON_STAMINA_COST)) {
    if (caster.player) world.say('召喚にはスタミナが必要');
    return false;
  }
  const cooldownSeconds = caster.player
    ? PLAYER_SUMMON_COOLDOWN_SECONDS
    : BOSS_SUMMON_COOLDOWNS_BY_PHASE[Number(caster.hp <= caster.maxHp / 2)];
  caster.summonReadyAt = world.clock + cooldownSeconds;
  caster.angle = facing(caster, position);
  caster.speed = 0;
  world.setState(caster, SUMMON_CAST_STATE, CAST_WINDUP_SECONDS + CAST_RECOVERY_SECONDS, { position, npcAnimation: castMotion });
  world.emit('summonCast', caster, { position });
  return true;
}

export function spawnSummon(world, caster, baseProfile, position, { bonuses = {}, combo = false } = {}) {
  const allied = caster.player;
  const factionPalette = allied ? { cloth: 0x226d67, trim: 0x9fe4ca } : { cloth: 0x63294c, trim: 0xe8a9cf };
  const maxHp = Math.round((allied ? 98 : 68) * (1 + (bonuses.healthBonus ?? 0)));
  const title = combo ? baseProfile.name : baseProfile === copperVanguard ? '衛士' : '槍兵';
  const profile = {
    ...baseProfile,
    name: `${allied ? '味方' : '敵'}の召喚兵・${title}`,
    palette: { ...baseProfile.palette, ...factionPalette },
    combat: {
      ...baseProfile.combat,
      hp: maxHp,
      ar: (allied ? 85 : 101) * (1 + (bonuses.damageBonus ?? 0)),
      speed: baseProfile.combat.speed * (1 + (bonuses.speedBonus ?? 0)),
      poise: Math.round(baseProfile.combat.poise * (1 + (bonuses.poiseBonus ?? 0))),
      attackPause: 0.66
    }
  };
  const spirit = createNpcCombatant(world, profile, {
    ...position,
    brain: 0.19,
    faction: allied ? 'player' : 'enemy',
    summonOwner: caster,
    summonBornAt: world.clock,
    summonExpiresAt: world.clock + SUMMON_LIFETIME_SECONDS + (bonuses.lifetimeBonus ?? 0),
    soulReward: 0
  });
  if (combo && world.comboState.session) summonComboSessions.set(spirit, world.comboState.session);
  caster.summonsCast = (caster.summonsCast ?? 0) + 1;
  world.enemies.push(spirit);
  world.emit('summon', caster, { summonId: spirit.id, npcId: baseProfile.id, combo });
}

function dismissSummon(world, spirit) {
  spirit.hp = 0;
  spirit.speed = 0;
  world.setState(spirit, 'dead', 1.2);
  world.emit('death', spirit);
  if (world.lock === spirit) world.lock = null;
}

function removeExpiredSummonCorpses(world, scene, hud) {
  const expiredCorpses = world.enemies.filter(enemy =>
    enemy.summonOwner && enemy.state === 'dead' && enemy.time > SUMMON_CORPSE_SECONDS
  );
  if (!expiredCorpses.length) return;
  const expiredCorpseSet = new Set(expiredCorpses);
  world.enemies = world.enemies.filter(enemy => !expiredCorpseSet.has(enemy));
  if (scene) {
    scene.rigs = scene.rigs.filter(rig => {
      if (!expiredCorpseSet.has(rig.actor)) return true;
      rig.root.removeFromParent();
      rig.dispose();
      return false;
    });
  }
  for (const enemy of expiredCorpses) {
    hud?.enemyEls.get(enemy.id)?.remove();
    hud?.enemyEls.delete(enemy.id);
  }
}

export function installPatch10_1(app, doc = globalThis.document) {
  if (app.patch10_1) return app.patch10_1;
  const { world, scene, hud } = app;
  const removeMethodLayers = [];
  let boss = null;
  const startBoss = () => app.startMode(SUMMONER_BOSS_MODE);
  const ui = doc ? createSummonerUI(doc, app, startBoss, { staminaCost: PLAYER_SUMMON_STAMINA_COST }) : null;
  const effects = scene?.scene ? createSummoningEffects(scene.scene) : null;

  const addMethodLayer = (target, method, override) => {
    removeMethodLayers.push(installMethodLayer(target, method, next => function (...args) {
      return override.call(this, next.bind(this), ...args);
    }));
  };

  addMethodLayer(world, 'reset', function (next, options = this.options) {
    boss = null;
    effects?.clear();
    const result = next(options);
    if (options.mode !== NPC_TEAM_BATTLE_MODE && (ui?.selected ?? options.playerMode === 'summoner') && !this.player.witchPlayer) {
      Object.assign(this.player, { summonerPlayer: true, summonReadyAt: 0, summonsCast: 0 });
    }
    if (options.mode === SUMMONER_BOSS_MODE) {
      boss = createNpcCombatant(this, bossProfile, {
        x: 0,
        z: -2.25,
        angle: facing({ x: 0, z: -2.25 }, this.player),
        brain: 2.2,
        hp: BOSS_HP,
        maxHp: BOSS_HP,
        poise: 32,
        maxPoise: 32,
        soulReward: 1100,
        summonerBoss: true,
        summonReadyAt: 0.9,
        summonsCast: 0
      });
      this.enemies = [boss];
    }
    return result;
  });

  addMethodLayer(world, 'controls', function (next, input, ...args) {
    if (this.player.summonerPlayer && input?.pressed?.summon) startSummonCast(this, this.player);
    return next(input, ...args);
  });

  addMethodLayer(world, 'ai', function (next, combatant, deltaTime) {
    if (combatant !== boss && !combatant.summonOwner) return next(combatant, deltaTime);
    const originatingComboSession = summonComboSessions.get(combatant);
    if (originatingComboSession && originatingComboSession !== this.comboState.session) summonComboSessions.delete(combatant);
    if (this.aiFrozen || originatingComboSession && originatingComboSession === this.comboState.session) {
      combatant.speed = 0;
      return;
    }
    if (combatant === boss && this.clock >= boss.summonReadyAt &&
        !this.riposteState.active?.yielding.has(boss) && startSummonCast(this, boss)) return;
    return updateNpcAI(this, combatant, this.attackTarget(combatant), deltaTime);
  });

  addMethodLayer(world, 'updateActor', function (next, combatant, deltaTime) {
    const result = next(combatant, deltaTime);
    if (!this.finished && combatant.state === SUMMON_CAST_STATE &&
        !combatant.data.spawned && combatant.time >= CAST_WINDUP_SECONDS) {
      combatant.data.spawned = true;
      const summonProfile = manualSummonProfiles[combatant.summonsCast % manualSummonProfiles.length];
      spawnSummon(this, combatant, summonProfile, combatant.data.position);
    }
    if (combatant.summonOwner && combatant.hp > 0 && this.clock >= combatant.summonExpiresAt) {
      dismissSummon(this, combatant);
    }
    return result;
  });

  addMethodLayer(world, 'kill', function (next, combatant, ...args) {
    if (combatant.state === 'dead') return;
    if (combatant === boss || combatant === this.player) {
      for (const spirit of livingSummonsOf(this, combatant)) dismissSummon(this, spirit);
    }
    return next(combatant, ...args);
  });

  addMethodLayer(world, 'step', function (next, ...args) {
    const result = next(...args);
    if (boss || this.player.summonerPlayer) removeExpiredSummonCorpses(this, scene, hud);
    return result;
  });

  if (ui) {
    function refreshSummonerHud(next, ...args) {
      const result = next(...args);
      ui.update(world, boss);
      return result;
    }
    addMethodLayer(hud, 'reset', refreshSummonerHud);
    addMethodLayer(hud, 'update', refreshSummonerHud);
    addMethodLayer(hud, 'syncEnemies', function (next, currentWorld) {
      const result = next(currentWorld);
      for (const enemy of currentWorld.enemies) {
        if (enemy === boss) this.enemyEls.get(enemy.id)?.classList.add('summoner-boss-label');
        if (enemy.summonOwner?.player) this.enemyEls.get(enemy.id)?.classList.add('summoner-friendly');
      }
      return result;
    });
    addMethodLayer(app.witchPlayer, 'refreshGuide', function (next, ...args) {
      const result = next(...args);
      ui.refreshGuide(app.mode === 'title' ? ui.selected : world.player.summonerPlayer);
      return result;
    });
  }
  if (effects) addMethodLayer(scene, 'update', function (next, ...args) {
    if (app.mode === 'title') effects.clear();
    else effects.update(world, boss);
    return next(...args);
  });

  const api = {
    startBoss,
    get boss() { return boss; },
    uninstall() {
      if (app.patch10_1 !== api) return;
      delete app.patch10_1;
      for (const remove of removeMethodLayers.reverse()) remove();
      ui?.dispose();
      effects?.dispose();
      if ((boss || world.player.summonerPlayer) && app.mode !== 'title') app.home();
    }
  };
  app.patch10_1 = api;
  return api;
}
