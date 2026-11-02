import {
  KNIGHT_ENEMIES,
  KNIGHT_ATTACKS,
  KNIGHT_SOURCES
} from '../src/data/knights.js';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const grade = (score, match, gap, confidence = '中') => ({
  score,
  match,
  gap,
  confidence
});
const sword = {
  thrust: grade(60, '前傾する直線刺突と長めの戻し', '肘・肩・体重移動は共通突き。実測速度なし'),
  rightSlash: grade(35, '単発横斬りと追撃なし', '右腕が-X、盾が+Xなのに、切先は-X→+X。資料の盾側→右腕側と逆'),
  runningSlash: grade(55, '接近移動から縦振り', '足運び・剣を背後へ担ぐ姿勢が簡略。足の接地滑り未計測'),
  tripleSlash: grade(60, '三段の独立判定と最終後隙', '三段とも共通横斬り。原作の各段軌道・拍子は未計測'),
  bash: grade(60, '盾の押し出しと大きなST削り', '肘・体重移動・押し戻しの軌跡は近似'),
  bashThrust: grade(55, '盾打ちから短い刺突へ接続', '追撃の存在は依頼文による。Wiki本文でこの接続は未確認'),
  shieldPierce: grade(55, '長い溜め、盾上げ、ガード貫通', '盾が実際に剣の上を覆う相対位置と歩幅は未照合')
};
const grades = {
  balderSword: {
    thrust: grade(55, '前傾して剣先を前へ伸ばす', '共通突き姿勢。手首・剣の引き戻しは簡略'),
    doubleThrust: grade(60, '二段の直線突き', '段間に待機姿勢へ戻る。原作の連続した重心移動は未照合'),
    heavySlash: grade(55, '長い溜め、左手の柄への追従', '盾を背中へ移す仕様は資料で未確認。軌道も共通横斬り'),
    doubleSlash: grade(55, '左右二段と段別の判定', '横方向の共通軌道だけで、斜め斬りの差を未再現'),
    tripleSlash: grade(55, '三段と最後の後隙', '斜めの軌道や踏み替えを共通横斬りで代用'),
    bash: grade(60, '盾を前へ押す、低威力・高ST削り', '肩・足・盾の加速曲線は近似')
  },
  balderRapier: {
    quickThrust: grade(60, '短い溜めの単発突き', '専用フェンシング動作ではなく共通突きの短縮'),
    doubleThrust: grade(60, '短い間隔の二段刺突', '前腕の細かな伸縮と原作の拍子は未計測'),
    parryStance: grade(65, '剣先上げ、小盾、待ってから反撃', '構え中の小さな動き、剣と盾の細かな角度は未照合'),
    riposte: grade(45, 'パリィ成功時だけ高威力刺突', '専用の双方同期した致命動作ではなく共通突きで代用')
  },
  balderCrossbow: { shot: grade(45, '両腕支持・ボルト射出', '再装填は左腕の簡単な動きだけ。原作射撃の連続姿勢資料なし', '低') },
  heavyMace: {
    swing: grade(55, '腰をひねる遅い横振り', '小型騎士と同じ関節軌道。武器の慣性が弱い', '低'),
    doubleSwing: grade(55, '重い横振り二段', '反転時の身体の崩し・踏み替えが簡略', '低'),
    slam: grade(60, '頭上から振り下ろし、腰と膝を沈める', '着地の衝撃・メイス固有の追従は近似', '低'),
    bash: grade(60, '大盾と踏み込み、高ST削り', '盾の重量に応じた全身の押し込みは簡略', '低'),
    charge: grade(50, '溜め、前進、横振り', '資料はチャージの分類中心。重い歩幅と突進姿勢を確定できない', '低')
  },
  heavyGreatsword: {
    swing: grade(50, '長いリーチと遅い横振り', 'メイス版と関節軌道を共用。大剣固有の担ぎが不足', '低'),
    doubleSwing: grade(50, '大剣の二段横振り', '刀身の重量を受ける反転・足運びが専用化されていない', '低'),
    slam: grade(55, '長い刀身を頭上から振り下ろす', 'メイス版と共通の身体動作。専用姿勢は未照合', '低'),
    bash: grade(55, '大盾を押し出す', 'メイス版と同じ動き。装備差の姿勢を直接確認できていない', '低'),
    charge: grade(45, '前進から縦振り', '縦振りを選んだ根拠は実装上の補完。元の専用軌道は未確認', '低')
  },
  silverSword: sword,
  silverSpear: {
    lunge: grade(60, '長いリーチと大きな前進刺突', '槍の担ぎ・前足の接地は共通突きの拡張'),
    triplePoke: grade(60, '直線三段、追尾控えめ', '腕と槍の細かな戻し・段ごとの原作テンポは未計測'),
    spin: grade(45, '槍を横へ払う', '主に腰を回す実装。全身の旋回と足の踏み替えが不足'),
    spinThrust: grade(45, '横払いから刺突へ接続', '旋回の全身動作と、接続時の連続した槍の軌跡が弱い'),
    slowSpin: grade(50, '通常版より長い溜め、追撃なし', '通常の横払いと同じ関節軌道で、溜め以外の差が乏しい'),
    shieldPierce: grade(55, '盾上げと貫通刺突', '盾・柄・手の相対配置を実機の連続画像で未照合'),
    bash: grade(60, '盾押し出し、槍を外へ避ける', '長柄保持と踏み替えの細部は簡略')
  },
  silverGreatbow: {
    greatShot: grade(65, '弦を引く、右腕の引き、左腕支持、大矢と押し戻し', '引き絞る全身の捻りと放った後の反動は簡略'),
    switchMelee: grade(45, '近接時に弓から直剣と盾へ切替', '収納・抜刀を連続して見せず、途中時点で装備表示を切替'),
    ...Object.fromEntries(Object.entries(sword).map(([id, g]) => [
      id,
      {
        ...g,
        match: g.match + '（直剣版と同じ実装）'
      }
    ]))
  }
};
for (const id of Object.keys(KNIGHT_ATTACKS.balderCrossbow)) {
  if (id !== 'shot') {
    grades.balderCrossbow[id] = grade(null, '追加動作としては実装済み', 'クロスボウ版の持ち替えと近接攻撃を原典で確認できていない', '原典未確認');
  }
}
const revisions = {
  balderSword: {
    thrust: [60, '刺突時の手首・前膝・引き戻しを追加'],
    heavySlash: [60, '盾を背中へ移さず腕の外へ下げ、左手を柄へ添える'],
    doubleSlash: [60, '上下差のある斜め軌道と膝・腰の荷重移動を追加'],
    tripleSlash: [60, '段ごとの斜め軌道と足の荷重移動を追加']
  },
  balderRapier: { riposte: [60, '左手の捕捉、腰からの刺突、引き抜きと相手の被パリィ姿勢を追加'] },
  balderCrossbow: { shot: [60, '下げる・弦側へ手を戻す・装填・構え直す段階とボルト表示を追加'] },
  heavyMace: {
    swing: [60, '深い荷重移動と武器の振り終わりの身体の傾きを追加'],
    doubleSwing: [60, '段ごとの膝の荷重と腰の反転を追加'],
    charge: [60, '重い歩調と前傾・構え・打ち込みの区別を追加']
  },
  heavyGreatsword: {
    swing: [60, '大剣用の高い担ぎと肩・膝の荷重を追加'],
    doubleSwing: [60, '刀身の上下差と左右の荷重移動を追加'],
    slam: [60, '肩寄りの担ぎから全身を沈める縦振りへ変更'],
    bash: [60, '大剣を保持した肩の傾きと大盾押し出しの荷重を追加'],
    charge: [60, '前傾・重い踏み込み・肩からの縦振りを組み合わせた専用姿勢を追加']
  },
  silverSword: {
    rightSlash: [65, '盾側→右腕側へ修正し、見た目と判定の掃引を共通化'],
    runningSlash: [60, '走り込み中に剣を背後へ担いでから縦振りに移行'],
    bashThrust: [60, '盾を伸ばした後に姿勢を戻し、次の突きへ接続する全身姿勢を確認'],
    shieldPierce: [60, '剣を盾の下へ引き、盾を高く上げてから伸ばす構えを追加']
  },
  silverSpear: {
    spin: [60, '骨盤の一回転、左右の膝・足の踏み替え、共通の槍掃引を追加'],
    spinThrust: [60, '全身旋回の後、姿勢を戻して直線突きへ接続'],
    slowSpin: [60, '長い溜めから全身を回し、追撃せず戻す専用動作を追加'],
    shieldPierce: [60, '盾の下に柄を通す保持姿勢と前膝の荷重を追加']
  },
  silverGreatbow: {
    switchMelee: [60, '弓を手元から背へ運び、直剣を徐々に引き出す連続段階を追加'],
    rightSlash: [65, '直剣版と同じ方向・判定修正を継承'],
    runningSlash: [60, '直剣版の担ぎと走行姿勢を継承'],
    bashThrust: [60, '直剣版の盾打ちから突きへの荷重移動を継承'],
    shieldPierce: [60, '直剣版の盾上げ・剣の引き構えを継承']
  }
};
for (const [type, moves] of Object.entries(revisions)) {
  for (const [id, [score, improvement]] of Object.entries(moves)) {
    const old = grades[type][id];
    if (old.score === null || old.score >= 60) {
      throw new Error(`Unexpected revision ${ type }/${ id }`);
    }
    grades[type][id] = {
      ...old,
      beforeScore: old.score,
      beforeGap: old.gap,
      score,
      improvement,
      match: improvement,
      gap: '実機動画のフレーム・速度曲線は未照合。独自関節リグによる近似は残る'
    };
  }
}
const rows = [];
for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
  for (const [id, m] of Object.entries(moves)) {
    const g = grades[type]?.[id];
    if (!g) {
      throw new Error(`Missing grade ${ type }/${ id }`);
    }
    rows.push({
      type,
      id,
      enemy: KNIGHT_ENEMIES[type].label,
      attack: m.label,
      ...g,
      source: KNIGHT_SOURCES[KNIGHT_ENEMIES[type].family].url
    });
  }
}
if (rows.length !== 51) {
  throw new Error(`Expected 51 motions, got ${ rows.length }`);
}
const rated = rows.filter(r => r.score !== null);
const average = rated.reduce((s, r) => s + r.score, 0) / rated.length;
const lines = [
  '# 装備別騎士・全攻撃モーションの自己採点',
  '',
  '評価日: 2026-10-28。対象は今回追加した8装備の全51パターン。初回60点未満の27パターンを修正し、81姿勢の描画と動作・判定の自動検証を踏まえて再採点。既存の黒騎士は対象外。',
  '',
  `**採点可能44パターンの単純平均: ${ average.toFixed(1) } / 100点。原典未確認で採点不能: 7パターン。** 同じモーションを継承する装備も、依頼に合わせて別の行として掲載している。`,
  '',
  'この点数は主観的な再現度評価であり、原作との一致率（%）や映像類似度の測定結果ではない。共有モーションの継承も含む平均なので、独立した原作技の平均でもない。',
  '',
  '## 評価基準と証拠の限界',
  '',
  '- 攻撃の種類・方向・段数、武器と盾の姿勢、全身の重心移動、予備動作・連撃・後隙、固有の仕組みを見て5点刻みで総合評価。',
  '- 70点台: 主な見た目と流れまで資料で照合できる。50〜60点台: 特徴は成立するが関節動作・テンポは近似。30〜40点台: 方向違い、専用動作の欠落、補完部分が大きい。',
  '- 今回確認できる証拠はネットの攻撃記述、保存した外見画像、実装コード、既存のプレビュー画像・動作検証記録。各技の実機動画を全てフレーム単位で対照できていないため、高い再現度は実証できない。',
  '- 全動作の予備・有効・後隙の秒数、角度、歩幅、速度曲線については原作との実測比較なし。公式ガイド原本も未照合。攻撃力・HPの一致はモーションの採点に加点しない。',
  '- パリィの195入力ケース成功はゲーム内の整合性の証拠であり、原作モーションの再現度の証拠とは扱わない。',
  '- 根拠「中」は攻撃の具体的な記述あり、「低」は分類中心・武器別の詳しい動作が不足。どちらも実測済みという意味ではない。',
  '',
  '## 資料',
  '',
  ...Object.entries(KNIGHT_SOURCES).map(([key, s]) => `- [${ s.title }](${ s.url }) — ${ key === 'balder' ? '突き、斬り、構えなどの特徴。クロスボウの近接動作は未確認。' : key === 'heavy' ? '横・縦・盾・チャージの分類。武器別の細部の根拠は薄い。' : '剣・槍の攻撃記述、大矢と近接への切替。' }`),
  '- [参照画像の取得元と設定一覧](knights.sources.json)、[実装・画像確認記録](../ember-combat/qa/knights-review.md)、[入力検証記録](../ember-combat/qa/knight-parry-review.md)。',
  ''
];
for (const [type, spec] of Object.entries(KNIGHT_ENEMIES)) {
  const group = rows.filter(r => r.type === type);
  lines.push(`## ${ spec.label }`, '', '| 攻撃パターン | 自己採点 / 100 | 合っている点 | 主な不足・相違 | 根拠 |', '|---|---:|---|---|---|');
  for (const r of group) {
    lines.push(`| ${ r.attack } | ${ r.beforeScore !== undefined ? r.beforeScore + ' → ' : '' }${ r.score ?? '採点不能' } | ${ r.match } | ${ r.gap } | ${ r.confidence } |`);
  }
  lines.push('');
}
lines.push('## 修正後も残る制約', '', '27対象の減点理由に対応する姿勢・軌道・接続を修正し、再採点では60点以上。ただしこれは同じ主観尺度による最低限の再評価であり、実機映像との60%一致を意味しない。', 'クロスボウ版の近接7動作は原典未確認のため採点不能を維持。補完実装を原作再現済みとは扱わない。', '全技の実機動画をフレーム単位で測ること、足の接地・装備の干渉・細かな速度曲線の調整は引き続き必要。', '');
const dir = resolve(import.meta.dirname, '../../reference');
await writeFile(resolve(dir, 'KNIGHT_MOTION_SELF_REVIEW.md'), lines.join('\n'));
await writeFile(resolve(dir, 'knight-motion-grades.json'), JSON.stringify({
  date: '2026-10-28',
  method: 'subjective 5-point-step scoring; no per-move original-video frame comparison',
  count: rows.length,
  rated: rated.length,
  unverified: rows.length - rated.length,
  mean: average,
  rows
}, null, 2) + '\n');
console.log(JSON.stringify({
  patterns: rows.length,
  rated: rated.length,
  unverified: rows.length - rated.length,
  mean: average
}));
