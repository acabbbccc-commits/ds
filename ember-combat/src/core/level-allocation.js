import {
  ATTRIBUTES,
  isProgressInteger,
  levelCost,
  levelForAttributes,
  statsForAttributes
} from '../data/progression.js';

export function quoteAttributeAllocation(currentAttributes, souls, plan) {
  const attributes = { ...currentAttributes };
  let points = 0;
  for (const [attributeName, definition] of Object.entries(ATTRIBUTES)) {
    const allocatedPoints = plan[attributeName];
    if (!isProgressInteger(allocatedPoints, definition.cap)) {
      return null;
    }
    const nextPoints = attributes[attributeName] + allocatedPoints;
    if (nextPoints > definition.cap) {
      return null;
    }
    attributes[attributeName] = nextPoints;
    points += allocatedPoints;
  }
  const currentLevel = levelForAttributes(currentAttributes);
  let cost = 0;
  for (let allocatedPoint = 0; allocatedPoint < points; allocatedPoint++) {
    cost += levelCost(currentLevel + allocatedPoint);
  }
  return {
    attributes,
    points,
    cost,
    level: currentLevel + points,
    stats: statsForAttributes(attributes),
    affordable: cost <= souls
  };
}
