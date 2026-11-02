import { createWitchModel } from '../boss.js';

export const WITCH2_MODEL = Object.freeze({
  id: 'witch2',
  name: '魔女2',
  base: 'selene',
  palette: Object.freeze({
    cloth: 0x521c2c,
    velvet: 0x921f42,
    gold: 0xc3d4df,
    skin: 0xe1c7cb,
    hair: 0x242438,
    magic: 0x63ffe2
  })
});

export function createWitch2Model({ THREE }) {
  const root = createWitchModel({ THREE, palette: WITCH2_MODEL.palette });
  root.name = WITCH2_MODEL.id;
  root.userData.modelId = WITCH2_MODEL.id;
  root.userData.displayName = WITCH2_MODEL.name;
  return root;
}
