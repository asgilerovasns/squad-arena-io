export const WORLD_SIZE = 3400;
export const TILE_SIZE = 68;
export const TICK_RATE = 30;
export const MATCH_DURATION = 600; // 10 dakika
export const MATCH_INTERMISSION = 12; // Maç sonu podyum süresi
export const DEFAULT_ADMIN_KEY = 'admin123';
export const MAX_ARMY_SIZE = 59; // Kral + 59 asker = 60 (Web & Mobil 60 FPS optimum!)
export const BOT_MAX_ARMY_SIZE = 28; // Botlar için akıcılık dengesi
export const TARGET_BOT_COUNT = 11;
export const TD_MAX_TEAM = 10; // 10 kişilik Kule Savunma takımı
export const TD_MAX_WAVES = 15;
export const TARGET_SKELETON_CAMPS = 18;
export const TARGET_LOOT_COUNT = 95;

export const GAME_MODES = {
  arena: {
    id: 'arena',
    name: 'Klasik Arena',
    short: 'Arena',
    icon: '⚔️',
    desc: '10 dk serbest savaş, ordu büyüt, kule kur ve zirveye çık!'
  },
  royale: {
    id: 'royale',
    name: 'Battle Royale',
    short: 'Royale',
    icon: '🔥',
    desc: 'Daralan fırtına çemberi! Yeniden doğuş yok, son kalan kazanır!'
  },
  td: {
    id: 'td',
    name: 'Kule Savunma (10 Kişi)',
    short: 'Kule Savunma',
    icon: '🏰',
    desc: '10 kişilik takımla merkez kaleyi 15 dalga boyunca iskeletlerden koru!'
  }
};

export const HERO_CLASSES = {
  king: {
    id: 'king',
    name: 'Şövalye Kral',
    icon: '⚔️',
    desc: 'Yüksek can ve güçlü geniş kılıç darbesi',
    hp: 290,
    damage: 38,
    range: 76,
    attackCooldown: 0.54,
    speed: 225,
    attackType: 'melee'
  },
  ranger: {
    id: 'ranger',
    name: 'Okçu Komutan',
    icon: '🏹',
    desc: 'Hızlı hareket ve uzun menzilli delici ok',
    hp: 230,
    damage: 28,
    range: 310,
    attackCooldown: 0.62,
    projectileSpeed: 700,
    speed: 248,
    attackType: 'arrow'
  },
  archmage: {
    id: 'archmage',
    name: 'Baş Büyücü',
    icon: '🔮',
    desc: 'Alan hasarlı güçlü enerji küresi fırlatır',
    hp: 220,
    damage: 36,
    splashRadius: 82,
    range: 325,
    attackCooldown: 0.92,
    projectileSpeed: 570,
    speed: 230,
    attackType: 'magic'
  }
};

export const TEAM_PALETTES = [
  { id: 'blue', name: 'Kraliyet Mavisi', main: '#3b82f6', light: '#60a5fa', dark: '#1d4ed8', cape: '#2563eb' },
  { id: 'red', name: 'Kızıl', main: '#ef4444', light: '#f87171', dark: '#b91c1c', cape: '#dc2626' },
  { id: 'emerald', name: 'Zümrüt', main: '#10b981', light: '#34d399', dark: '#047857', cape: '#059669' },
  { id: 'purple', name: 'Mor', main: '#8b5cf6', light: '#a78bfa', dark: '#6d28d9', cape: '#7c3aed' },
  { id: 'amber', name: 'Kehribar', main: '#f59e0b', light: '#fbbf24', dark: '#b45309', cape: '#d97706' },
  { id: 'pink', name: 'Fuşya', main: '#ec4899', light: '#f472b6', dark: '#be185d', cape: '#db2777' },
  { id: 'cyan', name: 'Turkuaz', main: '#06b6d4', light: '#22d3ee', dark: '#0e7490', cape: '#0891b2' },
  { id: 'lime', name: 'Zeytin', main: '#84cc16', light: '#a3e635', dark: '#4d7c0f', cape: '#65a30d' }
];

