import {
  GAME_MODES,
  HERO_CLASSES,
  TEAM_PALETTES,
  UNIT_TYPES,
  TOWER_TYPES,
  UPGRADE_DEFS,
  getUpgradeCost,
  MAX_ARMY_SIZE,
  MATCH_DURATION,
  DEFAULT_ADMIN_KEY,
  TD_MAX_TEAM,
  COSMETIC_CATALOG
} from './shared/constants.js';
import { GameEngine } from './shared/engine.js';
import { GameRenderer } from './renderer.js';
import { SoundManager } from './audio.js';
import { AccountManager } from './account.js';

const canvas = document.getElementById('gameCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');
const renderer = new GameRenderer(canvas, minimapCanvas);
const sound = new SoundManager();
const accountMgr = new AccountManager();

// Core UI Elements
const lobbyOverlay = document.getElementById('lobbyOverlay');
const deathOverlay = document.getElementById('deathOverlay');
const hud = document.getElementById('hud');
const nicknameInput = document.getElementById('nicknameInput');
const modePicker = document.getElementById('modePicker');
const modeDescText = document.getElementById('modeDescText');
const heroPicker = document.getElementById('heroPicker');
const colorPicker = document.getElementById('colorPicker');
const playBtn = document.getElementById('playBtn');
const respawnBtn = document.getElementById('respawnBtn');
const backLobbyBtn = document.getElementById('backLobbyBtn');
const connStatus = document.getElementById('connectionStatus');
const hudModeBadge = document.getElementById('hudModeBadge');

// Career Stats UI
const careerBestScore = document.getElementById('careerBestScore');
const careerTotalGold = document.getElementById('careerTotalGold');
const careerTotalKills = document.getElementById('careerTotalKills');

// HUD Stat Pills
const hudGold = document.getElementById('hudGold');
const hudGP = document.getElementById('hudGP');
const hudArmy = document.getElementById('hudArmy');
const hudKills = document.getElementById('hudKills');
const muteBtn = document.getElementById('muteBtn');
const iconSoundOn = document.getElementById('iconSoundOn');
const iconSoundOff = document.getElementById('iconSoundOff');
const mobileToggleBtn = document.getElementById('mobileToggleBtn');
const pauseBtn = document.getElementById('pauseBtn');
const leaderboardPanel = document.getElementById('leaderboardPanel');
const lbHeaderToggle = document.getElementById('lbHeaderToggle');
const leaderboardList = document.getElementById('leaderboardList');
const killFeedEl = document.getElementById('killFeed');

// Pause Overlay
const pauseOverlay = document.getElementById('pauseOverlay');
const pauseSubtitle = document.getElementById('pauseSubtitle');
const resumeBtn = document.getElementById('resumeBtn');
const pauseMuteBtn = document.getElementById('pauseMuteBtn');
const pauseLobbyBtn = document.getElementById('pauseLobbyBtn');

// Bottom Hotbar
const btnArcher = document.getElementById('btnArcher');
const btnKnight = document.getElementById('btnKnight');
const btnMage = document.getElementById('btnMage');
const btnArrowTower = document.getElementById('btnArrowTower');
const btnCannonTower = document.getElementById('btnCannonTower');
const btnAutoRecruit = document.getElementById('btnAutoRecruit');
const autoStatus = document.getElementById('autoStatus');
const dashPill = document.getElementById('dashPill');
const dashFill = document.getElementById('dashFill');

// Death Stats
const statScore = document.getElementById('statScore');
const statMaxArmy = document.getElementById('statMaxArmy');
const statKills = document.getElementById('statKills');
const statTime = document.getElementById('statTime');

// Match Timer & Mode Status & Podium
const matchTimerPill = document.getElementById('matchTimerPill');
const matchTimerText = document.getElementById('matchTimerText');
const matchNumberTag = document.getElementById('matchNumberTag');
const modeStatusPill = document.getElementById('modeStatusPill');
const modeStatusText = document.getElementById('modeStatusText');
const castleHpTrack = document.getElementById('castleHpTrack');
const castleHpFill = document.getElementById('castleHpFill');
const matchOverOverlay = document.getElementById('matchOverOverlay');
const podiumCrownIcon = document.getElementById('podiumCrownIcon');
const matchOverTitle = document.getElementById('matchOverTitle');
const matchWinnerBanner = document.getElementById('matchWinnerBanner');
const podiumList = document.getElementById('podiumList');
const nextMatchCountdown = document.getElementById('nextMatchCountdown');
const adminInstantNewMatchBtn = document.getElementById('adminInstantNewMatchBtn');

// Upgrade Panel UI
const upgradeToggleBtn = document.getElementById('upgradeToggleBtn');
const upgradeDot = document.getElementById('upgradeDot');
const upgradePanel = document.getElementById('upgradePanel');
const upgradeCloseBtn = document.getElementById('upgradeCloseBtn');
const upgGoldText = document.getElementById('upgGoldText');
const upgGPText = document.getElementById('upgGPText');
const upgTowerCount = document.getElementById('upgTowerCount');
const upgradeList = document.getElementById('upgradeList');

// Admin UI
const lobbyAdminBtn = document.getElementById('lobbyAdminBtn');
const adminToggleBtn = document.getElementById('adminToggleBtn');
const adminAuthOverlay = document.getElementById('adminAuthOverlay');
const adminKeyInput = document.getElementById('adminKeyInput');
const adminAuthError = document.getElementById('adminAuthError');
const adminCancelBtn = document.getElementById('adminCancelBtn');
const adminSubmitBtn = document.getElementById('adminSubmitBtn');
const adminPanel = document.getElementById('adminPanel');
const adminCloseBtn = document.getElementById('adminCloseBtn');
const admGodBtn = document.getElementById('admGodBtn');
const admBoostBtn = document.getElementById('admBoostBtn');
const adminBroadcastInput = document.getElementById('adminBroadcastInput');
const adminBroadcastBtn = document.getElementById('adminBroadcastBtn');
const adminPlayerList = document.getElementById('adminPlayerList');

// Mobile Touch UI
const mobileControls = document.getElementById('mobileControls');
const joystickZone = document.getElementById('joystickZone');
const joystickKnob = document.getElementById('joystickKnob');
const mobDashBtn = document.getElementById('mobDashBtn');
const mobArrowTowerBtn = document.getElementById('mobArrowTowerBtn');
const mobCannonTowerBtn = document.getElementById('mobCannonTowerBtn');
const mobUpgradeBtn = document.getElementById('mobUpgradeBtn');
const mobUpgradeDot = document.getElementById('mobUpgradeDot');
const mobArcherBtn = document.getElementById('mobArcherBtn');
const mobKnightBtn = document.getElementById('mobKnightBtn');
const mobMageBtn = document.getElementById('mobMageBtn');
const mobAutoBtn = document.getElementById('mobAutoBtn');
const mobAutoStatus = document.getElementById('mobAutoStatus');

// App State
let mode = 'local'; // 'online' or 'local'
let selectedGameMode = localStorage.getItem('squadio_mode') || 'arena';
if (!GAME_MODES[selectedGameMode]) selectedGameMode = 'arena';
let selectedHeroClass = localStorage.getItem('squadio_hero') || 'king';
if (!HERO_CLASSES[selectedHeroClass]) selectedHeroClass = 'king';
let selectedColor = TEAM_PALETTES[0].id;

let ws = null;
let localEngine = null;
let crates = [];
let latestState = null;
let myPlayerId = null;
let isPlaying = false;
let isPaused = false;
let isAdmin = false;
let adminPanelOpen = false;
let upgradePanelOpen = false;
let savedAdminKey = localStorage.getItem('squadio_admin_key') || '';

function detectDefaultTouchMode() {
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  return window.innerWidth <= 860 || (coarse && window.innerWidth <= 1024);
}
let mobileUserOverride = null; // null = auto, true/false = manual user toggle
let mobileControlsEnabled = detectDefaultTouchMode();

// Account / Auth / Quests / Cosmetic Shop DOM
const authOverlay = document.getElementById('authOverlay');
const authTabLogin = document.getElementById('authTabLogin');
const authTabRegister = document.getElementById('authTabRegister');
const authForm = document.getElementById('authForm');
const authUsernameInput = document.getElementById('authUsernameInput');
const authPasswordInput = document.getElementById('authPasswordInput');
const authErrorMsg = document.getElementById('authErrorMsg');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authGuestBtn = document.getElementById('authGuestBtn');

