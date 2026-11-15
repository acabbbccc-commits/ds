export function createContinuousCombo({ radius = 5, enabled = true } = {}) {
  return {
    enabled,
    next(completed, world, reason) {
      if (!this.enabled || reason !== 'complete' || world.finished || world.player.hp <= 0 ||
        completed.player !== world.player || completed.sequence.length >= 5 || !completed.hits ||
        completed.results.length !== completed.sequence.length + 1 || completed.results.some(result => result !== true)) return null;
      const distance = enemy => Math.hypot(enemy.x - world.player.x, enemy.z - world.player.z);
      const target = world.enemies.filter(enemy => enemy.hp > 0 && enemy.state !== 'dead' &&
        enemy.canRiposte !== false && distance(enemy) <= radius).sort((a, b) => distance(a) - distance(b))[0];
      return target ? { target, segments: completed.sequence.length + 1, inputSeconds: 1.5 } : null;
    }
  };
}