export const UNIT_TYPES = {
  hero: {
    id: 'hero',
    name: 'Kahraman',
    cost: 0,
    hp: 290,
    damage: 38,
    range: 76,
    attackCooldown: 0.54,
    speed: 225,
    radius: 20,
    scoreValue: 100
  },
  archer: {
    id: 'archer',
    name: 'Okçu',
    key: '1',
    cost: 20,
    hp: 70,
    damage: 17,
    range: 285,
    attackCooldown: 0.9,
    projectileSpeed: 640,
    radius: 15,
    scoreValue: 25
  },
  knight: {
    id: 'knight',
    name: 'Şövalye',
    key: '2',
    cost: 35,
    hp: 175,
    damage: 28,
    range: 62,
    attackCooldown: 0.68,
    radius: 17,
    scoreValue: 45
  },
  mage: {
    id: 'mage',
    name: 'Büyücü',
    key: '3',
    cost: 55,
    hp: 78,
    damage: 30,
    splashRadius: 70,
    range: 315,
    attackCooldown: 1.24,
    projectileSpeed: 540,
    radius: 15,
    scoreValue: 55
  }
};

export const TOWER_TYPES = {
  arrow: {
    id: 'arrow',
    name: 'Okçu Kulesi',
    icon: '🏹',
    cost: 80,
    hp: 460,
    damage: 26,
    range: 365,
    attackCooldown: 0.52,
    projectileSpeed: 720,
    radius: 28,
    scoreValue: 85
  },
  cannon: {
    id: 'cannon',
    name: 'Top Kulesi',
    icon: '🔥',
    cost: 130,
    hp: 560,
    damage: 46,
    splashRadius: 96,
    range: 345,
    attackCooldown: 1.35,
    projectileSpeed: 520,
    radius: 30,
    scoreValue: 120
  }
};

export const UPGRADE_DEFS = {
  hero: {
    id: 'hero',
    name: 'Kahraman',
    icon: '👑',
    maxLevel: 5,
    goldBase: 60,
    gpBase: 30,
    desc: '+55 Can, +10 Hasar, +%6 Hız'
  },
  knight: {
    id: 'knight',
    name: 'Şövalye (Paladin)',
    icon: '🛡️',
    maxLevel: 5,
    goldBase: 55,
    gpBase: 25,
    desc: '+50 Zırh Canı, +9 Hasar, Lv3+ Altın Paladin!'
  },
  archer: {
    id: 'archer',
    name: 'Okçu',
    icon: '🏹',
    maxLevel: 5,
    goldBase: 50,
    gpBase: 25,
    desc: '+5 Ok Hasarı, +%10 Atış Hızı, +18 Menzil'
  },
  mage: {
    id: 'mage',
    name: 'Büyücü',
    icon: '🔮',
    maxLevel: 5,
    goldBase: 65,
    gpBase: 35,
    desc: '+9 Büyü Hasarı, +15 Patlama Alanı'
  },
  tower: {
    id: 'tower',
    name: 'Kuleler',
    icon: '🏰',
    maxLevel: 5,
    goldBase: 70,
    gpBase: 35,
    desc: '+130 Kule Canı, +9 Kule Hasarı, +22 Menzil'
  }
};

export function getUpgradeCost(upgradeId, currentLevel) {
  const def = UPGRADE_DEFS[upgradeId];
  if (!def || currentLevel >= def.maxLevel) return null;
  const mult = Math.pow(1.65, currentLevel - 1);
  return {
    gold: Math.round((def.goldBase * mult) / 5) * 5,
    gp: Math.round((def.gpBase * mult) / 5) * 5
  };
}

export const SKELETON_STATS = {
  normal: {
    hp: 60,
    damage: 12,
    range: 46,
    attackCooldown: 0.95,
    speed: 145,
    radius: 14,
    goldDrop: 12,
    gpDrop: 6,
    score: 14
  },
  brute: {
    hp: 155,
    damage: 22,
    range: 54,
    attackCooldown: 0.92,
    speed: 126,
    radius: 18,
    goldDrop: 24,
    gpDrop: 14,
    score: 30
  },
  boss: {
    hp: 260,
    damage: 28,
    range: 60,
    attackCooldown: 0.85,
    speed: 135,
    radius: 22,
    goldDrop: 60,
    gpDrop: 38,
    score: 65
  }
};