const accountBarLoggedIn = document.getElementById('accountBarLoggedIn');
const accountBarGuest = document.getElementById('accountBarGuest');
const lobbyHeroMini = document.getElementById('lobbyHeroMini');
const accUsernameText = document.getElementById('accUsernameText');
const accCoinsText = document.getElementById('accCoinsText');
const openQuestsBtn = document.getElementById('openQuestsBtn');
const questBadgeCount = document.getElementById('questBadgeCount');
const openShopBtn = document.getElementById('openShopBtn');
const logoutBtn = document.getElementById('logoutBtn');
const openAuthBtn = document.getElementById('openAuthBtn');
const guestPreviewShopBtn = document.getElementById('guestPreviewShopBtn');

const questsOverlay = document.getElementById('questsOverlay');
const questsCoinText = document.getElementById('questsCoinText');
const questsCloseBtn = document.getElementById('questsCloseBtn');
const questTabDaily = document.getElementById('questTabDaily');
const questTabCareer = document.getElementById('questTabCareer');
const questListEl = document.getElementById('questListEl');

const shopOverlay = document.getElementById('shopOverlay');
const shopCoinText = document.getElementById('shopCoinText');
const shopCloseBtn = document.getElementById('shopCloseBtn');
const heroPreviewCanvas = document.getElementById('heroPreviewCanvas');
const previewRarityBadge = document.getElementById('previewRarityBadge');
const previewItemTitle = document.getElementById('previewItemTitle');
const previewItemDesc = document.getElementById('previewItemDesc');
const shopToast = document.getElementById('shopToast');
const shopResetPreviewBtn = document.getElementById('shopResetPreviewBtn');
const shopCatTabs = document.getElementById('shopCatTabs');
const shopItemsGrid = document.getElementById('shopItemsGrid');

const deathRewardBox = document.getElementById('deathRewardBox');
const matchRewardBox = document.getElementById('matchRewardBox');

let authMode = 'login'; // 'login' | 'register'
let questTab = 'daily'; // 'daily' | 'career'
let shopSlot = 'outfit';
let previewCosmetics = accountMgr.getEquippedCosmetics();
let previewFocusItem = COSMETIC_CATALOG.outfit[0];
let shopToastTimer = null;
let lastRewardedMatchNumber = -1;

// Persistent Career Profile (guest fallback; logged-in users read from accountMgr)
const career = loadCareer();
function loadCareer() {
  try {
    const raw = JSON.parse(localStorage.getItem('squadio_career') || '{}');
    return {
      bestScore: Number(raw.bestScore) || 0,
      totalGold: Number(raw.totalGold) || 0,
      totalKills: Number(raw.totalKills) || 0
    };
  } catch {
    return { bestScore: 0, totalGold: 0, totalKills: 0 };
  }
}

function saveCareer(stats) {
  if (!stats) return;
  career.bestScore = Math.max(career.bestScore, Number(stats.score) || 0);
  career.totalGold += Number(stats.totalGold) || 0;
  career.totalKills += Number(stats.kills) || 0;
  localStorage.setItem('squadio_career', JSON.stringify(career));
  renderCareerUI();
}

function renderCareerUI() {
  const acc = accountMgr.getAccount();
  if (acc) {
    careerBestScore.textContent = acc.careerStats.bestScore;
    careerTotalGold.textContent = acc.careerStats.totalGold;
    careerTotalKills.textContent = acc.careerStats.kills;
  } else {
    careerBestScore.textContent = career.bestScore;
    careerTotalGold.textContent = career.totalGold;
    careerTotalKills.textContent = career.totalKills;
  }
}

function syncAccountUI() {
  const acc = accountMgr.getAccount();
  if (acc) {
    accountBarLoggedIn.classList.remove('hidden');
    accountBarGuest.classList.add('hidden');
    accUsernameText.textContent = acc.username;
    accCoinsText.textContent = acc.coins;
    questsCoinText.textContent = acc.coins;
    shopCoinText.textContent = acc.coins;

    const claimable = accountMgr.getClaimableQuestCount();
    questBadgeCount.textContent = claimable;
    questBadgeCount.classList.toggle('hidden', claimable <= 0);
  } else {
    accountBarLoggedIn.classList.add('hidden');
    accountBarGuest.classList.remove('hidden');
    questsCoinText.textContent = '0';
    shopCoinText.textContent = '0';
  }
  renderCareerUI();
}

const COIN_SVG_SM = '<svg class="inline-coin-svg" width="13" height="13" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#f59e0b" stroke="#78350f" stroke-width="2"/><circle cx="11" cy="11" r="6" fill="#fde047"/></svg>';

function setAuthTab(tab) {
  authMode = tab === 'register' ? 'register' : 'login';
  authTabLogin.classList.toggle('active', authMode === 'login');
  authTabRegister.classList.toggle('active', authMode === 'register');
  authSubmitBtn.textContent = authMode === 'register' ? 'HESAP OLUŞTUR (+150 Altın)' : 'GİRİŞ YAP';
  authErrorMsg.classList.add('hidden');
}

function openAuthModal(tab = 'login') {
  setAuthTab(tab);
  authPasswordInput.value = '';
  authErrorMsg.classList.add('hidden');
  questsOverlay.classList.add('hidden');
  shopOverlay.classList.add('hidden');
  lobbyOverlay.classList.add('hidden');
  authOverlay.classList.remove('hidden');
  setTimeout(() => authUsernameInput.focus(), 40);
}

function finishAuthToLobby() {
  authOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  const acc = accountMgr.getAccount();
  if (acc) {
    nicknameInput.value = acc.username;
    localStorage.setItem('squadio_name', acc.username);
  }
  previewCosmetics = accountMgr.getEquippedCosmetics();
  syncAccountUI();
}

authTabLogin.addEventListener('click', () => setAuthTab('login'));
authTabRegister.addEventListener('click', () => setAuthTab('register'));

authForm.addEventListener('submit', (e) => {
  e.preventDefault();
  sound.unlock();
  const u = authUsernameInput.value;
  const p = authPasswordInput.value;
  const res = authMode === 'register' ? accountMgr.register(u, p) : accountMgr.login(u, p);
  if (!res.ok) {
    authErrorMsg.textContent = res.error;
    authErrorMsg.classList.remove('hidden');
    return;
  }
  sound.playUpgrade();
  finishAuthToLobby();
});

authGuestBtn.addEventListener('click', () => {
  accountMgr.continueAsGuest();
  finishAuthToLobby();
});

openAuthBtn.addEventListener('click', () => openAuthModal('login'));
logoutBtn.addEventListener('click', () => {
  accountMgr.logout();
  syncAccountUI();
  openAuthModal('login');
});

// Quests Modal
function openQuestsModal() {
  if (!accountMgr.isLoggedIn()) {
    openAuthModal('register');
    return;
  }
  shopOverlay.classList.add('hidden');
  questsOverlay.classList.remove('hidden');
  renderQuestsModal();
}

function closeQuestsModal() {
  questsOverlay.classList.add('hidden');
}

function renderQuestsModal() {
  syncAccountUI();
  questTabDaily.classList.toggle('active', questTab === 'daily');
  questTabCareer.classList.toggle('active', questTab === 'career');

  const list = accountMgr.getQuests(questTab);
  questListEl.innerHTML = '';
  for (const q of list) {
    const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
    const isReady = q.completed && !q.claimed;
    const card = document.createElement('div');
    card.className = `quest-card${isReady ? ' ready' : q.claimed ? ' claimed' : ''}`;

    let actionHtml = `<div class="quest-reward-pill">+${q.reward} ${COIN_SVG_SM}</div>`;
    if (isReady) {
      actionHtml = `<button class="quest-claim-btn" type="button" data-claim-quest="${q.id}">ÖDÜLÜ AL (+${q.reward} Altın)</button>`;
    } else if (q.claimed) {
      actionHtml = `<div class="quest-claimed-tag">✓ Alındı</div>`;
    }

    card.innerHTML = `
      <div class="quest-left">
        <div class="quest-ico">${q.icon}</div>
        <div class="quest-info">
          <div class="quest-name">${escapeHtml(q.title)}</div>
          <div class="quest-desc">${escapeHtml(q.desc)}</div>
          <div class="quest-bar-row">
            <div class="quest-track"><div class="quest-fill" style="width:${pct}%"></div></div>
            <span class="quest-prog-txt">${q.progress} / ${q.target}</span>
          </div>
        </div>
      </div>
      <div class="quest-right">${actionHtml}</div>
    `;
    questListEl.appendChild(card);
  }
}

