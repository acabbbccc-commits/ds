import {
  EquipmentError,
  EquipmentValidationError
} from '../combat/equipment-errors.js';
export const equipmentDiagnostics = [];
const reported = new Set();

export function reportEquipmentError(error, world) {
  if (!(error instanceof EquipmentError || error instanceof EquipmentValidationError)) {
    return false;
  }
  world?.stopForEquipmentError(error);
  if (reported.has(error.message)) {
    return true;
  }
  reported.add(error.message);
  const errors = error.errors || [error];
  equipmentDiagnostics.push(...errors.map(e => e.toJSON()));
  console.error('装備・技設定エラー', error);
  let panel = document.getElementById('equipment-error-panel');
  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'equipment-error-panel';
    panel.setAttribute('role', 'alert');
    document.body.append(panel);
  }
  panel.replaceChildren();
  const title = document.createElement('h2');
  title.textContent = '装備・技の設定を確認してください — 戦闘を停止しました';
  const detail = document.createElement('pre');
  detail.textContent = error.message;
  panel.append(title, detail);
  panel.hidden = false;
  return true;
}
