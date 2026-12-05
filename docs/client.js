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
  TD_MAX_TEAM
} from './shared/constants.js';
import { GameEngine } from './shared/engine.js';
import { GameRenderer } from './renderer.js';
import { SoundManager } from './audio.js';

const canvas = document.getElementById('gameCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');
const renderer = new GameRenderer(canvas, minimapCanvas);
const sound = new SoundManager();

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
const mobileToggleBtn = document.getElementById('mobileToggleBtn');
const leaderboardPanel = document.getElementById('leaderboardPanel');
const lbHeaderToggle = document.getElementById('lbHeaderToggle');
const leaderboardList = document.getElementById('leaderboardList');
const killFeedEl = document.getElementById('killFeed');

// Bottom Hotbar
const btnArcher = document.getElementById('btnArcher');
const btnKnight = document.getElementById('btnKnight');
const btnMage = document.getElementById('btnMage');
const btnArrowTower = document.getElementById('btnArrowTower');
const btnCannonTower = document.getElementById('btnCannonTower');
const btnAutoRecruit = document.getElementById('btnAutoRecruit');
const autoStatus = document.getElementById('autoStatus');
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
let isAdmin = false;
let adminPanelOpen = false;
let upgradePanelOpen = false;
let savedAdminKey = localStorage.getItem('squadio_admin_key') || '';
let mobileControlsEnabled = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 860;

// Persistent Career Profile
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
  careerBestScore.textContent = career.bestScore;
  careerTotalGold.textContent = career.totalGold;
  careerTotalKills.textContent = career.totalKills;
}
renderCareerUI();

// Restore nickname
nicknameInput.value = localStorage.getItem('squadio_name') || '';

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

function syncMobileVisibility() {
  const show = isPlaying && mobileControlsEnabled;
  mobileControls.classList.toggle('hidden', !show);
  mobileToggleBtn.classList.toggle('active', mobileControlsEnabled);
  if (window.innerWidth <= 620) {
    leaderboardPanel.classList.add('collapsed');
  }
}

mobileToggleBtn.addEventListener('click', () => {
  mobileControlsEnabled = !mobileControlsEnabled;
  syncMobileVisibility();
});

lbHeaderToggle.addEventListener('click', () => {
  leaderboardPanel.classList.toggle('collapsed');
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    onAdminButtonClick();
    return;
  }

  const active = document.activeElement;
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

  const k = e.key.toLowerCase();
  keys.add(k);

  if (!isPlaying) {
    if (e.key === 'Enter' && !lobbyOverlay.classList.contains('hidden')) startGame();
    if (e.key === 'Enter' && !deathOverlay.classList.contains('hidden')) startGame();
    return;
  }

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

// Button Click Listeners
btnArcher.addEventListener('click', () => sendRecruit('archer'));
btnKnight.addEventListener('click', () => sendRecruit('knight'));
btnMage.addEventListener('click', () => sendRecruit('mage'));
btnArrowTower.addEventListener('click', () => sendPlaceTower('arrow'));
btnCannonTower.addEventListener('click', () => sendPlaceTower('cannon'));
btnAutoRecruit.addEventListener('click', () => sendToggleAuto());

upgradeToggleBtn.addEventListener('click', () => setUpgradePanelOpen(!upgradePanelOpen));
upgradeCloseBtn.addEventListener('click', () => setUpgradePanelOpen(false));

muteBtn.addEventListener('click', () => {
  sound.unlock();
  const muted = sound.toggleMute();
  muteBtn.textContent = muted ? '🔇' : '🔊';
});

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
  if (window.innerWidth <= 860 && !mobileControlsEnabled) {
    mobileControlsEnabled = true;
    syncMobileVisibility();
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
      localEngine = new GameEngine(selectedGameMode);
      crates = localEngine.crates;
    }
    connStatus.textContent = '⚡ Hızlı Arena Modu (Botlar & Tüm Modlar Aktif)';
    connStatus.classList.remove('online');
    if (savedAdminKey) applyAdminAuth(savedAdminKey, true);
  };

  if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) {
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
  lobbyOverlay.classList.add('hidden');
  deathOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  syncMobileVisibility();

  if (mode === 'online' && ws && ws.readyState === 1) {
    ws.send(JSON.stringify({
      type: 'join',
      mode: selectedGameMode,
      name,
      colorId: selectedColor,
      heroClass: selectedHeroClass
    }));
  } else {
    if (!localEngine) {
      localEngine = new GameEngine(selectedGameMode);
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
      isBot: false,
      isAdmin
    });
    myPlayerId = p.id;
  }
  updateAdminBadges();
}

