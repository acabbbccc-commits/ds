export const CHARACTER_MODELS = Object.freeze(['player', 'hollowSoldier', 'blackKnight', 'witch', 'witch2']);
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function validateScene(scene) {
  const fail = message => {
    throw new Error(`カットシーン ${ scene?.id || '(IDなし)' }: ${ message }`);
  };
  if (!scene || !nonempty(scene.id) || !/^[a-zA-Z0-9_-]+$/.test(scene.id)) {
    fail('idは英数字・ハイフン・アンダースコアで指定してください');
  }
  if (!nonempty(scene.title)) {
    fail('titleが必要です');
  }
  if (scene.environment !== 'courtyard') {
    fail('environmentはcourtyardを指定してください');
  }
  if (!vector(scene.camera?.position) || !vector(scene.camera?.target)) {
    fail('cameraのpositionとtargetに3つの数値が必要です');
  }
  if (!Number.isFinite(scene.camera.fov) || scene.camera.fov < 20 || scene.camera.fov > 80) {
    fail('camera.fovは20〜80で指定してください');
  }
  if (scene.camera.position.every((value, index) => value === scene.camera.target[index])) {
    fail('カメラの位置と注視点は別にしてください');
  }
  if (!scene.characters || Array.isArray(scene.characters) || typeof scene.characters !== 'object') {
    fail('charactersが必要です');
  }
  const cast = Object.entries(scene.characters);
  if (cast.length < 2) {
    fail('charactersに2人以上登録してください');
  }
  for (const [id, character] of cast) {
    if (!character || !nonempty(character.name)) {
      fail(`${ id }のnameが必要です`);
    }
    if (!CHARACTER_MODELS.includes(character.model)) {
      fail(`${ id }のmodelが未登録です`);
    }
    if (!vector(character.position)) {
      fail(`${ id }のpositionに3つの数値が必要です`);
    }
    if (!Object.hasOwn(scene.characters, character.lookAt) || character.lookAt === id) {
      fail(`${ id }のlookAtに別のキャラクタIDを指定してください`);
    }
  }
  if (!Array.isArray(scene.dialogue) || !scene.dialogue.length) {
    fail('dialogueに1台詞以上が必要です');
  }
  for (const [index, line] of scene.dialogue.entries()) {
    if (!line || !Object.hasOwn(scene.characters, line.speaker)) {
      fail(`dialogue[${ index }]のspeakerがcharactersにありません`);
    }
    if (!nonempty(line.text)) {
      fail(`dialogue[${ index }]のtextが空です`);
    }
  }
  for (const action of [...scene.dialogue.map(line => line.before), scene.ending].filter(Boolean)) {
    if (!Object.hasOwn(scene.characters, action.character) || !['exit', 'collapse', 'standWarp', 'collapseReplace'].includes(action.type)
      || !Number.isFinite(action.duration) || action.duration <= 0
      || (action.type === 'exit' && !vector(action.destination))) {
      fail('演出のcharacter・type・duration・destinationが不正です');
    }
    if (action.type === 'collapseReplace' && (!CHARACTER_MODELS.includes(action.model)
      || !nonempty(action.name) || !Number.isFinite(action.fallDuration) || action.fallDuration <= 0
      || !Number.isFinite(action.blackoutDuration) || action.blackoutDuration <= 0
      || action.duration <= action.fallDuration + action.blackoutDuration)) {
      fail('置換演出のmodel・name・fallDuration・blackoutDurationが不正です');
    }
  }
  return scene;
}

export class DialoguePlayer {
  constructor(scenes) {
    this.catalog = new Map();
    for (const scene of scenes) {
      validateScene(scene);
      if (this.catalog.has(scene.id)) {
        throw new Error(`カットシーンIDの重複: ${ scene.id }`);
      }
      this.catalog.set(scene.id, structuredClone(scene));
    }
    this.scene = null;
    this.index = 0;
  }
  get active() {
    return this.scene !== null;
  }
  get line() {
    return this.scene?.dialogue[this.index] ?? null;
  }
  get list() {
    return [...this.catalog.values()].map(({id, title, description}) => ({
      id,
      title,
      description
    }));
  }
  has(id) {
    return this.catalog.has(id);
  }
  start(id) {
    if (!this.has(id)) {
      throw new Error(`未登録のカットシーンID: ${ id }`);
    }
    if (this.active) {
      throw new Error('カットシーンは既に再生中です');
    }
    this.scene = structuredClone(this.catalog.get(id));
    this.index = 0;
    return this.line;
  }
  advance() {
    if (!this.active) {
      return false;
    }
    if (this.index + 1 < this.scene.dialogue.length) {
      this.index++;
      return false;
    }
    this.stop();
    return true;
  }
  stop() {
    this.scene = null;
    this.index = 0;
  }
}

export function validateBattleScenes(player, mapping) {
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) {
    throw new Error('戦闘後のシーン設定はオブジェクトで指定してください');
  }
  for (const [outcome, id] of Object.entries(mapping)) {
    if (!['victory', 'defeat'].includes(outcome)) {
      throw new Error(`未登録の戦闘結果: ${ outcome }`);
    }
    if (id !== null && !player.has(id)) {
      throw new Error(`戦闘後のカットシーンIDが未登録です: ${ id }`);
    }
  }
  return { ...mapping };
}