openQuestsBtn.addEventListener('click', openQuestsModal);
questsCloseBtn.addEventListener('click', closeQuestsModal);
questTabDaily.addEventListener('click', () => { questTab = 'daily'; renderQuestsModal(); });
questTabCareer.addEventListener('click', () => { questTab = 'career'; renderQuestsModal(); });

questListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-claim-quest]');
  if (!btn) return;
  const qid = btn.getAttribute('data-claim-quest');
  const res = accountMgr.claimQuest(qid);
  if (res.ok) {
    sound.unlock();
    sound.playUpgrade();
    renderQuestsModal();
  }
});

// Cosmetic Shop & Character Customization Modal
function showShopToast(msg, isOk = false) {
  shopToast.textContent = msg;
  shopToast.classList.remove('hidden');
  shopToast.classList.toggle('ok', isOk);
  clearTimeout(shopToastTimer);
  shopToastTimer = setTimeout(() => shopToast.classList.add('hidden'), 2600);
}

function rarityClass(r) {
  return String(r || 'Temel').toLowerCase().replace(/[^a-z]/g, '') || 'temel';
}

function updatePreviewMeta(item) {
  if (!item) return;
  previewFocusItem = item;
  previewItemTitle.textContent = item.name;
  previewItemDesc.textContent = item.desc;
  previewRarityBadge.textContent = item.rarity;
  previewRarityBadge.className = `rarity-pill ${rarityClass(item.rarity)}`;

  const eq = accountMgr.getEquippedCosmetics();
  const isDiff = Object.keys(eq).some(k => eq[k] !== previewCosmetics[k]);
  shopResetPreviewBtn.classList.toggle('hidden', !isDiff);
}

function openShopModal() {
  questsOverlay.classList.add('hidden');
  previewCosmetics = accountMgr.getEquippedCosmetics();
  const currentList = COSMETIC_CATALOG[shopSlot] || COSMETIC_CATALOG.outfit;
  const activeItem = currentList.find(i => i.id === previewCosmetics[shopSlot]) || currentList[0];
  updatePreviewMeta(activeItem);
  shopToast.classList.add('hidden');
  shopOverlay.classList.remove('hidden');
  renderShopGrid();
}

function closeShopModal() {
  shopOverlay.classList.add('hidden');
}

function renderShopGrid() {
  syncAccountUI();
  const acc = accountMgr.getAccount();
  const coins = acc ? acc.coins : 0;
  const equipped = accountMgr.getEquippedCosmetics();
  const list = COSMETIC_CATALOG[shopSlot] || [];

  shopCatTabs.querySelectorAll('.shop-cat-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-slot') === shopSlot);
  });

  shopItemsGrid.innerHTML = '';
  for (const item of list) {
    const owned = accountMgr.isOwned(shopSlot, item.id);
    const isEquipped = equipped[shopSlot] === item.id;
    const isPreviewing = previewCosmetics[shopSlot] === item.id && !isEquipped;
    const canBuy = !!acc && coins >= item.price;

    const card = document.createElement('div');
    card.className = `shop-item-card${isEquipped ? ' equipped' : isPreviewing ? ' previewing' : ''}`;

    let btnClass = 'shop-buy-btn';
    let btnLabel = `${item.price} ${COIN_SVG_SM}`;
    if (isEquipped) {
      btnClass += ' equipped-btn';
      btnLabel = '✓ Kuşanıldı';
    } else if (owned) {
      btnClass += ' equip-btn';
      btnLabel = 'Kuşan';
    } else if (!acc) {
      btnClass += ' locked-btn';
      btnLabel = `🔒 ${item.price} ${COIN_SVG_SM} (Giriş Yap)`;
    } else if (canBuy) {
      btnClass += ' can-buy';
      btnLabel = `Satın Al • ${item.price} ${COIN_SVG_SM}`;
    } else {
      btnClass += ' locked-btn';
      btnLabel = `${COIN_SVG_SM} ${item.price} Altın`;
    }

    card.innerHTML = `
      <div>
        <div class="shop-item-top">
          <span class="shop-item-ico" style="background:${item.accent}28;border-color:${item.accent}88">${item.icon}</span>
          <span class="shop-item-rar ${rarityClass(item.rarity)}">${item.rarity}</span>
        </div>
        <div class="shop-item-name" style="margin-top:6px">${escapeHtml(item.name)}</div>
        <div class="shop-item-desc">${escapeHtml(item.desc)}</div>
      </div>
      <button type="button" class="${btnClass}" data-shop-action="${item.id}">${btnLabel}</button>
    `;

    card.addEventListener('click', (ev) => {
      previewCosmetics[shopSlot] = item.id;
      updatePreviewMeta(item);
      if (ev.target && ev.target.closest('[data-shop-action]')) {
        sound.unlock();
        if (!acc && !owned) {
          showShopToast('Kostüm satın almak için hesabına giriş yap!', false);
          setTimeout(() => openAuthModal('register'), 600);
          return;
        }
        if (isEquipped) return;
        if (owned) {
          accountMgr.equipCosmetic(shopSlot, item.id);
          sound.playRecruit();
          showShopToast(`✓ ${item.name} kuşanıldı!`, true);
        } else {
          const res = accountMgr.buyCosmetic(shopSlot, item.id);
          if (!res.ok) {
            showShopToast(res.error, false);
          } else {
            sound.playUpgrade();
            showShopToast(`🎉 ${item.name} alındı ve kuşanıldı!`, true);
          }
        }
        previewCosmetics = accountMgr.getEquippedCosmetics();
        updatePreviewMeta(item);
      }
      renderShopGrid();
    });

    shopItemsGrid.appendChild(card);
  }
}

openShopBtn.addEventListener('click', openShopModal);
guestPreviewShopBtn.addEventListener('click', openShopModal);
shopCloseBtn.addEventListener('click', closeShopModal);
shopResetPreviewBtn.addEventListener('click', () => {
  previewCosmetics = accountMgr.getEquippedCosmetics();
  const list = COSMETIC_CATALOG[shopSlot] || [];
  updatePreviewMeta(list.find(i => i.id === previewCosmetics[shopSlot]) || list[0]);
  renderShopGrid();
});

shopCatTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-slot]');
  if (!btn) return;
  shopSlot = btn.getAttribute('data-slot');
  const list = COSMETIC_CATALOG[shopSlot] || [];
  updatePreviewMeta(list.find(i => i.id === previewCosmetics[shopSlot]) || list[0]);
  renderShopGrid();
});

function renderRewardBox(containerEl, rewardInfo) {
  if (!containerEl) return;
  if (!accountMgr.isLoggedIn()) {
    containerEl.classList.remove('hidden');
    containerEl.innerHTML = `
      <div class="reward-headline">${COIN_SVG_SM} Hesabına giriş yaparsan her maçtan Hazine Altını kazanırsın!</div>
      <button type="button" class="reward-quest-cta" data-open-auth-reward="1">Giriş Yap / Kayıt Ol (+150 Altın)</button>
    `;
    return;
  }
  if (!rewardInfo) {
    containerEl.classList.add('hidden');
    return;
  }
  containerEl.classList.remove('hidden');
  const tags = rewardInfo.breakdown.map(t => `<span>${escapeHtml(t)}</span>`).join('');
  const questBtn = rewardInfo.claimableQuests > 0
    ? `<button type="button" class="reward-quest-cta" data-open-quests-reward="1">📜 ${rewardInfo.claimableQuests} Görev Ödülü Hazır! Al</button>`
    : '';
  containerEl.innerHTML = `
    <div class="reward-headline">+${rewardInfo.totalCoins} Hazine Altını Kazandın! (Toplam: ${rewardInfo.newBalance} ${COIN_SVG_SM})</div>
    <div class="reward-tags">${tags}</div>
    ${questBtn}
  `;
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-quests-reward]')) {
    deathOverlay.classList.add('hidden');
    matchOverOverlay.classList.add('hidden');
    leaveToLobby();
    openQuestsModal();
  } else if (e.target.closest('[data-open-auth-reward]')) {
    deathOverlay.classList.add('hidden');
    matchOverOverlay.classList.add('hidden');
    leaveToLobby();
    openAuthModal('register');
  }
});

