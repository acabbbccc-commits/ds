function createTotals() {
  return { dealt: 0, effectiveDealt: 0, received: 0, effectiveReceived: 0, sources: new Map() };
}

function snapshot({ sources, ...totals }) {
  return {
    ...totals,
    rows: [...sources.values()].map(row => ({ ...row })).sort((a, b) => b.damage - a.damage)
  };
}

function addSource(totals, label, damage, effective) {
  let row = totals.sources.get(label);
  if (!row) {
    row = { label, hits: 0, damage: 0, effective: 0 };
    totals.sources.set(label, row);
  }
  row.hits++;
  row.damage += damage;
  row.effective += effective;
}

export class BattleDamage {
  #world;
  #run = createTotals();
  #wave = null;

  constructor(world) {
    this.#world = world;
  }

  startWave() {
    this.#wave = createTotals();
  }

  snapshotWave() {
    return this.#wave && snapshot(this.#wave);
  }

  clearWave() {
    const report = this.snapshotWave();
    this.#wave = null;
    return report;
  }

  snapshot() {
    return snapshot(this.#run);
  }

  record(attacker, target, amount, label, bonuses = [], availableHp = target.hp) {
    const world = this.#world;
    if (world.finished || world.npcTeamBattle || !Number.isFinite(amount) || amount <= 0) return;
    const received = target === world.player;
    if (!received && (target.faction === 'player' || attacker && !attacker.player && attacker.faction !== 'player')) return;

    const pendingComboDeath = world.comboState.session?.totals.get(target)?.lethal;
    const hp = pendingComboDeath ? 0 : Math.max(0, availableHp);
    const effective = Math.min(amount, hp);
    const totals = this.#wave ? [this.#run, this.#wave] : [this.#run];
    if (received) {
      for (const total of totals) {
        total.received += amount;
        total.effectiveReceived += effective;
      }
      return;
    }

    const base = Math.max(0, amount - bonuses.reduce((sum, bonus) => sum + bonus.damage, 0));
    for (const total of totals) {
      total.dealt += amount;
      total.effectiveDealt += effective;
      if (base > 0) addSource(total, label, base, Math.min(base, hp));
      let accounted = base;
      for (const bonus of bonuses) {
        const damage = Math.min(bonus.damage, amount - accounted);
        if (damage <= 0) continue;
        addSource(total, bonus.label, damage, Math.min(damage, Math.max(0, hp - accounted)));
        accounted += damage;
      }
    }
  }
}
