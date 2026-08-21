// Licensed-name guard.
//
// NaAnime art is original procedural geometry, but a token *named* after a
// trademarked character is still a trademark problem on a public chain. This
// list catches the well-known cast of the big franchises and offers an original
// homage name instead. It is a safety net, not legal advice: a name not on the
// list is not automatically clear.

import { slugify } from './characters.js';

/** slug -> homage suggestion (curated roster name where one exists). */
export const HOMAGE = {
  itachi: 'Itaru Kurogane',
  'itachi-uchiha': 'Itaru Kurogane',
  'uchiha-itachi': 'Itaru Kurogane',
  madara: 'Madoka Rensei',
  'madara-uchiha': 'Madoka Rensei',
  'uchiha-madara': 'Madoka Rensei',
  sasuke: 'Sousuke Kurogane',
  naruto: 'Narumi Kazehaya',
  kakashi: 'Kakeru Shirakumo',
  obito: 'Obi Tomoshibi',
  minato: 'Minase Hayato',
  hinata: 'Hinagi Sora',
  gaara: 'Garan Sunaoka',
  jiraiya: 'Jirai Gamaoka',
  tsunade: 'Tsunami Renge',
  orochimaru: 'Orochi Kagemaru',
  nagato: 'Nagare Tendou',
  shisui: 'Shizuku Kagami',
  hashirama: 'Hajime Mokuryu',
  tobirama: 'Tobira Suimei',
  kisame: 'Kisaragi Samebito',
  deidara: 'Deiji Bakuhatsu',
  hidan: 'Hidane Kurobune',
  kakuzu: 'Kakushi Itomaru',
  sasori: 'Sasame Akakugi',
  konan: 'Konami Origata',
  zetsu: 'Zetsuen Kusabi',
  goku: 'Gokuu Hoshikage',
  vegeta: 'Besuta Oujiro',
  gohan: 'Gohei Hoshikage',
  frieza: 'Furiza Reikou',
  piccolo: 'Pikoro Namekka',
  trunks: 'Toranku Mirai',
  luffy: 'Rufi Mugiwara',
  zoro: 'Zoroku Santouryu',
  sanji: 'Sanjirou Kuroashi',
  shanks: 'Shanku Akagami',
  ichigo: 'Ichika Kurosawa',
  rukia: 'Rukina Shirayuki',
  aizen: 'Aizawa Kyouka',
  byakuya: 'Byakuren Senbon',
  kenpachi: 'Kenpa Zaraki',
  eren: 'Eran Jaegar',
  mikasa: 'Mikari Akerman',
  levi: 'Rivai Akerman',
  tanjiro: 'Tanjin Kamadoka',
  nezuko: 'Nezumi Kamadoka',
  zenitsu: 'Zenshin Agatsu',
  inosuke: 'Inoshi Hashibira',
  rengoku: 'Renka Kyoujuro',
  giyu: 'Gyouu Tomioka',
  gojo: 'Gojou Satoru',
  sukuna: 'Sukune Ryomen',
  yuji: 'Yuuji Itadoka',
  megumi: 'Megumu Fushiguro',
  nanami: 'Nanase Kento',
  toji: 'Touji Zenin',
  deku: 'Dekiru Midori',
  midoriya: 'Dekiru Midori',
  bakugo: 'Bakugi Katsu',
  todoroki: 'Todoroka Shou',
  'all-might': 'Ooinaru Hikari',
  saitama: 'Saitou Hageta',
  genos: 'Genou Kikai',
  'light-yagami': 'Raito Yagami',
  lelouch: 'Rurushu Ranperuji',
  'spike-spiegel': 'Supaiku Supigeru',
  'edward-elric': 'Edoru Hagane',
  alphonse: 'Arufo Hagane',
  mustang: 'Masutan Roi',
  killua: 'Kirua Zorudo',
  hisoka: 'Hisoki Morou',
  kurapika: 'Kurapi Kuruta',
  yusuke: 'Yuusuke Urameshi',
  hiei: 'Hiou Jaganshi',
  kurama: 'Kuragi Minamino',
  inuyasha: 'Inugami Yasha',
  sesshomaru: 'Sesshou Maru',
  kenshin: 'Kenshou Himura',
  guts: 'Gattsu Kurokishi',
  griffith: 'Gurifisu Hakuou',
  meliodas: 'Meriodasu Ryuu',
  escanor: 'Esukano Taiyou',
  kirito: 'Kirigaya Kazuto',
  asuna: 'Asumi Yukishiro',
  shinji: 'Shinjin Ikari',
  asuka: 'Asuki Soryu',
  chihiro: 'Chiharu Ogimachi',
  totoro: 'Tororo Moriyama',
  'astro-boy': 'Asutoro Atomu',
  denji: 'Denshi Chensou',
  makima: 'Makina Kousei',
  thorfinn: 'Torufin Karusefuni',
  reigen: 'Reika Aratama',
  frieren: 'Furiren Soso',
  himmel: 'Himeru Yuusha',
  senku: 'Senkuu Ishigami',
  kaneki: 'Kanemura Kei',
  alucard: 'Arukado Heruma',
  vash: 'Vasshu Sutanpido',
  'sailor-moon': 'Seira Tsukino',
  pikachu: 'Pikari Denki',
  mewtwo: 'Myuu Tsuu',
  charizard: 'Rizaado Honou',
  sephiroth: 'Sefirosu Ikkai',
};

