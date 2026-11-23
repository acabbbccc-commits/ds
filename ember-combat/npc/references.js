const met = 'https://www.metmuseum.org/art/collection/search/';
const iiif = 'https://collectionapi.metmuseum.org/api/collection/v1/iiif/';

export const referenceImage = key => new URL(`./reference-images/${key}.jpg`, import.meta.url);

const photo = (object, image, title, credit, detail) => Object.freeze({
  title,
  image: typeof image === 'number' ? `${iiif}${object}/${image}/main-image` : image,
  source: `${met}${object}`,
  credit: `The Metropolitan Museum of Art, New York · ${credit}`,
  license: 'CC0 1.0',
  detail,
});

export const references = Object.freeze({
  plate: photo(23944, 1681148,
    'フェルディナント1世の板金鎧（1549年）',
    'Purchase, Rogers Fund and George D. Pratt Gift, 1933 · 33.164a–x',
    '肩と肘の板の重なり、胴と脚の金属面の区切り'),
  lamellar: photo(22506, 'https://upload.wikimedia.org/wikipedia/commons/4/47/Armor_%28Yoroi%29_MET_DT784.jpg',
    '足利尊氏の大鎧', 'Gift of Bashford Dean, 1914 · 14.100.121b–e',
    '横に重なる小札の段と、胴・袖・草摺の輪郭'),
  robe: photo(227573, 2489213, 'イタリアの祭服（18世紀の織物）',
    'Gift of Lewis Einstein, 1952 · 52.1.10', '刺繍の入った前身頃と、肩から裾に落ちる縦の面'),
  cloak: photo(82138, 344946, 'イギリスの外套（1829–33年）',
    'Purchase, Irene Lewisohn and Alice L. Crowley Bequests, 1976 · 1976.149.3',
    '肩を起点に広がる布と折り返しの輪郭'),
  coat: photo(81262, 348518, 'ウールと絹のコート（1785年頃）',
    'Purchase, NAMSB Foundation Inc. Gift, 1999 · 1999.105.1',
    '前開き、細い胴と裾に向かって開く身頃'),
  hat: photo(98233, 225509, '麦わら帽子（18世紀）',
    'Gift of Mrs. F. D. Millet, 1913 · 13.49.35', 'つばの広さ、頭頂部とつばの高さの差'),
  helmet: photo(23088, 1521928, 'サレット兜（1500–1510年頃）',
    'Bashford Dean Memorial Collection, Bequest of Bashford Dean, 1928 · 29.150.4a',
    '頬から後頭部に伸びる曲面と視界を開ける切り欠き'),
  shield: photo(24693, 60418, 'イタリアの円盾（1535年頃）',
    'Gift of Stephen V. Grancsay, 1942 · 42.50.16', '円盤の縁、表裏の厚みと持ち手の位置'),
  staff: photo(5422, 19625, '木製の儀仗杖', 'Gift of Mrs. Screven Lorillard, 1953 · 53.179.20',
    '細長い軸と端部の形状で生まれる輪郭'),
  hammer: photo(33853, 1823317, 'ドイツの鋼製ハンマー（16世紀半ば）',
    'Gift of William H. Riggs, 1913 · 14.25.1342', '柄と打撃部の太さ、および頭部の非対称な輪郭'),
  sword: photo(22002, 1798024, 'ヴェネツィアの両手剣（1570年頃）',
    'Rogers Fund, 1904 · 04.3.290', '長い刃と鍔で構成される十字の輪郭'),
  spear: photo(25892, 1413350, 'ドイツのパルチザン（1650年頃）',
    'Gift of William H. Riggs, 1913 · 14.25.40', '穂先の面と、細長い柄の比率'),
  apron: photo(102523, 275933, 'ウールと綿の前掛け（1830–50年）',
    'Rogers Fund, 1944 · 44.34', '腰で絞り、裾を広げた前面の布'),
  court: photo(70363, 197807, '清代の宮廷衣装（19世紀）',
    'Gift of Mrs. C.N. Phillips, 1962 · 62.220', '広い袖、長い裾と面の境界に沿う装飾'),
});
