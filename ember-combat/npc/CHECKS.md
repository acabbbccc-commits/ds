# 人型NPCの検証結果

## 3点チェック

| チェック項目 | 判定方法 | 結果 |
| --- | --- | --- |
| 3Dモデル | 全33体のモデルを生成し、有限で正の立体寸法、メッシュ、参照画像への対応を確認 | 33/33 |
| モーション | 歩行と各攻撃の構え・判定・後隙をサンプリングし、可動と有限な姿勢を確認 | 33/33・99技 |
| 装備 | 胴・頭・主武器・副装備の定義と実際の装着先を照合 | 33/33 |

`node npc/check-roster.mjs` で下表を再生成できます。プレビューでも表示中のNPCを検査します。

| NPC | 3Dモデル | モーション | 装備 |
| --- | --- | --- | --- |
| [港門の番人](preview_npc.html#harbor-warden) | 合格 | 合格 | 合格 |
| [街道の脱走兵](preview_npc.html#road-deserter) | 合格 | 合格 | 合格 |
| [響鐘堂の守人](preview_npc.html#bell-caretaker) | 合格 | 合格 | 合格 |
| [白塔の執行官](preview_npc.html#ivory-proctor) | 合格 | 合格 | 合格 |
| [赤銅の先駆兵](preview_npc.html#copper-vanguard) | 合格 | 合格 | 合格 |
| [露店街の古物商](preview_npc.html#alley-peddler) | 合格 | 合格 | 合格 |
| [排水路の運び屋](preview_npc.html#drain-smuggler) | 合格 | 合格 | 合格 |
| [金庫街の取立人](preview_npc.html#gilded-collector) | 合格 | 合格 | 合格 |
| [境界条約の審問官](preview_npc.html#oath-arbiter) | 合格 | 合格 | 合格 |
| [炉場の職長](preview_npc.html#anvil-foreman) | 合格 | 合格 | 合格 |
| [樽壁砦の重衛兵](preview_npc.html#barrel-sentinel) | 合格 | 合格 | 合格 |
| [峠の測量士](preview_npc.html#ridge-cartographer) | 合格 | 合格 | 合格 |
| [青礫堂の書生](preview_npc.html#cobalt-apprentice) | 合格 | 合格 | 合格 |
| [焼土の薬師](preview_npc.html#kiln-herbalist) | 合格 | 合格 | 合格 |
| [岩塩隊商の道案内](preview_npc.html#salt-caravaner) | 合格 | 合格 | 合格 |
| [燻灰の織り手](preview_npc.html#ash-weaver) | 合格 | 合格 | 合格 |
| [石門の傭兵](preview_npc.html#gate-mercenary) | 合格 | 合格 | 合格 |
| [風見台の測星師](preview_npc.html#veil-measurer) | 合格 | 合格 | 合格 |
| [玄武岩砦の用人](preview_npc.html#basalt-retainer) | 合格 | 合格 | 合格 |
| [葦原の斥候](preview_npc.html#reed-shadow) | 合格 | 合格 | 合格 |
| [白骨の錫細工師](preview_npc.html#bone-tinsmith) | 合格 | 合格 | 合格 |
| [橋税の取り立て屋](preview_npc.html#bridge-hustler) | 合格 | 合格 | 合格 |
| [白石院の納骨守](preview_npc.html#pale-reliquary) | 合格 | 合格 | 合格 |
| [槍院の見習い](preview_npc.html#pike-novice) | 合格 | 合格 | 合格 |
| [記念碑の担い手](preview_npc.html#cairn-bearer) | 合格 | 合格 | 合格 |
| [硝子庭の園丁](preview_npc.html#glass-gardener) | 合格 | 合格 | 合格 |
| [錫冠の摂政](preview_npc.html#dawn-regent) | 合格 | 合格 | 合格 |
| [環天台の司祭](preview_npc.html#orbital-priest) | 合格 | 合格 | 合格 |
| [薄暮城の近衛](preview_npc.html#eventide-chevalier) | 合格 | 合格 | 合格 |
| [鋳造塔の大工頭](preview_npc.html#foundry-titan) | 合格 | 合格 | 合格 |
| [水門の水紋師](preview_npc.html#floodgate-sealer) | 合格 | 合格 | 合格 |
| [鉄房の調律師](preview_npc.html#ironcell-artificer) | 合格 | 合格 | 合格 |
| [霜嶺の鳥人狩人](preview_npc.html#frost-ornith) | 合格 | 合格 | 合格 |

## 資料比較とモデル修正の2巡

1巡目は斜め正面の初期モデルを所蔵元の画像と比較し、輪郭・素材の重なり・装備の判読性を見直しました。2巡目は修正後の正面・背面・攻撃姿勢を比較し、背面の装備、衣服の可動、手と武器の向き、接地を調整しました。両巡で全33体のモデルが更新されています。

PNGは33体の実メッシュをソフトウェア投影したものです。ページ内は左から右、上から下の順で下表と対応し、各ページの末尾1枠は空欄です。

[比較に使った実物写真の一覧](review/references.png)

| 確認した画像 | 1–11 | 12–22 | 23–33 |
| --- | --- | --- | --- |
| 1巡目の比較前 | [斜め正面](review/round-1/three-quarter-1.png) | [斜め正面](review/round-1/three-quarter-2.png) | [斜め正面](review/round-1/three-quarter-3.png) |
| 1巡目の修正後 | [正面](review/round-1/front-1.png)・[背面](review/round-1/back-1.png)・[攻撃](review/round-1/attack-1.png) | [正面](review/round-1/front-2.png)・[背面](review/round-1/back-2.png)・[攻撃](review/round-1/attack-2.png) | [正面](review/round-1/front-3.png)・[背面](review/round-1/back-3.png)・[攻撃](review/round-1/attack-3.png) |
| 2巡目の修正後 | [斜め正面](review/round-2/three-quarter-1.png)・[背面](review/round-2/back-1.png)・[攻撃](review/round-2/attack-1.png) | [斜め正面](review/round-2/three-quarter-2.png)・[背面](review/round-2/back-2.png)・[攻撃](review/round-2/attack-2.png) | [斜め正面](review/round-2/three-quarter-3.png)・[背面](review/round-2/back-3.png)・[攻撃](review/round-2/attack-3.png) |

| NPC | 1巡目の変更 | 2巡目の変更 |
| --- | --- | --- |
| 港門の番人 | 板金の肘板を三段化 | 外套の背章と斬撃の握りを追加 |
| 街道の脱走兵 | 外套を左右で長さの違う裾に変更 | 背面に裂けた折り返しを追加 |
| 響鐘堂の守人 | 祭衣に縦の刺繍帯を追加 | 背面にも裾を延ばして背章を追加 |
| 白塔の執行官 | コートの折り返し襟と前開きを追加 | 背面にベントを追加 |
| 赤銅の先駆兵 | 兜から首にかけて後方へ垂れる板を追加 | 首の後ろに段板を追加 |
| 露店街の古物商 | 前掛けに片側ポケットを追加 | 背面に腰道具を取り付け |
| 排水路の運び屋 | 襟を巻いた短い外套に変更 | 外套の裏を短い重ね布で縁取り |
| 金庫街の取立人 | 板金胴の側面に三段の板を追加 | 背面中央に重ね板を追加 |
| 境界条約の審問官 | 帽子のつばを拡幅して傾けた | 腰に封蝋道具入れを装着 |
| 炉場の職長 | 短柄槌の資料に変更し作業着に革紐を追加 | 背面に革帯と腰に槌の輪を追加 |
| 樽壁砦の重衛兵 | 胴下に三段の腰板を追加 | 背側にも横方向の鎧板を追加 |
| 峠の測量士 | 外套を短くして測量袋を追加 | 肩に測量図を運ぶ筒を追加 |
| 青礫堂の書生 | ローブの裾と縁取り袖を伸ばした | 背面裾と細長い背章を追加 |
| 焼土の薬師 | 前掛けを延長し色の違う薬瓶を追加 | 腰裏に革の道具入れを追加 |
| 岩塩隊商の道案内 | 外腰部に重ね札を追加 | 背胴の綴じ紐と刀の握りを調整 |
| 燻灰の織り手 | 長い祭衣に暗い面布と縦の刺繍を追加 | 長衣を背面まで延ばし、細い背章を追加 |
| 石門の傭兵 | 兜の首元に高い襟板を追加 | 首の後ろに段板を追加し、長柄斧の角度を調整 |
| 風見台の測星師 | 帽子を浅く広くして裾を延長 | 背面裾と図面筒を追加 |
| 玄武岩砦の用人 | 肩に垂れる札板を追加 | 札板をつなぐ背面紐を追加 |
| 葦原の斥候 | 立ち襟と細長い外套を追加 | 背面の二股に濃色の裏布を追加 |
| 白骨の錫細工師 | 白骨の顔を残し、前掛けに骨形の留め具を追加 | 腰裏に錫細工の道具入れを追加 |
| 橋税の取り立て屋 | 丸盾を参照して短い前開きの上着を追加 | 背面にベントを作り、待機時の槍を立てた |
| 白石院の納骨守 | 明るい祭衣に細い刺繍帯を追加 | 背面に長い裾と小さな背章を追加 |
| 槍院の見習い | 上着の写真を参照して前を短くした襟付き胴に変更 | 背面ベントと待機時の槍の角度を調整 |
| 記念碑の担い手 | 外套を拡幅し襟を金具で留めた | 背面に広い紋章を追加 |
| 硝子庭の園丁 | 片袖だけを広くして手先を縁取った | 背面の裾と腰道具を追加 |
| 錫冠の摂政 | 宮廷衣装を参照し裾と袖を拡幅 | 後ろ裾を広げて縦長の背章を追加 |
| 環天台の司祭 | 帽子のつばを広げて冠に細い環を追加 | 背面に矢筒と羽根を追加 |
| 薄暮城の近衛 | 兜の後面を尖らせて首板を延長 | 背面の襟板と剣の握りを調整 |
| 鋳造塔の大工頭 | 槌の写真を採用し作業前掛けを大きくした | 槌用の輪と肩を通る作業帯を追加 |
| 水門の水紋師 | 厚い締め襟と長めの外套を追加 | 背章と長衣の背面裾を追加 |
| 鉄房の調律師 | 前掛け写真に切り替え、前面に留め輪を追加 | 腰裏に道具入れと工具を追加 |
| 霜嶺の鳥人狩人 | 肩と頭の羽の輪郭で鳥面を際立たせた | 外套の裾に羽根の層を追加 |

独立した実装・画像比較・最終チェックの担当が、戦闘、所蔵元資料との比較、完成物の判定をそれぞれ直接確認しました。戦闘シミュレーションでは33体の出現、99技の発動と命中、33連戦の勝利、86近接技の通常ガードとパリィを確認しました。

## モーション改修後の検証

33体すべてで歩行のループと踏み足の位置、待機から防御へのつなぎ、被弾・パリィ・ガード崩れ・倒れ込みを確認しました。全99技で構えへの復帰と判定区間の連続性を検査し、1技あたり501時点で武器と添え手側の関節が急に回転しないことを確認しました。突きの向きと弓弦の解放も自動検査に含まれています。

攻撃姿勢の一覧は、攻撃判定中の33体をソフトウェアで描画したものです。 [1–11体](review/motion/attack-1.png) · [12–22体](review/motion/attack-2.png) · [23–33体](review/motion/attack-3.png)

## 敵ステータスと特殊行動の検証

全33体を出現させ、初期HP・スタミナ・強靭度・盾と撃破報酬が `NPC_STATUS` の値に対応することを確認しました。49技は各キャラクターの `special.js` から実戦に渡ります。99技のうち86近接技・11魔法・2射撃の命中と、33連戦の完走を確認しました。13飛翔体は4種類の描画形状が指定どおりに使用され、命中後に破棄されることを確認しました。

## 全33体のモデルとモーションの追加ブラッシュアップ

| 巡 | 3Dモデルと装備 | モーション |
| --- | --- | --- |
| 第1巡 | 鎧・服の胴断面、肩・袖、顔と兜の輪郭を見直し、33体ごとに胸章を取り付け。剣と槍には刃の稜線、斧と槌には面取りを追加 | 装備の重さと体格に合わせて待機、視線、持ち方、歩行時の腕振りと攻撃の構えを調整 |
| 第2巡 | 長衣を左右に分けて前後の裾を曲面化し、膝・脛・足甲、背面の帯と固定具を立体化。盾の裏に握り、長柄に巻き、灯具と写本に細部を追加 | 支持脚と遊脚の切り替え、長衣・外套の追従、攻撃後の戻し、被弾・ガード崩れ・倒れ込みを調整。振り下ろしは刃先と接地面の間隔を補正 |

各画像は実モデルを同じ向きと順序でソフトウェア投影したものです。各ページは左から右、上から下の順で3点チェック表に対応し、最後の1枠は空欄です。

| 段階 | 1–11体 | 12–22体 | 23–33体 |
| --- | --- | --- | --- |
| 改修前 | [斜め正面](review/refinement/before/three-quarter-1.png)・[背面](review/refinement/before/back-1.png)・[攻撃](review/refinement/before/attack-1.png) | [斜め正面](review/refinement/before/three-quarter-2.png)・[背面](review/refinement/before/back-2.png)・[攻撃](review/refinement/before/attack-2.png) | [斜め正面](review/refinement/before/three-quarter-3.png)・[背面](review/refinement/before/back-3.png)・[攻撃](review/refinement/before/attack-3.png) |
| 第1巡後 | [斜め正面](review/refinement/pass-1/three-quarter-1.png)・[背面](review/refinement/pass-1/back-1.png)・[歩行](review/refinement/pass-1/walk-1.png)・[攻撃](review/refinement/pass-1/attack-1.png)・[後隙](review/refinement/pass-1/recovery-1.png) | [斜め正面](review/refinement/pass-1/three-quarter-2.png)・[背面](review/refinement/pass-1/back-2.png)・[歩行](review/refinement/pass-1/walk-2.png)・[攻撃](review/refinement/pass-1/attack-2.png)・[後隙](review/refinement/pass-1/recovery-2.png) | [斜め正面](review/refinement/pass-1/three-quarter-3.png)・[背面](review/refinement/pass-1/back-3.png)・[歩行](review/refinement/pass-1/walk-3.png)・[攻撃](review/refinement/pass-1/attack-3.png)・[後隙](review/refinement/pass-1/recovery-3.png) |
| 第2巡後 | [斜め正面](review/refinement/pass-2/three-quarter-1.png)・[背面](review/refinement/pass-2/back-1.png)・[歩行](review/refinement/pass-2/walk-1.png)・[攻撃](review/refinement/pass-2/attack-1.png)・[後隙](review/refinement/pass-2/recovery-1.png) | [斜め正面](review/refinement/pass-2/three-quarter-2.png)・[背面](review/refinement/pass-2/back-2.png)・[歩行](review/refinement/pass-2/walk-2.png)・[攻撃](review/refinement/pass-2/attack-2.png)・[後隙](review/refinement/pass-2/recovery-2.png) | [斜め正面](review/refinement/pass-2/three-quarter-3.png)・[背面](review/refinement/pass-2/back-3.png)・[歩行](review/refinement/pass-2/walk-3.png)・[攻撃](review/refinement/pass-2/attack-3.png)・[後隙](review/refinement/pass-2/recovery-3.png) |

`node npc/review-sheet.mjs npc/review/refinement/current three-quarter back walk attack recovery` で一覧を再生成できます。

- 各巡の斜め正面・背面・攻撃の画像をコマ単位で照合し、全33体で変化を確認しました。第1巡と第2巡の間では、3D形状と骨格ポーズも全33体で変化しました。
- 通常モデルと軽量モデルそれぞれで、全99技を1技65時点、歩行を65位相で検査しました。検査時点の武器と靴底に床貫通はなく、振り下ろし13技の刃先と床の最小間隔は通常モデルで2.92cm、軽量モデルで1.37cmでした。
- ChromeのWebGLプレビューで33体の切り替え、3点チェックの表示、99技のタイムライン操作を確認しました。実戦シミュレーションでは99技の命中、13飛翔体の表示、33連戦の完走を確認しました。
- 最終版の `npm.cmd test` は619件すべて成功しました。