// Initial screen: show Login/Register screen first if user hasn't signed in or picked guest yet
if (!accountMgr.hasChosenEntry()) {
  lobbyOverlay.classList.add('hidden');
  authOverlay.classList.remove('hidden');
} else {
  const acc = accountMgr.getAccount();
  if (acc) {
    nicknameInput.value = acc.username;
    localStorage.setItem('squadio_name', acc.username);
  }
}
syncAccountUI();

// Restore nickname (for guest)
if (!nicknameInput.value) {
  nicknameInput.value = localStorage.getItem('squadio_name') || '';
}

// Build Lobby Selectors (Game Modes, Hero Classes, Colors)
function buildLobbySelectors() {
  modePicker.innerHTML = '';
  for (const gm of Object.values(GAME_MODES)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `pick-card${gm.id === selectedGameMode ? ' selected' : ''}`;
    card.innerHTML = `
      <span class="pick-icon">${gm.icon}</span>
      <span class="pick-name">${gm.short}</span>
      <span class="pick-sub">${gm.id === 'td' ? '10 Kişi Co-op' : gm.id === 'royale' ? 'Son Kalan' : '10 Dk'}</span>
    `;
    card.addEventListener('click', () => selectLobbyMode(gm.id));
    modePicker.appendChild(card);
  }
  modeDescText.textContent = GAME_MODES[selectedGameMode].desc;

  heroPicker.innerHTML = '';
  for (const hc of Object.values(HERO_CLASSES)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `pick-card${hc.id === selectedHeroClass ? ' selected' : ''}`;
    card.innerHTML = `
      <span class="pick-icon">${hc.icon}</span>
      <span class="pick-name">${hc.name}</span>
      <span class="pick-sub">${hc.hp} HP • ${hc.damage} Hasar</span>
    `;
    card.addEventListener('click', () => {
      selectedHeroClass = hc.id;
      localStorage.setItem('squadio_hero', hc.id);
      buildLobbySelectors();
    });
    heroPicker.appendChild(card);
  }
}

function selectLobbyMode(gmId) {
  if (!GAME_MODES[gmId]) return;
  selectedGameMode = gmId;
  localStorage.setItem('squadio_mode', gmId);
  killFeedEl.innerHTML = '';
  buildLobbySelectors();

  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'selectMode', mode: gmId }));
  } else if (localEngine) {
    localEngine.setGameMode(gmId);
    crates = localEngine.crates;
  }
}

const PALETTE_BY_ID = new Map(TEAM_PALETTES.map(p => [p.id, p]));
for (const pal of TEAM_PALETTES) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `color-swatch${pal.id === selectedColor ? ' selected' : ''}`;
  el.style.background = `linear-gradient(135deg, ${pal.light}, ${pal.main})`;
  el.title = pal.name;
  el.addEventListener('click', () => {
    selectedColor = pal.id;
    document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
    el.classList.add('selected');
  });
  colorPicker.appendChild(el);
}
buildLobbySelectors();

// Build Upgrade Cards Once (updated cleanly without losing click responsiveness)
const upgRefs = {};
for (const def of Object.values(UPGRADE_DEFS)) {
  const card = document.createElement('div');
  card.className = 'upg-card';
  card.innerHTML = `
    <div class="upg-top">
      <span class="upg-name">${def.icon} ${def.name}</span>
      <span class="upg-lv" id="upgLv_${def.id}">Lv 1 / ${def.maxLevel}</span>
    </div>
    <div class="upg-desc">${def.desc}</div>
    <div class="upg-pips" id="upgPips_${def.id}">
      ${Array.from({ length: def.maxLevel }, () => '<span class="upg-pip"></span>').join('')}
    </div>
    <button type="button" class="upg-buy-btn" id="upgBtn_${def.id}">Yükselt</button>
  `;
  const btn = card.querySelector(`#upgBtn_${def.id}`);
  btn.addEventListener('click', () => sendBuyUpgrade(def.id));
  upgradeList.appendChild(card);
  upgRefs[def.id] = {
    lvEl: card.querySelector(`#upgLv_${def.id}`),
    pipsEl: card.querySelector(`#upgPips_${def.id}`),
    btn
  };
}

// Input State (Mouse + WASD + Mobile Virtual Joystick!)
const keys = new Set();
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let mouseActive = false;
let pendingDash = false;
const joystick = { active: false, pointerId: null, dx: 0, dy: 0 };

window.addEventListener('mousemove', (e) => {
  if (e.target && e.target.closest && e.target.closest('.side-panel, .mobile-controls, .hud-bottom-center')) return;
  mouseX = e.clientX;
  mouseY = e.clientY;
  mouseActive = true;
});

// Multi-touch & Pointer Virtual Joystick
function updateJoystickFromPoint(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = 44;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joystick.dx = dx / maxR;
  joystick.dy = dy / maxR;
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
}

function resetJoystick() {
  joystick.active = false;
  joystick.pointerId = null;
  joystick.dx = 0;
  joystick.dy = 0;
  joystickKnob.style.transform = 'translate(0px, 0px)';
}

joystickZone.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joystickZone.setPointerCapture(e.pointerId);
  joystick.active = true;
  joystick.pointerId = e.pointerId;
  mouseActive = false;
  updateJoystickFromPoint(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointermove', (e) => {
  if (!joystick.active || e.pointerId !== joystick.pointerId) return;
  e.preventDefault();
  updateJoystickFromPoint(e.clientX, e.clientY);
});

joystickZone.addEventListener('pointerup', (e) => {
  if (e.pointerId === joystick.pointerId) resetJoystick();
});
joystickZone.addEventListener('pointercancel', (e) => {
  if (e.pointerId === joystick.pointerId) resetJoystick();
});

mobDashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pendingDash = true; });
mobArrowTowerBtn.addEventListener('click', () => sendPlaceTower('arrow'));
mobCannonTowerBtn.addEventListener('click', () => sendPlaceTower('cannon'));
mobUpgradeBtn.addEventListener('click', () => setUpgradePanelOpen(!upgradePanelOpen));
mobArcherBtn.addEventListener('click', () => sendRecruit('archer'));
mobKnightBtn.addEventListener('click', () => sendRecruit('knight'));
mobMageBtn.addEventListener('click', () => sendRecruit('mage'));
mobAutoBtn.addEventListener('click', () => sendToggleAuto());

function syncMobileVisibility(isMatchStart = false) {
  const show = isPlaying && mobileControlsEnabled;
  mobileControls.classList.toggle('hidden', !show);
  hud.classList.toggle('touch-active', show);
  mobileToggleBtn.classList.toggle('active', mobileControlsEnabled);
  if (isMatchStart && window.innerWidth <= 860) {
    leaderboardPanel.classList.add('collapsed');
  } else if (isMatchStart && window.innerWidth > 860) {
    leaderboardPanel.classList.remove('collapsed');
  }
}

mobileToggleBtn.addEventListener('click', () => {
  mobileControlsEnabled = !mobileControlsEnabled;
  mobileUserOverride = mobileControlsEnabled;
  syncMobileVisibility();
});

lbHeaderToggle.addEventListener('click', () => {
  leaderboardPanel.classList.toggle('collapsed');
  if (!leaderboardPanel.classList.contains('collapsed') && latestState) {
    updateHUD(latestState);
  }
});

function syncMuteUI(muted) {
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
  pauseMuteBtn.textContent = muted ? '🔇 Ses: Kapalı' : '🔊 Ses: Açık';
}

function toggleSoundMute() {
  sound.unlock();
  const muted = sound.toggleMute();
  syncMuteUI(muted);
}

function setPaused(paused) {
  if (!isPlaying && paused) return;
  isPaused = !!paused;
  if (isPaused) {
    keys.clear();
    resetJoystick();
    setUpgradePanelOpen(false);
    setAdminPanelOpen(false);
    pauseSubtitle.textContent = mode === 'online'
      ? 'Çok oyunculu maç arka planda devam eder. İstersen lobiye dönebilirsin.'
      : 'Oyun duraklatıldı. Kaldığın yerden devam edebilir veya lobiye dönebilirsin.';
  }
  pauseOverlay.classList.toggle('hidden', !isPaused);
}