/** Extra names that are licensed but have no hand-written homage. */
const KNOWN_LICENSED = new Set([
  'uchiha', 'uzumaki', 'hyuga', 'senju', 'akatsuki', 'sharingan', 'rinnegan', 'hokage',
  'saiyan', 'super-saiyan', 'shinigami', 'titan', 'demon-slayer', 'hashira',
  'jujutsu', 'hero-academia', 'straw-hat', 'kamehameha', 'rasengan', 'chidori',
  'bankai', 'zanpakuto', 'evangelion', 'gundam', 'doraemon',
  'one-punch', 'tokyo-ghoul', 'death-note', 'attack-on-titan', 'dragon-ball', 'one-piece', 'naruto',
  'bleach', 'pokemon', 'digimon', 'yugioh', 'yu-gi-oh',
]);

const VOWELS = 'aeiou';

/** Derive a deterministic homage name for a licensed slug without a curated entry. */
function syllableShift(slug) {
  const parts = slug.split('-').filter(Boolean);
  const shifted = parts.map((p) => {
    let out = '';
    for (let i = 0; i < p.length; i++) {
      const ch = p[i];
      const vi = VOWELS.indexOf(ch);
      out += vi === -1 ? ch : VOWELS[(vi + 2) % VOWELS.length];
    }
    return out[0].toUpperCase() + out.slice(1);
  });
  if (shifted.length === 1) shifted.push('Kagemori');
  return shifted.join(' ');
}

/**
 * Check a character name against the licensed list.
 * @returns {{ licensed: boolean, slug: string, suggestion: string|null }}
 */
export function checkLicensed(name) {
  const slug = slugify(name);
  const parts = slug.split('-');

  // Exact slug, then any single word of it ("itachi uchiha", "uchiha-itachi").
  const hits = [slug, ...parts].filter((k) => k in HOMAGE || KNOWN_LICENSED.has(k));
  if (!hits.length) return { licensed: false, slug, suggestion: null };

  const curated = hits.map((k) => HOMAGE[k]).find(Boolean);
  return { licensed: true, slug, suggestion: curated ?? syllableShift(slug) };
}

/** Screen a whole cast list; returns the offending entries. */
export function licensedInCast(names) {
  const list = Array.isArray(names) ? names : String(names ?? '').split(/[,\n]/);
  return list
    .map((n) => String(n).trim())
    .filter(Boolean)
    .map((n) => ({ name: n, ...checkLicensed(n) }))
    .filter((r) => r.licensed);
}