export const BOT_NAMES = [
  'KralEfe', 'DemirOk', 'Sancak', 'Valkür', 'GölgeBey',
  'Kuzeyli', 'AslanYürek', 'Bozkurt', 'AlevOkçu', 'Süvari',
  'EjderAvcısı', 'KorsanAli', 'ŞahinGöz', 'Turan', 'Fırtına',
  'AltınKılıç', 'Barbaros', 'Kartal', 'Zırhlı', 'Yıldırım'
];

export const DEFAULT_COSMETICS = {
  outfit: 'default',
  hat: 'none',
  weapon: 'default',
  aura: 'none'
};

export const COSMETIC_CATALOG = {
  outfit: [
    { id: 'default', name: 'Kraliyet Zırhı', desc: 'Klasik komutan zırhı', price: 0, rarity: 'Temel', accent: '#3b82f6', icon: '🛡️' },
    { id: 'shadow', name: 'Gölge Suikastçı', desc: 'Obsidyen siyah zırh & mor pelerin', price: 180, rarity: 'Nadir', accent: '#a855f7', icon: '🌑' },
    { id: 'paladin', name: 'Altın Şövalye', desc: 'Parlak altın zırh & beyaz omuzluk', price: 260, rarity: 'Epik', accent: '#fbbf24', icon: '⚜️' },
    { id: 'crimson', name: 'Kızıl Ejder', desc: 'Ateş işlemeli koyu kızıl zırh', price: 320, rarity: 'Epik', accent: '#ef4444', icon: '🐉' },
    { id: 'frost', name: 'Buz Lordu', desc: 'Kristal buz zırhı & gümüş pelerin', price: 380, rarity: 'Epik', accent: '#38bdf8', icon: '❄️' },
    { id: 'celestial', name: 'Yıldız İmparatoru', desc: 'Kozmik altın rünlü imparator zırhı', price: 550, rarity: 'Efsanevi', accent: '#fde047', icon: '🌟' }
  ],
  hat: [
    { id: 'none', name: 'Sınıf Varsayılanı', desc: 'Kahramanın kendi başlığı', price: 0, rarity: 'Temel', accent: '#94a3b8', icon: '👤' },
    { id: 'bandana', name: 'Savaşçı Bandanası', desc: 'Rüzgarda dalgalanan savaş bandı', price: 120, rarity: 'Nadir', accent: '#f97316', icon: '🔥' },
    { id: 'viking', name: 'Viking Miğferi', desc: 'Çelik boynuzlu kuzey miğferi', price: 220, rarity: 'Nadir', accent: '#cbd5e1', icon: '⚔️' },
    { id: 'royal_crown', name: 'Yakut Taç', desc: 'Kırmızı yakutlu altın imparator tacı', price: 300, rarity: 'Epik', accent: '#fbbf24', icon: '👑' },
    { id: 'samurai', name: 'Samuray Kabuto', desc: 'Altın hilalli koyu demir miğfer', price: 360, rarity: 'Epik', accent: '#f43f5e', icon: '⛩️' },
    { id: 'dragon_helm', name: 'Ejderha Miğferi', desc: 'Alev kanatlı siyah-altın miğfer', price: 500, rarity: 'Efsanevi', accent: '#f59e0b', icon: '🐲' }
  ],
  weapon: [
    { id: 'default', name: 'Çelik Silah', desc: 'Standart dövme çelik silah', price: 0, rarity: 'Temel', accent: '#cbd5e1', icon: '⚔️' },
    { id: 'flame', name: 'Alev Silahı', desc: 'Kor alevle parlayan sıcak silah', price: 240, rarity: 'Nadir', accent: '#fb923c', icon: '🔥' },
    { id: 'frost_blade', name: 'Buzul Silahı', desc: 'Donmuş kristal parıltılı silah', price: 280, rarity: 'Epik', accent: '#38bdf8', icon: '🧊' },
    { id: 'emerald_venom', name: 'Zümrüt Rün', desc: 'Parlak yeşil rünlü büyü silahı', price: 320, rarity: 'Epik', accent: '#4ade80', icon: '💚' },
    { id: 'void_edge', name: 'Hiçlik Silahı', desc: 'Karanlık mor enerji kenarlı silah', price: 420, rarity: 'Efsanevi', accent: '#c084fc', icon: '🔮' }
  ],
  aura: [
    { id: 'none', name: 'Aura Yok', desc: 'Sade zemin halkası', price: 0, rarity: 'Temel', accent: '#94a3b8', icon: '⭕' },
    { id: 'fire_ring', name: 'Ateş Çemberi', desc: 'Dönen kor alev halkası', price: 250, rarity: 'Nadir', accent: '#f97316', icon: '🔥' },
    { id: 'ice_stars', name: 'Buz Kristalleri', desc: 'Dönen buz mavisi yıldızlar', price: 300, rarity: 'Epik', accent: '#38bdf8', icon: '❄️' },
    { id: 'royal_gold', name: 'Kraliyet Halesi', desc: 'Altın rünlü şanlı imparator halkası', price: 400, rarity: 'Efsanevi', accent: '#fbbf24', icon: '✨' },
    { id: 'shadow_vortex', name: 'Gölge Girdabı', desc: 'Mor-siyah dönen karanlık girdap', price: 480, rarity: 'Efsanevi', accent: '#a855f7', icon: '🌀' }
  ]
};