function leaveToLobby() {
  setPaused(false);
  isPlaying = false;
  setUpgradePanelOpen(false);
  setAdminPanelOpen(false);
  keys.clear();
  resetJoystick();
  killFeedEl.innerHTML = '';

  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'leave' }));
  } else if (localEngine && myPlayerId) {
    localEngine.removePlayer(myPlayerId);
  }
  myPlayerId = null;

  syncMobileVisibility();
  hud.classList.add('hidden');
  deathOverlay.classList.add('hidden');
  matchOverOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
}

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    onAdminButtonClick();
    return;
  }

  const active = document.activeElement;
  if (active === authUsernameInput || active === authPasswordInput) {
    return;
  }
  if (active === nicknameInput) {
    if (e.key === 'Enter') startGame();
    return;
  }
  if (active === adminKeyInput) {
    if (e.key === 'Enter') submitAdminKey();
    if (e.key === 'Escape') closeAdminAuth();
    return;
  }
  if (active === adminBroadcastInput) {
    if (e.key === 'Enter') sendAdminBroadcast();
    if (e.key === 'Escape') adminBroadcastInput.blur();
    return;
  }

  if (e.key === 'Escape') {
    if (!questsOverlay.classList.contains('hidden')) {
      closeQuestsModal();
      return;
    }
    if (!shopOverlay.classList.contains('hidden')) {
      closeShopModal();
      return;
    }
    if (!adminAuthOverlay.classList.contains('hidden')) {
      closeAdminAuth();
      return;
    }
    if (isPlaying) {
      e.preventDefault();
      if (upgradePanelOpen) {
        setUpgradePanelOpen(false);
      } else if (adminPanelOpen) {
        setAdminPanelOpen(false);
      } else {
        setPaused(!isPaused);
      }
    }
    return;
  }

  const k = e.key.toLowerCase();
  keys.add(k);

  if (!isPlaying) {
    if (!authOverlay.classList.contains('hidden') || !questsOverlay.classList.contains('hidden') || !shopOverlay.classList.contains('hidden')) return;
    if (e.key === 'Enter' && !lobbyOverlay.classList.contains('hidden')) startGame();
    if (e.key === 'Enter' && !deathOverlay.classList.contains('hidden')) startGame();
    return;
  }

  if (isPaused) return;

  if (e.code === 'Space') {
    e.preventDefault();
    pendingDash = true;
  } else if (k === '1') {
    sendRecruit('archer');
  } else if (k === '2') {
    sendRecruit('knight');
  } else if (k === '3') {
    sendRecruit('mage');
  } else if (k === '4') {
    sendPlaceTower('arrow');
  } else if (k === '5') {
    sendPlaceTower('cannon');
  } else if (k === 'u') {
    setUpgradePanelOpen(!upgradePanelOpen);
  } else if (k === 'q' || k === 'r') {
    sendToggleAuto();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener('blur', () => {
  keys.clear();
  resetJoystick();
});

// Button Click Listeners
btnArcher.addEventListener('click', () => sendRecruit('archer'));
btnKnight.addEventListener('click', () => sendRecruit('knight'));
btnMage.addEventListener('click', () => sendRecruit('mage'));
btnArrowTower.addEventListener('click', () => sendPlaceTower('arrow'));
btnCannonTower.addEventListener('click', () => sendPlaceTower('cannon'));
btnAutoRecruit.addEventListener('click', () => sendToggleAuto());
dashPill.addEventListener('click', () => { if (isPlaying && !isPaused) pendingDash = true; });

upgradeToggleBtn.addEventListener('click', () => setUpgradePanelOpen(!upgradePanelOpen));
upgradeCloseBtn.addEventListener('click', () => setUpgradePanelOpen(false));

muteBtn.addEventListener('click', toggleSoundMute);
pauseBtn.addEventListener('click', () => setPaused(!isPaused));
resumeBtn.addEventListener('click', () => setPaused(false));
pauseMuteBtn.addEventListener('click', toggleSoundMute);
pauseLobbyBtn.addEventListener('click', leaveToLobby);

playBtn.addEventListener('click', startGame);
respawnBtn.addEventListener('click', startGame);
backLobbyBtn.addEventListener('click', () => {
  deathOverlay.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
});

// Admin UI Listeners
lobbyAdminBtn.addEventListener('click', onAdminButtonClick);
adminToggleBtn.addEventListener('click', onAdminButtonClick);
adminCloseBtn.addEventListener('click', () => setAdminPanelOpen(false));
adminCancelBtn.addEventListener('click', closeAdminAuth);
adminSubmitBtn.addEventListener('click', submitAdminKey);
adminBroadcastBtn.addEventListener('click', sendAdminBroadcast);
adminInstantNewMatchBtn.addEventListener('click', () => dispatchAdminAction('resetMatch'));

adminPanel.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-adm]');
  if (btn) {
    const act = btn.getAttribute('data-adm');
    if (act === 'modeArena') switchModeAsAdmin('arena');
    else if (act === 'modeRoyale') switchModeAsAdmin('royale');
    else if (act === 'modeTD') switchModeAsAdmin('td');
    else if (act === 'giveGold') dispatchAdminAction('giveGold', { amount: 500 });
    else if (act === 'giveGP') dispatchAdminAction('giveGP', { amount: 500 });
    else if (act === 'maxUpgrades') dispatchAdminAction('maxUpgrades');
    else if (act === 'healFull') dispatchAdminAction('healFull');
    else if (act === 'spawnArchers') dispatchAdminAction('spawnUnits', { unitType: 'archer', count: 5 });
    else if (act === 'spawnKnights') dispatchAdminAction('spawnUnits', { unitType: 'knight', count: 3 });
    else if (act === 'spawnMages') dispatchAdminAction('spawnUnits', { unitType: 'mage', count: 3 });
    else if (act === 'fillArmy') dispatchAdminAction('fillArmy');
    else if (act === 'toggleGod') dispatchAdminAction('toggleGod');
    else if (act === 'toggleBoost') dispatchAdminAction('toggleBoost');
    else if (act === 'addTime') dispatchAdminAction('addTime', { seconds: 120 });
    else if (act === 'set10Min') dispatchAdminAction('setTime', { seconds: MATCH_DURATION });
    else if (act === 'set15Sec') dispatchAdminAction('setTime', { seconds: 15 });
    else if (act === 'resetMatch') dispatchAdminAction('resetMatch');
    else if (act === 'spawnBoss') dispatchAdminAction('spawnBoss');
    else if (act === 'nextWave') dispatchAdminAction('nextWave');
    else if (act === 'shrinkStorm') dispatchAdminAction('shrinkStorm');
    else if (act === 'spawnBots') dispatchAdminAction('spawnBots', { count: 3 });
    else if (act === 'clearBots') dispatchAdminAction('clearBots');
    return;
  }
  const smite = e.target.closest('[data-smite]');
  if (smite) {
    dispatchAdminAction('smitePlayer', { targetId: smite.getAttribute('data-smite') });
  }
});

function switchModeAsAdmin(newMode) {
  selectedGameMode = newMode;
  localStorage.setItem('squadio_mode', newMode);
  buildLobbySelectors();
  dispatchAdminAction('setMode', { mode: newMode });
}

function setUpgradePanelOpen(open) {
  upgradePanelOpen = !!open;
  if (upgradePanelOpen && adminPanelOpen) setAdminPanelOpen(false);
  upgradePanel.classList.toggle('hidden', !upgradePanelOpen);
  upgradeToggleBtn.classList.toggle('active', upgradePanelOpen);
}

function updateAdminBadges() {
  lobbyAdminBtn.classList.toggle('active', isAdmin);
  lobbyAdminBtn.textContent = isAdmin ? '🛡️ Admin Aktif' : '🛡️ Admin Girişi';
  adminToggleBtn.classList.toggle('active', isAdmin && adminPanelOpen);
  adminInstantNewMatchBtn.classList.toggle('hidden', !isAdmin);
}

function setAdminPanelOpen(open) {
  adminPanelOpen = open && isAdmin;
  if (adminPanelOpen && upgradePanelOpen) setUpgradePanelOpen(false);
  adminPanel.classList.toggle('hidden', !adminPanelOpen);
  updateAdminBadges();
}

function onAdminButtonClick() {
  if (isAdmin) {
    if (isPlaying) setAdminPanelOpen(!adminPanelOpen);
    else lobbyAdminBtn.textContent = '🛡️ Admin Aktif (Oyunda F2)';
    return;
  }
  adminAuthError.classList.add('hidden');
  adminKeyInput.value = '';
  adminAuthOverlay.classList.remove('hidden');
  setTimeout(() => adminKeyInput.focus(), 30);
}

