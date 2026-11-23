import { COMBO_BUTTONS } from '../data/combo.js';

export const SIMULATION_HZ = 120;
export const SIMULATION_STEP_SECONDS = 1 / SIMULATION_HZ;
const MAX_FRAME_ELAPSED_SECONDS = 0.5;
const emptyInputEdges = () => ({
  pressed: {},
  released: {},
  attackPressCounts: {}
});

export class FixedStepSimulation {
  constructor() {
    this.reset();
  }
  reset({
    clearPendingInput = true
  } = {}) {
    this.accumulatorSeconds = 0;
    if (clearPendingInput) {
      this.pendingInputEdges = emptyInputEdges();
    }
  }
  rememberInputEdges(inputFrame) {
    for (const edge of ['pressed', 'released']) {
      for (const [action, active] of Object.entries(inputFrame[edge] || {})) {
        if (active) {
          this.pendingInputEdges[edge][action] = true;
        }
      }
    }
    const counts = this.pendingInputEdges.attackPressCounts;
    for (const button of COMBO_BUTTONS) {
      const count = inputFrame.attackPressCounts?.[button] ?? Number(Boolean(inputFrame.pressed?.[button]));
      if (count) counts[button] = (counts[button] ?? 0) + count;
    }
  }
  advance(elapsedSeconds, inputFrame, timeScale, consumeStep) {
    this.accumulatorSeconds += Math.min(elapsedSeconds, MAX_FRAME_ELAPSED_SECONDS) * timeScale;
    this.rememberInputEdges(inputFrame);
    let inputConsumed = false;
    let steps = 0;
    while (this.accumulatorSeconds >= SIMULATION_STEP_SECONDS) {
      const edges = inputConsumed ? emptyInputEdges() : this.pendingInputEdges;
      const consumed = consumeStep(SIMULATION_STEP_SECONDS, {
        ...inputFrame,
        ...edges
      });
      this.accumulatorSeconds -= SIMULATION_STEP_SECONDS;
      steps++;
      if (!inputConsumed && consumed !== false) {
        this.pendingInputEdges = emptyInputEdges();
        inputConsumed = true;
      }
    }
    return steps;
  }
}
