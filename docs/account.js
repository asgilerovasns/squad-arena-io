import {
  COSMETIC_CATALOG,
  DEFAULT_COSMETICS,
  QUEST_DEFS,
  sanitizeCosmetics
} from './shared/constants.js';

const ACCOUNTS_KEY = 'squadio_accounts_v1';
const SESSION_KEY = 'squadio_session_v1';
const STARTER_COINS = 150;

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashPassword(username, password) {
  const str = `${username.toLowerCase()}::squadio::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x27d4eb2d);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0')) + ((h2 >>> 0).toString(16).padStart(8, '0'));
}

function createEmptyStats() {
  return {
    matchesPlayed: 0,
    matchesWon: 0,
    kills: 0,
    skeletonKills: 0,
    bossKills: 0,
    towersBuilt: 0,
    bestArmy: 1,
    highestUpgradeLv: 1,
    bestScore: 0,
    totalGold: 0
  };
}

function createDefaultOwned() {
  return {
    outfit: ['default'],
    hat: ['none'],
    weapon: ['default'],
    aura: ['none']
  };
}

export class AccountManager {
  constructor() {
    this.accounts = this._loadAccounts();
    this.currentUsername = null;
    this.isGuest = false;
    this._restoreSession();
  }

  _loadAccounts() {
    try {
      const parsed = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  _saveAccounts() {
    try {
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(this.accounts));
    } catch {
      // Ignore storage quota errors
    }
  }

  _restoreSession() {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      if (saved && saved !== '__guest__') {
        const key = saved.toLowerCase();
        if (this.accounts[key]) {
          this.currentUsername = key;
          this.isGuest = false;
          this._ensureAccountShape(this.accounts[key]);
          this._saveAccounts();
          return;
        }
      } else if (saved === '__guest__') {
        this.currentUsername = null;
        this.isGuest = true;
      }
    } catch {
      // Ignore storage errors
    }
  }

  _ensureAccountShape(acc) {
    if (!acc) return;
    if (typeof acc.coins !== 'number' || Number.isNaN(acc.coins)) acc.coins = STARTER_COINS;
    acc.cosmetics = sanitizeCosmetics(acc.cosmetics);
    if (!acc.owned || typeof acc.owned !== 'object') acc.owned = createDefaultOwned();
    for (const slot of Object.keys(DEFAULT_COSMETICS)) {
      if (!Array.isArray(acc.owned[slot])) acc.owned[slot] = [DEFAULT_COSMETICS[slot]];
      if (!acc.owned[slot].includes(DEFAULT_COSMETICS[slot])) {
        acc.owned[slot].unshift(DEFAULT_COSMETICS[slot]);
      }
    }
    acc.careerStats = { ...createEmptyStats(), ...(acc.careerStats || {}) };
    if (!Array.isArray(acc.claimedCareer)) acc.claimedCareer = [];

    const today = todayKey();
    if (acc.dailyDate !== today) {
      acc.dailyDate = today;
      acc.dailyStats = createEmptyStats();
      acc.claimedDaily = [];
    } else {
      acc.dailyStats = { ...createEmptyStats(), ...(acc.dailyStats || {}) };
      if (!Array.isArray(acc.claimedDaily)) acc.claimedDaily = [];
    }
  }

  isLoggedIn() {
    return !!(this.currentUsername && this.accounts[this.currentUsername]);
  }

  hasChosenEntry() {
    return this.isLoggedIn() || this.isGuest;
  }

  getAccount() {
    if (!this.isLoggedIn()) return null;
    const acc = this.accounts[this.currentUsername];
    this._ensureAccountShape(acc);
    return acc;
  }

  getEquippedCosmetics() {
    const acc = this.getAccount();
    return acc ? { ...acc.cosmetics } : { ...DEFAULT_COSMETICS };
  }

  register(rawUsername, rawPassword) {
    const displayName = String(rawUsername || '').trim().replace(/\s+/g, ' ');
    const password = String(rawPassword || '').trim();
    if (displayName.length < 3 || displayName.length > 16) {
      return { ok: false, error: 'Kullanıcı adı 3 ile 16 karakter arasında olmalı.' };
    }
    if (password.length < 3) {
      return { ok: false, error: 'Şifre en az 3 karakter olmalı.' };
    }
    const key = displayName.toLowerCase();
    if (this.accounts[key]) {
      return { ok: false, error: 'Bu kullanıcı adı zaten kayıtlı. Giriş Yap sekmesini kullan!' };
    }

    const acc = {
      username: displayName,
      passHash: hashPassword(key, password),
      coins: STARTER_COINS,
      cosmetics: { ...DEFAULT_COSMETICS },
      owned: createDefaultOwned(),
      careerStats: createEmptyStats(),
      dailyDate: todayKey(),
      dailyStats: createEmptyStats(),
      claimedDaily: [],
      claimedCareer: [],
      createdAt: Date.now()
    };
    this.accounts[key] = acc;
    this.currentUsername = key;
    this.isGuest = false;
    this._saveAccounts();
    try { localStorage.setItem(SESSION_KEY, key); } catch {}
    return { ok: true, account: acc, starterBonus: STARTER_COINS };
  }

  login(rawUsername, rawPassword) {
    const displayName = String(rawUsername || '').trim().replace(/\s+/g, ' ');
    const password = String(rawPassword || '').trim();
    const key = displayName.toLowerCase();
    const acc = this.accounts[key];
    if (!acc) {
      return { ok: false, error: 'Hesap bulunamadı. Yeni hesap için Kayıt Ol sekmesine geç!' };
    }
    if (acc.passHash !== hashPassword(key, password)) {
      return { ok: false, error: 'Şifre hatalı! Lütfen tekrar dene.' };
    }
    this._ensureAccountShape(acc);
    this.currentUsername = key;
    this.isGuest = false;
    this._saveAccounts();
    try { localStorage.setItem(SESSION_KEY, key); } catch {}
    return { ok: true, account: acc };
  }

  continueAsGuest() {
    this.currentUsername = null;
    this.isGuest = true;
    try { localStorage.setItem(SESSION_KEY, '__guest__'); } catch {}
  }

  logout() {
    this.currentUsername = null;
    this.isGuest = false;
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }

  isOwned(slot, itemId) {
    const acc = this.getAccount();
    if (!acc) return itemId === DEFAULT_COSMETICS[slot];
    return Array.isArray(acc.owned[slot]) && acc.owned[slot].includes(itemId);
  }

  buyCosmetic(slot, itemId) {
    const acc = this.getAccount();
    if (!acc) return { ok: false, error: 'Satın almak için giriş yapmalısın.' };
    const list = COSMETIC_CATALOG[slot];
    if (!list) return { ok: false, error: 'Geçersiz kategori.' };
    const item = list.find(i => i.id === itemId);
    if (!item) return { ok: false, error: 'Ürün bulunamadı.' };
    if (this.isOwned(slot, itemId)) {
      return this.equipCosmetic(slot, itemId);
    }
    if (acc.coins < item.price) {
      return { ok: false, error: `Yetersiz altın! (${item.price - acc.coins} altın daha gerekli)` };
    }
    acc.coins -= item.price;
    acc.owned[slot].push(itemId);
    acc.cosmetics[slot] = itemId;
    this._saveAccounts();
    return { ok: true, purchased: true, item, coins: acc.coins };
  }

  equipCosmetic(slot, itemId) {
    const acc = this.getAccount();
    if (!acc) return { ok: false, error: 'Kuşanmak için giriş yapmalısın.' };
    if (!this.isOwned(slot, itemId)) return { ok: false, error: 'Önce bu kostümü satın almalısın.' };
    acc.cosmetics[slot] = itemId;
    this._saveAccounts();
    return { ok: true, purchased: false, cosmetics: { ...acc.cosmetics } };
  }

  getQuests(scope = null) {
    const acc = this.getAccount();
    return QUEST_DEFS
      .filter(q => !scope || q.scope === scope)
      .map(q => {
        if (!acc) {
          return { ...q, progress: 0, completed: false, claimed: false };
        }
        const stats = q.scope === 'daily' ? acc.dailyStats : acc.careerStats;
        const claimedArr = q.scope === 'daily' ? acc.claimedDaily : acc.claimedCareer;
        const progress = Math.min(q.target, Number(stats[q.stat]) || 0);
        const claimed = claimedArr.includes(q.id);
        const completed = progress >= q.target;
        return { ...q, progress, completed, claimed };
      });
  }

  getClaimableQuestCount() {
    if (!this.isLoggedIn()) return 0;
    return this.getQuests().filter(q => q.completed && !q.claimed).length;
  }

  claimQuest(questId) {
    const acc = this.getAccount();
    if (!acc) return { ok: false, error: 'Giriş yapmalısın.' };
    const q = QUEST_DEFS.find(item => item.id === questId);
    if (!q) return { ok: false, error: 'Görev bulunamadı.' };

    const stats = q.scope === 'daily' ? acc.dailyStats : acc.careerStats;
    const claimedArr = q.scope === 'daily' ? acc.claimedDaily : acc.claimedCareer;
    if (claimedArr.includes(q.id)) return { ok: false, error: 'Ödül zaten alındı.' };
    if ((Number(stats[q.stat]) || 0) < q.target) return { ok: false, error: 'Görev henüz tamamlanmadı.' };

    claimedArr.push(q.id);
    acc.coins += q.reward;
    this._saveAccounts();
    return { ok: true, reward: q.reward, coins: acc.coins, quest: q };
  }

  recordMatchOutcome({
    won = false,
    podiumRank = null,
    score = 0,
    kills = 0,
    skeletonKills = 0,
    bossKills = 0,
    maxArmy = 1,
    towersBuilt = 0,
    highestUpgradeLv = 1,
    totalGold = 0,
    survivedSec = 0
  }) {
    const acc = this.getAccount();
    if (!acc) return null;

    const cleanScore = Math.max(0, Math.round(Number(score) || 0));
    const cleanKills = Math.max(0, Math.round(Number(kills) || 0));
    const cleanSkels = Math.max(0, Math.round(Number(skeletonKills) || 0));
    const cleanBoss = Math.max(0, Math.round(Number(bossKills) || 0));
    const cleanArmy = Math.max(1, Math.round(Number(maxArmy) || 1));
    const cleanTowers = Math.max(0, Math.round(Number(towersBuilt) || 0));
    const cleanUpg = Math.max(1, Math.round(Number(highestUpgradeLv) || 1));
    const cleanSurv = Math.max(0, Math.round(Number(survivedSec) || 0));

    // Update Daily & Career stats
    for (const bucket of [acc.dailyStats, acc.careerStats]) {
      bucket.matchesPlayed += 1;
      if (won) bucket.matchesWon += 1;
      bucket.kills += cleanKills;
      bucket.skeletonKills += cleanSkels;
      bucket.bossKills += cleanBoss;
      bucket.towersBuilt += cleanTowers;
      bucket.bestArmy = Math.max(bucket.bestArmy, cleanArmy);
      bucket.highestUpgradeLv = Math.max(bucket.highestUpgradeLv, cleanUpg);
      bucket.bestScore = Math.max(bucket.bestScore, cleanScore);
      bucket.totalGold += Math.max(0, Math.round(Number(totalGold) || 0));
    }

    // Calculate Coin Reward Breakdown
    const winBonus = won ? 150 : 0;
    const podiumBonus = !won && podiumRank && podiumRank <= 3 ? (podiumRank === 2 ? 85 : 55) : 0;
    const killBonus = cleanKills * 18;
    const skeletonBonus = Math.min(80, cleanSkels * 2 + cleanBoss * 20);
    const scoreBonus = Math.min(90, Math.floor(cleanScore / 45));
    const survivalBonus = Math.min(40, Math.floor(cleanSurv / 12) * 4);
    const baseParticipation = 15;

    const totalCoins = baseParticipation + winBonus + podiumBonus + killBonus + skeletonBonus + scoreBonus + survivalBonus;
    acc.coins += totalCoins;
    this._saveAccounts();

    const breakdown = [];
    if (winBonus > 0) breakdown.push(`🏆 Zafer +${winBonus}`);
    if (podiumBonus > 0) breakdown.push(`🥈 Podyum +${podiumBonus}`);
    if (killBonus > 0) breakdown.push(`⚔️ Ordu Zaferi +${killBonus}`);
    if (skeletonBonus > 0) breakdown.push(`💀 İskelet/Boss +${skeletonBonus}`);
    if (scoreBonus + survivalBonus > 0) breakdown.push(`⭐ Performans +${scoreBonus + survivalBonus}`);
    breakdown.push(`🎮 Maç +${baseParticipation}`);

    return {
      totalCoins,
      breakdown,
      newBalance: acc.coins,
      claimableQuests: this.getClaimableQuestCount()
    };
  }
}