function closeAdminAuth() {
  adminAuthOverlay.classList.add('hidden');
}

function applyAdminAuth(key, silent = false) {
  const cleanKey = (key || '').trim();
  if (!cleanKey) return;

  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'adminAuth', key: cleanKey }));
    savedAdminKey = cleanKey;
  } else {
    const ok = cleanKey === DEFAULT_ADMIN_KEY;
    handleAdminAuthResult(ok, cleanKey, silent);
  }
}

function handleAdminAuthResult(ok, keyUsed = savedAdminKey, silent = false) {
  if (ok) {
    isAdmin = true;
    localStorage.setItem('squadio_admin_key', keyUsed);
    if (mode === 'local' && localEngine && myPlayerId) {
      const me = localEngine.players.get(myPlayerId);
      if (me) me.isAdmin = true;
    }
    closeAdminAuth();
    updateAdminBadges();
    if (isPlaying && !silent) setAdminPanelOpen(true);
  } else if (!silent) {
    adminAuthError.classList.remove('hidden');
  }
}

function submitAdminKey() {
  applyAdminAuth(adminKeyInput.value, false);
}

function dispatchAdminAction(action, payload = {}) {
  if (!isAdmin) return;
  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'adminAction', action, payload }));
  } else if (localEngine) {
    localEngine.executeAdminAction(myPlayerId, action, payload);
  }
}

function sendAdminBroadcast() {
  const text = adminBroadcastInput.value.trim();
  if (!text) return;
  dispatchAdminAction('broadcast', { text });
  adminBroadcastInput.value = '';
  adminBroadcastInput.blur();
}

window.addEventListener('resize', () => {
  renderer.resize();
  if (mobileUserOverride === null) {
    const autoTouch = detectDefaultTouchMode();
    if (autoTouch !== mobileControlsEnabled) {
      mobileControlsEnabled = autoTouch;
      syncMobileVisibility(true);
    }
  }
});
renderer.resize();

// Network or Instant Local Engine
function initNetworkOrLocal() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  let settled = false;

  const fallbackToLocal = () => {
    if (settled) return;
    settled = true;
    mode = 'local';
    if (!localEngine) {
      localEngine = new GameEngine(selectedGameMode, { mobilePerf: renderer.isMobile });
      crates = localEngine.crates;
    }
    connStatus.textContent = '⚡ Hızlı Arena Modu (Botlar & Tüm Modlar Aktif)';
    connStatus.classList.remove('online');
    if (savedAdminKey) applyAdminAuth(savedAdminKey, true);
  };

  if (
    location.protocol === 'file:' ||
    location.hostname.endsWith('.github.io') ||
    location.hostname === 'appassets.androidplatform.net'
  ) {
    fallbackToLocal();
    return;
  }

  try {
    const socket = new WebSocket(`${proto}//${location.host}`);
    const timeout = setTimeout(() => {
      if (!settled) {
        try { socket.close(); } catch {}
        fallbackToLocal();
      }
    }, 1100);

    socket.addEventListener('open', () => {
      clearTimeout(timeout);
      settled = true;
      mode = 'online';
      ws = socket;
      connStatus.textContent = '🟢 Canlı Çok Oyunculu Sunucu Bağlı';
      connStatus.classList.add('online');
      ws.send(JSON.stringify({ type: 'selectMode', mode: selectedGameMode }));
      if (savedAdminKey) applyAdminAuth(savedAdminKey, true);
    });

    socket.addEventListener('message', (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }

      if (msg.type === 'init') {
        crates = msg.crates || [];
      } else if (msg.type === 'adminAuthResult') {
        handleAdminAuthResult(!!msg.ok, savedAdminKey, false);
      } else if (msg.type === 'joined') {
        myPlayerId = msg.playerId;
        if (msg.mode) selectedGameMode = msg.mode;
      } else if (msg.type === 'state') {
        latestState = msg.state;
        handleEvents(msg.state.events);
      } else if (msg.type === 'dead') {
        showDeathScreen(msg.stats);
      }
    });

    socket.addEventListener('error', () => {
      clearTimeout(timeout);
      fallbackToLocal();
    });

    socket.addEventListener('close', () => {
      if (mode === 'online') {
        ws = null;
        settled = false;
        fallbackToLocal();
      }
    });
  } catch {
    fallbackToLocal();
  }
}

function startGame() {
  sound.unlock();
  const name = nicknameInput.value.trim() || 'Kahraman';
  localStorage.setItem('squadio_name', name);

  isPlaying = true;
  isPaused = false;
  pauseOverlay.classList.add('hidden');
  authOverlay.classList.add('hidden');
  questsOverlay.classList.add('hidden');
  shopOverlay.classList.add('hidden');
  lobbyOverlay.classList.add('hidden');
  deathOverlay.classList.add('hidden');
  deathRewardBox.classList.add('hidden');
  matchRewardBox.classList.add('hidden');
  hud.classList.remove('hidden');
  killFeedEl.innerHTML = '';
  syncMobileVisibility(true);

  const cosmetics = accountMgr.getEquippedCosmetics();

  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({
      type: 'join',
      mode: selectedGameMode,
      name,
      colorId: selectedColor,
      heroClass: selectedHeroClass,
      cosmetics
    }));
  } else {
    if (!localEngine) {
      localEngine = new GameEngine(selectedGameMode, { mobilePerf: renderer.isMobile });
      crates = localEngine.crates;
    } else if (localEngine.gameMode !== selectedGameMode) {
      localEngine.setGameMode(selectedGameMode);
      crates = localEngine.crates;
    }
    if (myPlayerId) localEngine.removePlayer(myPlayerId);
    const p = localEngine.addPlayer({
      name,
      colorId: selectedColor,
      heroClass: selectedHeroClass,
      cosmetics,
      isBot: false,
      isAdmin
    });
    myPlayerId = p.id;
  }
  updateAdminBadges();
}

function showDeathScreen(stats) {
  isPlaying = false;
  isPaused = false;
  pauseOverlay.classList.add('hidden');
  myPlayerId = null;
  setUpgradePanelOpen(false);
  setAdminPanelOpen(false);
  syncMobileVisibility();
  sound.playDeath();
  saveCareer(stats);

  const reward = accountMgr.recordMatchOutcome({
    won: false,
    podiumRank: null,
    score: stats.score ?? 0,
    kills: stats.kills ?? 0,
    skeletonKills: stats.skeletonKills ?? 0,
    bossKills: stats.bossKills ?? 0,
    maxArmy: stats.maxArmy ?? 1,
    towersBuilt: stats.towersBuilt ?? 0,
    highestUpgradeLv: stats.highestUpgradeLv ?? 1,
    totalGold: stats.totalGold ?? 0,
    survivedSec: stats.survivedSec ?? 0
  });
  syncAccountUI();
  renderRewardBox(deathRewardBox, reward);

  hud.classList.add('hidden');
  deathOverlay.classList.remove('hidden');

  statScore.textContent = stats.score ?? 0;
  statMaxArmy.textContent = stats.maxArmy ?? 1;
  statKills.textContent = stats.kills ?? 0;
  statTime.textContent = `${stats.survivedSec ?? 0}sn`;
}

function sendRecruit(unitType) {
  if (!isPlaying || !myPlayerId) return;
  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'recruit', unitType }));
  } else if (localEngine) {
    localEngine.recruitUnit(myPlayerId, unitType);
  }
}

function sendPlaceTower(towerType) {
  if (!isPlaying || !myPlayerId) return;
  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'placeTower', towerType }));
  } else if (localEngine) {
    localEngine.placeTower(myPlayerId, towerType);
  }
}

function sendBuyUpgrade(upgradeId) {
  if (!isPlaying || !myPlayerId) return;
  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'upgrade', upgradeId }));
  } else if (localEngine) {
    localEngine.buyUpgrade(myPlayerId, upgradeId);
  }
}

function sendToggleAuto() {
  if (!isPlaying || !myPlayerId) return;
  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({ type: 'toggleAuto' }));
  } else if (localEngine) {
    localEngine.toggleAutoRecruit(myPlayerId);
  }
}

