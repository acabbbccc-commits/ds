from pathlib import Path
import hashlib
import json
import shutil
import wave

root = Path(__file__).resolve().parents[1]
source_root = root / 'sound/reference/RPG_Fantacy_100_Assets'
output = root / 'sound/in_game/witch'
preview = root / 'sound/reference/witch'
assignments = [
    ('astral', '星屑の五連奏', 'Magical Energy & Spell Charging/3 (1).wav'),
    ('lotus', '紅蓮の九花', 'Elemental Magic Effects/2 (1).wav'),
    ('frost', '氷晶の機関砲', 'Elemental Magic Effects/2 (2).wav'),
    ('thunder', '雷獄の星座', 'Elemental Magic Effects/2 (3).wav'),
    ('eclipse', '黒月の三重輪', 'Dark Magic, Curses & Summoning/1 (1).wav'),
    ('spiral', '翠嵐の二重螺旋', 'Elemental Magic Effects/2 (4).wav'),
    ('prism', '六門の虹光', 'Magical Energy & Spell Charging/3 (2).wav'),
    ('scythe', '月華の魔鎌', 'Dark Magic, Curses & Summoning/1 (2).wav'),
    ('lance', '金環の魔槍', 'Enchantment, Runes & Magical Objects/1 (1).wav'),
    ('hammer', '重星の魔槌', 'Dark Magic, Curses & Summoning/1 (3).wav'),
]
for _, _, source in assignments:
    assert (source_root / source).is_file(), source
output.mkdir(parents=True, exist_ok=True)
preview.mkdir(parents=True, exist_ok=True)
manifest = []
for name, label, source in assignments:
    destination = output / f'{name}.wav'
    shutil.copyfile(source_root / source, destination)
    data = destination.read_bytes()
    assert data == (source_root / source).read_bytes()
    with wave.open(str(destination), 'rb') as wav:
        duration = wav.getnframes() / wav.getframerate()
    manifest.append(dict(pattern=name, label=label, source=source, sha256=hashlib.sha256(data).hexdigest(), seconds=duration))
assert len({item['sha256'] for item in manifest}) == 10
(output / 'sources.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
rows = ''.join(f'<article><h2>{i+1}. {label}</h2><p>{source}</p><audio controls preload="none" src="../../in_game/witch/{name}.wav"></audio></article>' for i, (name, label, source) in enumerate(assignments))
html = f'<!doctype html><html lang="ja"><meta charset="utf-8"><title>魔女の攻撃SE</title><style>body{{background:#13121b;color:#ece8fa;font:16px system-ui;max-width:780px;margin:40px auto;padding:20px}}article{{padding:12px 0;border-bottom:1px solid #40394d}}h2{{font-size:18px}}audio{{width:100%}}</style><h1>魔女の攻撃SE 10種</h1><p>RPG_Fantacy_100_AssetsのMagic／Magical分類から10種類を使用。原音を無加工で割り当て。</p>{rows}</html>'
(preview / 'preview.html').write_text(html, encoding='utf-8')
print('Assigned 10 unique reference WAVs unchanged; source hashes verified.')
