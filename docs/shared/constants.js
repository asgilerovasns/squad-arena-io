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