function computeMovementInput() {
  if (joystick.active && (Math.abs(joystick.dx) > 0.08 || Math.abs(joystick.dy) > 0.08)) {
    return { moveX: joystick.dx, moveY: joystick.dy };
  }

  let kx = 0;
  let ky = 0;
  if (keys.has('w') || keys.has('arrowup')) ky -= 1;
  if (keys.has('s') || keys.has('arrowdown')) ky += 1;
  if (keys.has('a') || keys.has('arrowleft')) kx -= 1;
  if (keys.has('d') || keys.has('arrowright')) kx += 1;

  if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky);
    return { moveX: kx / len, moveY: ky / len };
  }

  if (mouseActive && !mobileControlsEnabled) {
    const dx = mouseX - window.innerWidth / 2;
    const dy = mouseY - window.innerHeight / 2;
    const dist = Math.hypot(dx, dy);
    if (dist > 26) {
      const mag = Math.min(1, (dist - 26) / 110);
      return { moveX: (dx / dist) * mag, moveY: (dy / dist) * mag };
    }
  }

  return { moveX: 0, moveY: 0 };
}

function pushKillFeedUI(entry) {
  const item = document.createElement('div');
  item.className = 'kf-item';
  item.style.color = entry.color || '#fde68a';
  item.textContent = entry.text;
  killFeedEl.prepend(item);
  while (killFeedEl.children.length > 3) {
    killFeedEl.lastChild.remove();
  }
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transition = 'opacity 0.35s';
    setTimeout(() => item.remove(), 380);
  }, 3800);
}

function handleEvents(events) {
  if (!events || !events.length) return;
  renderer.ingestEvents(events, myPlayerId);

  for (const ev of events) {
    if (ev.type === 'matchReset') {
      killFeedEl.innerHTML = '';
    } else if (ev.type === 'killfeed') {
      pushKillFeedUI(ev.entry);
    } else if (isPlaying) {
      if (ev.type === 'pickup' && ev.playerId === myPlayerId) sound.playPickup(ev.kind);
      else if (ev.type === 'recruit' && ev.playerId === myPlayerId) sound.playRecruit();
      else if (ev.type === 'upgrade' && ev.playerId === myPlayerId) sound.playUpgrade();
      else if (ev.type === 'towerBuilt' && ev.playerId === myPlayerId) sound.playTowerBuild();
      else if (ev.type === 'dash' && ev.playerId === myPlayerId) sound.playDash();
      else if (ev.type === 'shoot' && ev.ownerId === myPlayerId) sound.playShoot(ev.kind);
      else if (ev.type === 'death' && ev.killerId === myPlayerId) sound.playKill();
    }
  }
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateHUD(state) {
  if (!state) return;

  const modeMeta = GAME_MODES[state.gameMode] || GAME_MODES.arena;
  hudModeBadge.textContent = `${modeMeta.icon} ${modeMeta.short}`;

  // 10-Min Timer & Mode Status Pill
  if (typeof state.matchTimeLeft === 'number') {
    matchTimerText.textContent = formatClock(state.matchTimeLeft);
    matchNumberTag.textContent = `Maç #${state.matchNumber || 1}`;
    matchTimerPill.classList.toggle('urgent', state.matchTimeLeft <= 60 && state.matchState === 'playing');
  }

  if (state.gameMode === 'royale') {
    modeStatusPill.classList.remove('hidden');
    modeStatusPill.classList.add('royale');
    castleHpTrack.classList.add('hidden');
    modeStatusText.textContent = `🔥 Kalan: ${state.royaleAlive ?? 0} / ${state.royaleTotal ?? 12}`;
  } else if (state.gameMode === 'td' && state.castle) {
    modeStatusPill.classList.remove('hidden', 'royale');
    castleHpTrack.classList.remove('hidden');
    const waveTxt = state.tdNextWaveIn > 0
      ? `⏳ Dalga ${state.tdWave + 1} (${state.tdNextWaveIn}sn)`
      : `🌊 Dalga ${state.tdWave}/${state.tdMaxWaves}`;
    const castleHp = Math.round(state.castle.hp);
    modeStatusText.textContent = `🏰 Kale ${castleHp}/${state.castle.maxHp} • ${waveTxt} • 👥 ${state.tdDefenders}/${TD_MAX_TEAM}`;
    const pct = Math.max(0, Math.min(100, Math.round((castleHp / Math.max(1, state.castle.maxHp)) * 100)));
    castleHpFill.style.width = `${pct}%`;
    castleHpFill.classList.toggle('warn', pct <= 50 && pct > 25);
    castleHpFill.classList.toggle('crit', pct <= 25);
  } else {
    modeStatusPill.classList.add('hidden');
    castleHpTrack.classList.add('hidden');
  }

  // Match Over Podium
  if (state.matchState === 'ended' && state.matchResults) {
    const res = state.matchResults;
    matchOverOverlay.classList.remove('hidden');
    podiumCrownIcon.textContent = res.isVictory === false ? '💀' : '🏆';
    matchOverTitle.textContent = `MAÇ #${res.matchNumber} BİTTİ!`;
    matchWinnerBanner.textContent = res.summary || (res.winner ? `👑 Şampiyon: ${res.winner.name} (${res.winner.score} Puan)` : 'Maç Sona Erdi');
    nextMatchCountdown.textContent = state.intermissionLeft ?? 0;
    adminInstantNewMatchBtn.classList.toggle('hidden', !isAdmin);

    // Grant Victory / Podium Coin Rewards once per completed match!
    if (isPlaying && myPlayerId && res.matchNumber !== lastRewardedMatchNumber) {
      lastRewardedMatchNumber = res.matchNumber;
      const myEntry = state.players.find(p => p.id === myPlayerId);
      const rankIdx = (res.rankings || []).findIndex(r => r.id === myPlayerId);
      const podiumRank = rankIdx >= 0 ? rankIdx + 1 : null;
      const won = res.gameMode === 'td'
        ? res.isVictory !== false
        : !!(res.winner && res.winner.id === myPlayerId);

      const reward = accountMgr.recordMatchOutcome({
        won,
        podiumRank,
        score: myEntry ? myEntry.score : 0,
        kills: myEntry ? myEntry.kills : 0,
        skeletonKills: myEntry ? myEntry.skeletonKills : 0,
        bossKills: myEntry ? (myEntry.bossKills || 0) : 0,
        maxArmy: myEntry ? myEntry.maxArmy : 1,
        towersBuilt: myEntry ? (myEntry.towersBuilt || 0) : 0,
        highestUpgradeLv: myEntry ? (myEntry.highestUpgradeLv || 1) : 1,
        totalGold: myEntry ? myEntry.totalGold : 0,
        survivedSec: 60
      });
      syncAccountUI();
      renderRewardBox(matchRewardBox, reward);
    }

    podiumList.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
    (res.rankings || []).slice(0, 5).forEach((row, idx) => {
      const li = document.createElement('li');
      li.className = `podium-row${idx === 0 ? ' top1' : ''}`;
      li.innerHTML = `
        <span>${medals[idx]} ${row.isAdmin ? '🛡️ ' : ''}${escapeHtml(row.name)}</span>
        <span>${row.score} puan • ${row.army} asker</span>
      `;
      podiumList.appendChild(li);
    });
  } else {
    matchOverOverlay.classList.add('hidden');
  }

  // Leaderboard (skip DOM rebuild when collapsed on mobile!)
  if (state.leaderboard && !leaderboardPanel.classList.contains('collapsed')) {
    leaderboardList.innerHTML = '';
    state.leaderboard.forEach((row, idx) => {
      const li = document.createElement('li');
      li.className = `lb-row${row.id === myPlayerId ? ' me' : ''}`;
      const pal = PALETTE_BY_ID.get(row.colorId) || TEAM_PALETTES[0];
      const badge = row.isAdmin ? '🛡️' : '';
      li.innerHTML = `
        <span class="lb-left">
          <span class="lb-rank">${idx + 1}.</span>
          <span class="lb-dot" style="background:${pal.main}"></span>
          <span class="lb-name">${badge}${escapeHtml(row.name)}</span>
        </span>
        <span class="lb-score">${row.score}</span>
      `;
      leaderboardList.appendChild(li);
    });
  }

  if (!isPlaying || !myPlayerId) return;

  const me = state.players.find(p => p.id === myPlayerId);
  if (!me) return;

  const armySize = (me.units ? me.units.length : 0) + 1;
  const maxTowers = state.gameMode === 'td' ? 4 : 3;
  const myGold = Math.round(me.gold);
  const myGP = Math.round(me.gp);
  hudGold.textContent = myGold;
  hudGP.textContent = myGP;
  hudArmy.textContent = `${armySize} / ${MAX_ARMY_SIZE + 1}`;
  hudKills.textContent = me.kills;

  const canAddUnit = me.units.length < MAX_ARMY_SIZE;
  const affArcher = canAddUnit && myGold >= UNIT_TYPES.archer.cost;
  const affKnight = canAddUnit && myGold >= UNIT_TYPES.knight.cost;
  const affMage = canAddUnit && myGold >= UNIT_TYPES.mage.cost;
  updateActionBtn(btnArcher, affArcher);
  updateActionBtn(btnKnight, affKnight);
  updateActionBtn(btnMage, affMage);
  updateActionBtn(mobArcherBtn, affArcher);
  updateActionBtn(mobKnightBtn, affKnight);
  updateActionBtn(mobMageBtn, affMage);

  const canBuildTower = (me.towerCount || 0) < maxTowers;
  const affArrowT = canBuildTower && myGold >= TOWER_TYPES.arrow.cost;
  const affCannonT = canBuildTower && myGold >= TOWER_TYPES.cannon.cost;
  updateActionBtn(btnArrowTower, affArrowT);
  updateActionBtn(btnCannonTower, affCannonT);
  updateActionBtn(mobArrowTowerBtn, affArrowT);
  updateActionBtn(mobCannonTowerBtn, affCannonT);

  btnAutoRecruit.classList.toggle('active', !!me.autoRecruit);
  autoStatus.textContent = me.autoRecruit ? 'AÇIK' : 'KAPALI';
  mobAutoBtn.classList.toggle('active', !!me.autoRecruit);
  mobAutoStatus.textContent = me.autoRecruit ? 'AÇIK' : 'KAPALI';

  const cdPct = Math.max(0, Math.min(1, 1 - (me.dashCooldown || 0) / 3.8));
  dashFill.style.width = `${Math.round(cdPct * 100)}%`;

  // Check if any upgrade is affordable (light up notify dot!)
  let anyAffordableUpgrade = false;
  for (const def of Object.values(UPGRADE_DEFS)) {
    const lv = (me.upgrades && me.upgrades[def.id]) || 1;
    const cost = getUpgradeCost(def.id, lv);
    const canBuy = !!cost && myGold >= cost.gold && myGP >= cost.gp;
    if (canBuy) anyAffordableUpgrade = true;

    if (upgradePanelOpen) {
      const ref = upgRefs[def.id];
      ref.lvEl.textContent = `Lv ${lv} / ${def.maxLevel}`;
      const pips = ref.pipsEl.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('filled', i < lv);
      }
      if (!cost) {
        ref.btn.textContent = '★ MAKSİMUM SEVİYE';
        ref.btn.className = 'upg-buy-btn maxed';
        ref.btn.disabled = true;
      } else {
        ref.btn.textContent = `YÜKSELT (${cost.gold}g + ${cost.gp} GP)`;
        ref.btn.className = `upg-buy-btn${canBuy ? ' can-buy' : ''}`;
        ref.btn.disabled = !canBuy;
      }
    }
  }
  upgradeDot.classList.toggle('hidden', !anyAffordableUpgrade);
  mobUpgradeDot.classList.toggle('hidden', !anyAffordableUpgrade);

  if (upgradePanelOpen) {
    upgGoldText.textContent = myGold;
    upgGPText.textContent = myGP;
    upgTowerCount.textContent = `${me.towerCount || 0}/${maxTowers}`;
  }

  // Admin Panel dynamic refresh
  if (isAdmin && adminPanelOpen) {
    admGodBtn.classList.toggle('on', !!me.godMode);
    admGodBtn.textContent = `Ölümsüz: ${me.godMode ? 'ON' : 'OFF'}`;
    admBoostBtn.classList.toggle('on', !!me.adminBoost);
    admBoostBtn.textContent = `2x Güç: ${me.adminBoost ? 'ON' : 'OFF'}`;

    const others = state.players
      .filter(p => p.id !== myPlayerId)
      .sort((a, b) => b.score - a.score);
    adminPlayerList.innerHTML = '';
    others.forEach((op) => {
      const row = document.createElement('div');
      row.className = 'adm-player-row';
      row.innerHTML = `
        <span>${op.isBot ? '🤖' : '👤'} ${escapeHtml(op.name)} [${op.units.length + 1}]</span>
        <button class="adm-smite-btn" data-smite="${escapeHtml(op.id)}">Yok Et</button>
      `;
      adminPlayerList.appendChild(row);
    });
  }
}

