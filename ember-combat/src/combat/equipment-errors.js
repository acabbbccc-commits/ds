export class EquipmentError extends Error {
  constructor(code, details = {}) {
    const causes = {
      WEAPON_NOT_FOUND: '武器が未登録です',
      WEAPON_MOVESET_MISSING: '武器の技セットが未設定です',
      WEAPON_REQUIRED_MOVE_MISSING: '必須の持ち方・技参照が欠落しています',
      MOVE_NOT_FOUND: '技IDが未登録です',
      MOVE_MOTION_MISSING: '攻撃モーションIDが未設定です',
      MOTION_NOT_REGISTERED: 'モーション実装が未登録です',
      MOVE_NOT_ALLOWED_FOR_WEAPON: '現在の装備では許可されない技です',
      EQUIPMENT_NOT_FOUND: '装備が未登録です'
    };
    super(`[${ code }] ${ causes[code] || code }。\n使用者: ${ details.actor?.type ?? '初期化時・未確定' } (actorId: ${ details.actor?.id ?? '未確定' })\n装備: ${ details.weapon?.label ?? '未確定' } (weaponId: ${ details.weaponId ?? '未確定' })\n技: ${ details.move?.label ?? '未確定' } (moveId: ${ details.moveId ?? '未確定' })${ details.stage ? `、第${ details.stage }段` : '' }\n段階: ${ details.phase ?? '未確定' } / フィールド: ${ details.field ?? 'motionId' } / motionId: ${ details.motionId ?? '未設定' }\n修正: ${ details.source ?? details.move?.source ?? 'src/data/weapons.js / src/data/moves.js / MOTIONSレジストリ' } の該当定義を設定し、対応する関数を MOTIONS に登録してください。`);
    this.name = 'EquipmentError';
    this.code = code;
    this.details = {
      ...details,
      actor: details.actor ? {
        id: details.actor.id,
        type: details.actor.type
      } : undefined
    };
  }
  toJSON() {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      details: this.details
    };
  }
}

export class EquipmentValidationError extends AggregateError {
  constructor(errors) {
    super(errors, errors.map(e => e.message).join('\n\n'));
    this.name = 'EquipmentValidationError';
  }
}