function showDeathScreen(stats) {
  isPlaying = false;
  myPlayerId = null;
  setUpgradePanelOpen(false);
  setAdminPanelOpen(false);
  syncMobileVisibility();
  sound.playDeath();
  saveCareer(stats);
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
  while (killFeedEl.children.length > 4) {
    killFeedEl.lastChild.remove();
  }
  setTimeout(() => {
    item.style.opacity = '0';
    item.style.transition = 'opacity 0.4s';
    setTimeout(() => item.remove(), 420);
  }, 4500);
}

function handleEvents(events) {
  if (!events || !events.length) return;
  renderer.ingestEvents(events, myPlayerId);

  for (const ev of events) {
    if (ev.type === 'killfeed') {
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
    modeStatusPill.textContent = `🔥 Kalan: ${state.royaleAlive ?? 0} / ${state.royaleTotal ?? 12}`;
  } else if (state.gameMode === 'td' && state.castle) {
    modeStatusPill.classList.remove('hidden', 'royale');
    const waveTxt = state.tdNextWaveIn > 0
      ? `⏳ Dalga ${state.tdWave + 1} (${state.tdNextWaveIn}sn)`
      : `🌊 Dalga ${state.tdWave}/${state.tdMaxWaves}`;
    modeStatusPill.textContent = `🏰 Kale ${state.castle.hp} HP • ${waveTxt} • 👥 ${state.tdDefenders}/${TD_MAX_TEAM}`;
  } else {
    modeStatusPill.classList.add('hidden');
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

  // Leaderboard
  if (state.leaderboard) {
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
  hudGold.textContent = me.gold;
  hudGP.textContent = me.gp;
  hudArmy.textContent = `${armySize} / ${MAX_ARMY_SIZE + 1}`;
  hudKills.textContent = me.kills;

  const canAddUnit = me.units.length < MAX_ARMY_SIZE;
  updateActionBtn(btnArcher, canAddUnit && me.gold >= UNIT_TYPES.archer.cost);
  updateActionBtn(btnKnight, canAddUnit && me.gold >= UNIT_TYPES.knight.cost);
  updateActionBtn(btnMage, canAddUnit && me.gold >= UNIT_TYPES.mage.cost);

  const canBuildTower = (me.towerCount || 0) < maxTowers;
  updateActionBtn(btnArrowTower, canBuildTower && me.gold >= TOWER_TYPES.arrow.cost);
  updateActionBtn(btnCannonTower, canBuildTower && me.gold >= TOWER_TYPES.cannon.cost);

  btnAutoRecruit.classList.toggle('active', !!me.autoRecruit);
  autoStatus.textContent = me.autoRecruit ? 'AÇIK' : 'KAPALI';

  const cdPct = Math.max(0, Math.min(1, 1 - (me.dashCooldown || 0) / 3.8));
  dashFill.style.width = `${Math.round(cdPct * 100)}%`;

  // Check if any upgrade is affordable (light up notify dot!)
  let anyAffordableUpgrade = false;
  for (const def of Object.values(UPGRADE_DEFS)) {
    const lv = (me.upgrades && me.upgrades[def.id]) || 1;
    const cost = getUpgradeCost(def.id, lv);
    const canBuy = !!cost && me.gold >= cost.gold && me.gp >= cost.gp;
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

  if (upgradePanelOpen) {
    upgGoldText.textContent = me.gold;
    upgGPText.textContent = me.gp;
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

// Main 60 FPS Loop
let lastTime = performance.now();
let netSendAccum = 0;
let hudAccum = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (isPlaying && myPlayerId) {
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

  if (mode === 'local' && localEngine) {
    localEngine.step(dt);
    latestState = localEngine.getSnapshot();
    handleEvents(latestState.events);

    if (isPlaying && myPlayerId) {
      const p = localEngine.players.get(myPlayerId);
      if (p && !p.alive) {
        showDeathScreen({
          score: p.score,
          kills: p.kills,
          skeletonKills: p.skeletonKills,
          maxArmy: p.maxArmy,
          totalGold: Math.round(p.totalGold),
          survivedSec: Math.round(localEngine.time - p.spawnTime)
        });
        localEngine.removePlayer(p.id);
      }
    }
  }

  renderer.render(latestState, crates, myPlayerId, dt);

  hudAccum += dt;
  if (hudAccum >= 0.12) {
    hudAccum = 0;
    updateHUD(latestState);
  }

  requestAnimationFrame(frame);
}

initNetworkOrLocal();
requestAnimationFrame(frame);