function updateActionBtn(btn, affordable) {
  btn.classList.toggle('affordable', affordable);
  btn.classList.toggle('disabled', !affordable);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Main 60 FPS Render Loop + Fixed 30 Hz Local Simulation (silky smooth on 60Hz & 120Hz phones!)
const FIXED_SIM_DT = 1 / 30;
let lastTime = performance.now();
let netSendAccum = 0;
let hudAccum = 0;
let simAccum = 0;
let menuBgAccum = 0;
let previewAccum = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (isPlaying && myPlayerId && !isPaused) {
    const inp = computeMovementInput();
    const dash = pendingDash;
    pendingDash = false;

    if (mode === 'online' && ws && ws.readyState === 1) {
      netSendAccum += dt;
      if (netSendAccum >= 0.04 || dash) {
        netSendAccum = 0;
        ws.send(JSON.stringify({ type: 'input', moveX: inp.moveX, moveY: inp.moveY, dash }));
      }
    } else if (localEngine) {
      localEngine.setPlayerInput(myPlayerId, { moveX: inp.moveX, moveY: inp.moveY, dash });
    }
  }

  const inMobileMenu = !isPlaying && renderer.isMobile;
  if (mode === 'local' && localEngine && !(isPlaying && isPaused)) {
    simAccum += dt;
    const stepDt = inMobileMenu ? 1 / 15 : FIXED_SIM_DT;
    let steps = 0;
    while (simAccum >= stepDt && steps < 2) {
      localEngine.step(stepDt);
      simAccum -= stepDt;
      steps++;
    }
    if (simAccum > stepDt * 2) simAccum = 0;

    if (steps > 0 || !latestState) {
      latestState = localEngine.getRenderState();
      handleEvents(latestState.events);

      if (isPlaying && myPlayerId) {
        const p = localEngine.players.get(myPlayerId);
        if (p && !p.alive) {
          showDeathScreen({
            score: p.score,
            kills: p.kills,
            skeletonKills: p.skeletonKills,
            bossKills: p.bossKills || 0,
            towersBuilt: p.towersBuilt || 0,
            highestUpgradeLv: p.highestUpgradeLv || 1,
            maxArmy: p.maxArmy,
            totalGold: Math.round(p.totalGold),
            survivedSec: Math.round(localEngine.time - p.spawnTime)
          });
          localEngine.removePlayer(p.id);
        }
      }
    }
  }

  if (inMobileMenu) {
    menuBgAccum += dt;
    if (menuBgAccum >= 0.08) {
      renderer.render(latestState, crates, myPlayerId, menuBgAccum);
      menuBgAccum = 0;
    } else {
      renderer.time += dt;
    }
  } else {
    renderer.render(latestState, crates, myPlayerId, isPlaying && isPaused ? 0 : dt);
  }

  previewAccum += dt;
  if (!shopOverlay.classList.contains('hidden')) {
    if (previewAccum >= 0.033) {
      previewAccum = 0;
      renderer.renderHeroPreview(heroPreviewCanvas, {
        heroClass: selectedHeroClass,
        colorId: selectedColor,
        cosmetics: previewCosmetics
      });
    }
  } else if (!lobbyOverlay.classList.contains('hidden') && accountMgr.isLoggedIn()) {
    if (previewAccum >= 0.08) {
      previewAccum = 0;
      renderer.renderHeroPreview(lobbyHeroMini, {
        heroClass: selectedHeroClass,
        colorId: selectedColor,
        cosmetics: accountMgr.getEquippedCosmetics()
      });
    }
  }

  hudAccum += dt;
  const hudInterval = renderer.isMobile ? 0.16 : 0.12;
  if (hudAccum >= hudInterval) {
    hudAccum = 0;
    updateHUD(latestState);
  }

  requestAnimationFrame(frame);
}

initNetworkOrLocal();
requestAnimationFrame(frame);