export function sanitizeCosmetics(raw) {
  const out = { ...DEFAULT_COSMETICS };
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of Object.keys(DEFAULT_COSMETICS)) {
    const val = raw[slot];
    if (typeof val === 'string' && COSMETIC_CATALOG[slot].some(item => item.id === val)) {
      out[slot] = val;
    }
  }
  return out;
}

export const QUEST_DEFS = [
  // Daily Quests
  {
    id: 'daily_play_1',
    scope: 'daily',
    icon: '⚔️',
    title: 'Arenaya Çık',
    desc: 'Bugün 1 maç oyna',
    stat: 'matchesPlayed',
    target: 1,
    reward: 80
  },
  {
    id: 'daily_skel_12',
    scope: 'daily',
    icon: '💀',
    title: 'İskelet Avcısı',
    desc: 'Bugün 12 iskelet yok et',
    stat: 'skeletonKills',
    target: 12,
    reward: 120
  },
  {
    id: 'daily_army_16',
    scope: 'daily',
    icon: '🛡️',
    title: 'Ordu Komutanı',
    desc: 'Bir maçta ordunu 16 askere çıkar',
    stat: 'bestArmy',
    target: 16,
    reward: 130
  },
  {
    id: 'daily_kills_2',
    scope: 'daily',
    icon: '🏆',
    title: 'Arena Fatihi',
    desc: 'Bugün 2 rakip orduyu yok et',
    stat: 'kills',
    target: 2,
    reward: 180
  },
  // Career Milestone Quests
  {
    id: 'career_win_1',
    scope: 'career',
    icon: '👑',
    title: 'İlk Şampiyonluk',
    desc: 'Herhangi bir modda 1 maç kazan',
    stat: 'matchesWon',
    target: 1,
    reward: 260
  },
  {
    id: 'career_towers_4',
    scope: 'career',
    icon: '🏰',
    title: 'Kule Mimarı',
    desc: 'Toplam 4 savunma kulesi dik',
    stat: 'towersBuilt',
    target: 4,
    reward: 160
  },
  {
    id: 'career_upg_3',
    scope: 'career',
    icon: '⬆️',
    title: 'Usta Geliştirici',
    desc: 'Bir birimi veya kahramanı Lv 3 yap',
    stat: 'highestUpgradeLv',
    target: 3,
    reward: 190
  },
  {
    id: 'career_kills_10',
    scope: 'career',
    icon: '🔥',
    title: 'Savaş Lordu',
    desc: 'Toplam 10 rakip ordu yok et',
    stat: 'kills',
    target: 10,
    reward: 320
  },
  {
    id: 'career_army_30',
    scope: 'career',
    icon: '⚔️',
    title: 'Büyük Ordu',
    desc: 'Bir maçta 30 askere ulaş',
    stat: 'bestArmy',
    target: 30,
    reward: 350
  },
  {
    id: 'career_win_3',
    scope: 'career',
    icon: '🌟',
    title: 'Efsanevi Şampiyon',
    desc: 'Toplam 3 maç kazan',
    stat: 'matchesWon',
    target: 3,
    reward: 500
  }
];
