import {
  WORLD_SIZE,
  TILE_SIZE,
  MATCH_DURATION,
  MATCH_INTERMISSION,
  MAX_ARMY_SIZE,
  BOT_MAX_ARMY_SIZE,
  TARGET_BOT_COUNT,
  TD_MAX_TEAM,
  TD_MAX_WAVES,
  TARGET_SKELETON_CAMPS,
  TARGET_LOOT_COUNT,
  GAME_MODES,
  HERO_CLASSES,
  TEAM_PALETTES,
  UNIT_TYPES,
  TOWER_TYPES,
  UPGRADE_DEFS,
  getUpgradeCost,
  SKELETON_STATS,
  BOT_NAMES,
  COSMETIC_CATALOG,
  sanitizeCosmetics
} from './constants.js';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class GameEngine {
  constructor(initialMode = 'arena', options = {}) {
    this.gameMode = GAME_MODES[initialMode] ? initialMode : 'arena';
    this.mobilePerf = !!options.mobilePerf;
    this.targetBots = this.mobilePerf ? 7 : TARGET_BOT_COUNT;
    this.botMaxArmy = this.mobilePerf ? 18 : BOT_MAX_ARMY_SIZE;
    this.targetCamps = this.mobilePerf ? 12 : TARGET_SKELETON_CAMPS;
    this.targetLoot = this.mobilePerf ? 65 : TARGET_LOOT_COUNT;
    this.nextId = 1;
    this.time = 0;
    this.matchNumber = 1;
    this.matchState = 'playing'; // 'playing' | 'ended'
    this.matchTimeLeft = MATCH_DURATION;
    this.intermissionLeft = 0;
    this.oneMinWarned = false;
    this.matchResults = null;

    this.crates = [];
    this._tileCount = Math.floor(WORLD_SIZE / TILE_SIZE);
    this._crateGrid = new Array(this._tileCount * this._tileCount).fill(null);
    this._cachedLeaderboard = [];
    this._lbCacheTime = -1;
    this.players = new Map();
    this.towers = new Map();
    this.skeletons = new Map();
    this.camps = [];
    this.projectiles = [];
    this.pickups = new Map();
    this.events = [];
    this.pendingEvents = [];
    this.killFeed = [];

    // Battle Royale storm state
    this.storm = null;
    this.stormTickAccum = 0;
    this.royaleStartCount = 0;

    // Tower Defense (10-player co-op) state
    this.castle = null;
    this.tdWave = 0;
    this.tdWaveCooldown = 0;
    this.tdSpawnQueue = [];
    this.tdSpawnTimer = 0;

    this._generateMap();
    this._initModeState();
    this._seedWorld();
  }

  _id(prefix = 'e') {
    return `${prefix}_${this.nextId++}`;
  }

  _initModeState() {
    this.storm = null;
    this.stormTickAccum = 0;
    this.royaleStartCount = 0;
    this.castle = null;
    this.tdWave = 0;
    this.tdWaveCooldown = 0;
    this.tdSpawnQueue = [];
    this.tdSpawnTimer = 0;

    if (this.gameMode === 'royale') {
      this.storm = {
        centerX: WORLD_SIZE / 2,
        centerY: WORLD_SIZE / 2,
        radius: WORLD_SIZE * 0.56,
        minRadius: 170,
        shrinkSpeed: 4.4,
        damagePerTick: 11
      };
    } else if (this.gameMode === 'td') {
      this.castle = {
        x: WORLD_SIZE / 2,
        y: WORLD_SIZE / 2,
        hp: 3500,
        maxHp: 3500,
        radius: 74,
        range: 380,
        attackTimer: 0,
        hitFlash: 0
      };
      this.tdWave = 0;
      this.tdWaveCooldown = 6; // 6 seconds to get ready before Wave 1
    }
  }

  setGameMode(newMode) {
    if (!GAME_MODES[newMode]) return false;
    this.gameMode = newMode;
    this.resetMatch();
    return true;
  }

  _generateMap() {
    this.crates = [];
    const tileCount = Math.floor(WORLD_SIZE / TILE_SIZE);
    this._tileCount = tileCount;
    this._crateGrid = new Array(tileCount * tileCount).fill(null);
    const occupied = new Set();

    const addBlock = (gx, gy) => {
      if (gx < 3 || gy < 3 || gx > tileCount - 4 || gy > tileCount - 4) return;
      const key = `${gx},${gy}`;
      if (occupied.has(key)) return;
      occupied.add(key);
      const crate = {
        id: this._id('c'),
        gx,
        gy,
        x: gx * TILE_SIZE,
        y: gy * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE
      };
      this.crates.push(crate);
      this._crateGrid[gy * tileCount + gx] = crate;
    };

    const patterns = [
      [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]],
      [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]],
      [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
      [[0, 0], [1, 0], [2, 0], [3, 0]],
      [[0, 0], [0, 1], [0, 2], [0, 3]],
      [[0, 0], [1, 0], [0, 1], [1, 1]],
      [[0, 0], [1, 0], [2, 0], [1, 1]]
    ];

    const zoneStep = 9;
    let seed = 4217;
    const seededRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const centerTile = Math.floor(tileCount / 2);

    for (let zx = 5; zx < tileCount - 6; zx += zoneStep) {
      for (let zy = 5; zy < tileCount - 6; zy += zoneStep) {
        const dCenter = Math.hypot(zx - centerTile, zy - centerTile);
        // Keep central fortress & 4 cardinal lanes open for TD & epic arena fights
        if (dCenter < 7.2) continue;
        if (Math.abs(zx - centerTile) < 3 || Math.abs(zy - centerTile) < 3) continue;

        const ox = zx + Math.floor(seededRand() * 3) - 1;
        const oy = zy + Math.floor(seededRand() * 3) - 1;
        const pat = patterns[Math.floor(seededRand() * patterns.length)];
        for (const [dx, dy] of pat) {
          addBlock(ox + dx, oy + dy);
        }
      }
    }
  }

  _seedWorld() {
    if (this.gameMode !== 'td') {
      for (let i = 0; i < this.targetCamps; i++) {
        this._spawnSkeletonCamp();
      }
    }
    for (let i = 0; i < this.targetLoot; i++) {
      this._spawnAmbientPickup();
    }
    const botTarget = this.gameMode === 'td' ? TD_MAX_TEAM - 1 : this.targetBots;
    for (let i = 0; i < botTarget; i++) {
      this.spawnBot();
    }
    if (this.gameMode === 'royale') {
      this.royaleStartCount = this.players.size;
    }
  }

  _isPointBlocked(x, y, margin = 40) {
    if (x < margin + TILE_SIZE || y < margin + TILE_SIZE ||
        x > WORLD_SIZE - margin - TILE_SIZE || y > WORLD_SIZE - margin - TILE_SIZE) {
      return true;
    }
    if (this.castle) {
      const r = this.castle.radius + margin;
      if (distSq(x, y, this.castle.x, this.castle.y) < r * r) return true;
    }
    const tc = this._tileCount;
    const grid = this._crateGrid;
    const minGx = Math.max(0, Math.floor((x - margin) / TILE_SIZE));
    const maxGx = Math.min(tc - 1, Math.floor((x + margin) / TILE_SIZE));
    const minGy = Math.max(0, Math.floor((y - margin) / TILE_SIZE));
    const maxGy = Math.min(tc - 1, Math.floor((y + margin) / TILE_SIZE));
    for (let gy = minGy; gy <= maxGy; gy++) {
      const row = gy * tc;
      for (let gx = minGx; gx <= maxGx; gx++) {
        const c = grid[row + gx];
        if (!c) continue;
        if (x > c.x - margin && x < c.x + c.w + margin &&
            y > c.y - margin && y < c.y + c.h + margin) {
          return true;
        }
      }
    }
    return false;
  }

  _findSafeSpawn(margin = 95, avoidPlayers = true, preferCenterRing = false) {
    let best = { x: WORLD_SIZE / 2 + 220, y: WORLD_SIZE / 2 };
    let bestMinDist = -1;

    for (let attempt = 0; attempt < 48; attempt++) {
      let x, y;
      if (preferCenterRing) {
        const a = Math.random() * Math.PI * 2;
        const r = randRange(180, 440);
        x = WORLD_SIZE / 2 + Math.cos(a) * r;
        y = WORLD_SIZE / 2 + Math.sin(a) * r;
      } else if (this.storm) {
        const a = Math.random() * Math.PI * 2;
        const r = randRange(160, Math.max(220, this.storm.radius * 0.72));
        x = this.storm.centerX + Math.cos(a) * r;
        y = this.storm.centerY + Math.sin(a) * r;
      } else {
        x = randRange(TILE_SIZE * 2.5, WORLD_SIZE - TILE_SIZE * 2.5);
        y = randRange(TILE_SIZE * 2.5, WORLD_SIZE - TILE_SIZE * 2.5);
      }

      if (this._isPointBlocked(x, y, margin)) continue;
      if (!avoidPlayers) return { x, y };

      let minD = Infinity;
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        const armyPenalty = Math.min(180, p.units.length * 6);
        const d = Math.hypot(p.x - x, p.y - y) - armyPenalty;
        if (d < minD) minD = d;
      }
      if (minD > (preferCenterRing ? 140 : 560)) return { x, y };
      if (minD > bestMinDist) {
        bestMinDist = minD;
        best = { x, y };
      }
    }
    return best;
  }

  _resolveCircleCrates(entity, radius) {
    const pad = TILE_SIZE * 1.15;
    const tc = this._tileCount;
    const grid = this._crateGrid;
    const r2 = radius * radius;

    for (let pass = 0; pass < 3; pass++) {
      let moved = false;

      const clampedX = clamp(entity.x, pad + radius, WORLD_SIZE - pad - radius);
      const clampedY = clamp(entity.y, pad + radius, WORLD_SIZE - pad - radius);
      if (clampedX !== entity.x || clampedY !== entity.y) {
        entity.x = clampedX;
        entity.y = clampedY;
        moved = true;
      }

      // Collide with Central Castle in TD mode
      if (this.castle) {
        const dx = entity.x - this.castle.x;
        const dy = entity.y - this.castle.y;
        const minDist = this.castle.radius + radius;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.001) {
          const d = Math.sqrt(d2);
          const push = minDist - d;
          entity.x += (dx / d) * push;
          entity.y += (dy / d) * push;
          moved = true;
        }
      }

      // O(1) 3x3 grid lookup around entity instead of iterating all crates!
      const minGx = Math.max(0, Math.floor((entity.x - radius) / TILE_SIZE));
      const maxGx = Math.min(tc - 1, Math.floor((entity.x + radius) / TILE_SIZE));
      const minGy = Math.max(0, Math.floor((entity.y - radius) / TILE_SIZE));
      const maxGy = Math.min(tc - 1, Math.floor((entity.y + radius) / TILE_SIZE));

      for (let gy = minGy; gy <= maxGy; gy++) {
        const row = gy * tc;
        for (let gx = minGx; gx <= maxGx; gx++) {
          const c = grid[row + gx];
          if (!c) continue;
          const closestX = clamp(entity.x, c.x, c.x + c.w);
          const closestY = clamp(entity.y, c.y, c.y + c.h);
          const dx = entity.x - closestX;
          const dy = entity.y - closestY;
          const d2 = dx * dx + dy * dy;

          if (d2 < r2) {
            moved = true;
            if (d2 > 0.0001) {
              const d = Math.sqrt(d2);
              const overlap = radius - d + 0.1;
              entity.x += (dx / d) * overlap;
              entity.y += (dy / d) * overlap;
            } else {
              const left = entity.x - c.x;
              const right = c.x + c.w - entity.x;
              const top = entity.y - c.y;
              const bottom = c.y + c.h - entity.y;
              const minEdge = Math.min(left, right, top, bottom);
              if (minEdge === left) entity.x = c.x - radius - 0.1;
              else if (minEdge === right) entity.x = c.x + c.w + radius + 0.1;
              else if (minEdge === top) entity.y = c.y - radius - 0.1;
              else entity.y = c.y + c.h + radius + 0.1;
            }
          }
        }
      }

      if (!moved) break;
    }
  }

  _pointHitsCrate(x, y) {
    if (x < TILE_SIZE || y < TILE_SIZE || x > WORLD_SIZE - TILE_SIZE || y > WORLD_SIZE - TILE_SIZE) {
      return true;
    }
    const gx = Math.floor(x / TILE_SIZE);
    const gy = Math.floor(y / TILE_SIZE);
    if (gx < 0 || gy < 0 || gx >= this._tileCount || gy >= this._tileCount) return true;
    return this._crateGrid[gy * this._tileCount + gx] !== null;
  }

  _areFriendly(playerA, playerB) {
    if (!playerA || !playerB) return false;
    if (playerA.id === playerB.id) return true;
    // In 10-player Tower Defense, all players & defender bots are allies!
    if (this.gameMode === 'td') return true;
    return false;
  }

  _getHeroEffectiveStats(player) {
    const cls = HERO_CLASSES[player.heroClass] || HERO_CLASSES.king;
    const lv = (player.upgrades && player.upgrades.hero) || 1;
    return {
      ...cls,
      maxHp: cls.hp + (lv - 1) * 55,
      damage: cls.damage + (lv - 1) * 10,
      speed: cls.speed * (1 + (lv - 1) * 0.06),
      attackCooldown: cls.attackCooldown * Math.max(0.72, 1 - (lv - 1) * 0.05)
    };
  }

  _getUnitEffectiveStats(player, unitType) {
    const base = UNIT_TYPES[unitType];
    const lv = (player.upgrades && player.upgrades[unitType]) || 1;
    if (unitType === 'knight') {
      return {
        ...base,
        level: lv,
        maxHp: base.hp + (lv - 1) * 50,
        damage: base.damage + (lv - 1) * 9,
        range: base.range + (lv - 1) * 4,
        attackCooldown: base.attackCooldown * Math.max(0.74, 1 - (lv - 1) * 0.05)
      };
    }
    if (unitType === 'archer') {
      return {
        ...base,
        level: lv,
        maxHp: base.hp + (lv - 1) * 16,
        damage: base.damage + (lv - 1) * 5,
        range: base.range + (lv - 1) * 18,
        attackCooldown: base.attackCooldown * Math.max(0.62, 1 - (lv - 1) * 0.09)
      };
    }
    if (unitType === 'mage') {
      return {
        ...base,
        level: lv,
        maxHp: base.hp + (lv - 1) * 18,
        damage: base.damage + (lv - 1) * 9,
        splashRadius: (base.splashRadius || 70) + (lv - 1) * 15,
        range: base.range + (lv - 1) * 14,
        attackCooldown: base.attackCooldown * Math.max(0.74, 1 - (lv - 1) * 0.05)
      };
    }
    return { ...base, level: 1, maxHp: base.hp };
  }

  _getTowerEffectiveStats(player, towerType) {
    const base = TOWER_TYPES[towerType] || TOWER_TYPES.arrow;
    const lv = (player && player.upgrades && player.upgrades.tower) || 1;
    return {
      ...base,
      level: lv,
      maxHp: base.hp + (lv - 1) * 130,
      damage: base.damage + (lv - 1) * 9,
      range: base.range + (lv - 1) * 22,
      attackCooldown: base.attackCooldown * Math.max(0.72, 1 - (lv - 1) * 0.05)
    };
  }

  addPlayer({ id, name, colorId, heroClass = 'king', isBot = false, isAdmin = false, cosmetics = null }) {
    // In TD mode, keep max 10 defenders by replacing a bot when a real human joins
    if (this.gameMode === 'td' && !isBot && this.players.size >= TD_MAX_TEAM) {
      for (const [pid, existing] of this.players) {
        if (existing.isBot) {
          this.removePlayer(pid);
          break;
        }
      }
    }

    const spawn = this._findSafeSpawn(110, true, this.gameMode === 'td');
    const palette = TEAM_PALETTES.find(p => p.id === colorId) || TEAM_PALETTES[0];
    const cleanName = (name || 'Kahraman').toString().trim().slice(0, 16) || 'Kahraman';
    const validClass = HERO_CLASSES[heroClass] ? heroClass : 'king';
    const clsSpec = HERO_CLASSES[validClass];

    const player = {
      id: id || this._id(isBot ? 'bot' : 'p'),
      name: cleanName,
      colorId: palette.id,
      heroClass: validClass,
      cosmetics: sanitizeCosmetics(cosmetics),
      isBot,
      isAdmin: !!isAdmin,
      godMode: false,
      adminBoost: false,
      alive: true,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2,
      hp: clsSpec.hp,
      maxHp: clsSpec.hp,
      attackTimer: 0,
      hitFlash: 0,
      lastCombatTime: 0,
      dashTimer: 0,
      dashCooldown: 0,
      boostTimer: 0,
      spawnShield: isBot ? 1.5 : 4.5,
      gold: this.gameMode === 'td' ? 110 : isBot ? Math.floor(randRange(25, 80)) : 40,
      gp: this.gameMode === 'td' ? 40 : 25, // Güçlendirme Puanı (Upgrade Points)
      totalGold: 0,
      kills: 0,
      skeletonKills: 0,
      bossKills: 0,
      towersBuilt: 0,
      highestUpgradeLv: 1,
      score: 0,
      maxArmy: 7,
      spawnTime: this.time,
      autoRecruit: true,
      upgrades: { hero: 1, knight: 1, archer: 1, mage: 1, tower: 1 },
      input: { moveX: 0, moveY: 0, dash: false },
      units: [],
      botAI: isBot ? {
        decisionTimer: 0,
        towerTimer: randRange(10, 24),
        upgradeTimer: randRange(8, 18),
        wanderAngle: Math.random() * Math.PI * 2,
        patrolAngle: Math.random() * Math.PI * 2
      } : null
    };

    const initialArchers = isBot ? Math.floor(randRange(4, 9)) : 6;
    for (let i = 0; i < initialArchers; i++) {
      this._createUnitForPlayer(player, 'archer', false);
    }
    if (!isBot) {
      this._createUnitForPlayer(player, 'knight', false);
      this._createUnitForPlayer(player, 'knight', false);
    } else if (Math.random() < 0.65) {
      const kCount = Math.floor(randRange(1, 3));
      for (let i = 0; i < kCount; i++) {
        this._createUnitForPlayer(player, 'knight', false);
      }
    }

    const initSlots = this._computeFormationSlots(player);
    player.units.forEach((u, idx) => {
      if (initSlots[idx]) {
        u.x = initSlots[idx].x;
        u.y = initSlots[idx].y;
        this._resolveCircleCrates(u, UNIT_TYPES[u.type].radius);
      }
    });

    this._recomputeScore(player);
    this.players.set(player.id, player);
    if (this.gameMode === 'royale') {
      this.royaleStartCount = Math.max(this.royaleStartCount, this.players.size);
    }
    return player;
  }

  removePlayer(id) {
    this.players.delete(id);
    for (const [tid, t] of this.towers) {
      if (t.ownerId === id) this.towers.delete(tid);
    }
  }

  spawnBot() {
    const usedNames = new Set([...this.players.values()].map(p => p.name));
    const available = BOT_NAMES.filter(n => !usedNames.has(n));
    const name = available.length > 0 ? pickRandom(available) : `Bot${Math.floor(Math.random() * 90 + 10)}`;
    const palette = this.gameMode === 'td'
      ? pickRandom([TEAM_PALETTES[0], TEAM_PALETTES[2], TEAM_PALETTES[6], TEAM_PALETTES[4]])
      : TEAM_PALETTES[1 + Math.floor(Math.random() * (TEAM_PALETTES.length - 1))];
    const heroClass = pickRandom(['king', 'king', 'ranger', 'archmage']);
    const cosmetics = Math.random() < 0.32 ? {
      outfit: pickRandom(COSMETIC_CATALOG.outfit).id,
      hat: Math.random() < 0.55 ? pickRandom(COSMETIC_CATALOG.hat).id : 'none',
      weapon: Math.random() < 0.45 ? pickRandom(COSMETIC_CATALOG.weapon).id : 'default',
      aura: Math.random() < 0.25 ? pickRandom(COSMETIC_CATALOG.aura).id : 'none'
    } : null;
    return this.addPlayer({ name, colorId: palette.id, heroClass, isBot: true, cosmetics });
  }

  setPlayerInput(playerId, input) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return;
    let mx = Number(input.moveX) || 0;
    let my = Number(input.moveY) || 0;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    p.input.moveX = mx;
    p.input.moveY = my;
    if (input.dash) p.input.dash = true;
  }

  toggleAutoRecruit(playerId) {
    const p = this.players.get(playerId);
    if (!p) return;
    p.autoRecruit = !p.autoRecruit;
  }

  _getArmyLimit(player) {
    return player && player.isBot ? this.botMaxArmy : MAX_ARMY_SIZE;
  }

  recruitUnit(playerId, type) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return false;
    const spec = UNIT_TYPES[type];
    if (!spec || type === 'hero') return false;
    if (p.units.length >= this._getArmyLimit(p)) return false;
    if (p.gold < spec.cost) return false;

    p.gold -= spec.cost;
    const u = this._createUnitForPlayer(p, type, false);
    this._recomputeScore(p);
    this._emitEvent({ type: 'recruit', playerId: p.id, unitType: type, x: u.x, y: u.y });
    return true;
  }

  buyUpgrade(playerId, upgradeId) {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return false;
    const def = UPGRADE_DEFS[upgradeId];
    if (!def) return false;

    const currentLv = p.upgrades[upgradeId] || 1;
    const cost = getUpgradeCost(upgradeId, currentLv);
    if (!cost) return false;
    if (p.gold < cost.gold || p.gp < cost.gp) return false;

    p.gold -= cost.gold;
    p.gp -= cost.gp;
    p.upgrades[upgradeId] = currentLv + 1;
    p.highestUpgradeLv = Math.max(p.highestUpgradeLv || 1, p.upgrades[upgradeId]);

    this._applyUpgradesToPlayerEntities(p, upgradeId);
    this._recomputeScore(p);
    this._emitEvent({
      type: 'upgrade',
      playerId: p.id,
      upgradeId,
      level: p.upgrades[upgradeId],
      x: p.x,
      y: p.y
    });
    if (!p.isBot && upgradeId === 'knight' && p.upgrades.knight === 3) {
      this._pushKillFeed(`🛡️ ${p.name}, Altın Paladin Şövalyelerini açtı!`, '#fbbf24');
    }
    return true;
  }

  _applyUpgradesToPlayerEntities(p, upgradeId) {
    if (!upgradeId || upgradeId === 'hero') {
      const hs = this._getHeroEffectiveStats(p);
      const diff = hs.maxHp - p.maxHp;
      p.maxHp = hs.maxHp;
      p.hp = Math.min(p.maxHp, p.hp + Math.max(40, diff));
    }
    if (!upgradeId || upgradeId === 'knight' || upgradeId === 'archer' || upgradeId === 'mage') {
      for (const u of p.units) {
        if (upgradeId && u.type !== upgradeId) continue;
        const us = this._getUnitEffectiveStats(p, u.type);
        const diff = us.maxHp - u.maxHp;
        u.level = us.level;
        u.maxHp = us.maxHp;
        u.hp = Math.min(u.maxHp, u.hp + Math.max(20, diff));
      }
    }
    if (!upgradeId || upgradeId === 'tower') {
      for (const t of this.towers.values()) {
        if (t.ownerId !== p.id) continue;
        const ts = this._getTowerEffectiveStats(p, t.type);
        const diff = ts.maxHp - t.maxHp;
        t.level = ts.level;
        t.maxHp = ts.maxHp;
        t.hp = Math.min(t.maxHp, t.hp + Math.max(60, diff));
      }
    }
  }

  placeTower(playerId, towerType = 'arrow') {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return false;
    const baseSpec = TOWER_TYPES[towerType];
    if (!baseSpec) return false;

    const maxTowers = this.gameMode === 'td' ? 4 : 3;
    let ownedCount = 0;
    for (const t of this.towers.values()) {
      if (t.ownerId === p.id) ownedCount++;
    }
    if (ownedCount >= maxTowers) return false;
    if (p.gold < baseSpec.cost) return false;

    // Place slightly ahead of hero or find nearby open spot
    let tx = p.x + Math.cos(p.facing) * 68;
    let ty = p.y + Math.sin(p.facing) * 68;
    if (this._isTowerSpotBlocked(tx, ty)) {
      let found = false;
      for (let a = 0; a < 8; a++) {
        const ang = p.facing + (a / 8) * Math.PI * 2;
        const cx = p.x + Math.cos(ang) * 76;
        const cy = p.y + Math.sin(ang) * 76;
        if (!this._isTowerSpotBlocked(cx, cy)) {
          tx = cx;
          ty = cy;
          found = true;
          break;
        }
      }
      if (!found) return false;
    }

    p.gold -= baseSpec.cost;
    const ts = this._getTowerEffectiveStats(p, towerType);
    const tower = {
      id: this._id('tw'),
      type: towerType,
      ownerId: p.id,
      ownerName: p.name,
      colorId: p.colorId,
      level: ts.level,
      x: tx,
      y: ty,
      angle: p.facing,
      hp: ts.maxHp,
      maxHp: ts.maxHp,
      attackTimer: 0.2,
      hitFlash: 0,
      recoil: 0
    };
    this.towers.set(tower.id, tower);
    p.towersBuilt = (p.towersBuilt || 0) + 1;
    this._recomputeScore(p);
    this._emitEvent({ type: 'towerBuilt', playerId: p.id, towerType, x: tx, y: ty });
    return true;
  }

  _isTowerSpotBlocked(x, y) {
    if (this._isPointBlocked(x, y, 36)) return true;
    for (const t of this.towers.values()) {
      if (distSq(x, y, t.x, t.y) < 76 * 76) return true;
    }
    return false;
  }

  _createUnitForPlayer(player, type, instantSlot = false) {
    const spec = this._getUnitEffectiveStats(player, type);
    const u = {
      id: this._id('u'),
      type,
      level: spec.level || 1,
      x: player.x + randRange(-25, 25),
      y: player.y + randRange(-25, 25),
      vx: 0,
      vy: 0,
      facing: player.facing,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      attackTimer: randRange(0, spec.attackCooldown * 0.5),
      hitFlash: 0,
      recoil: 0
    };
    player.units.push(u);
    if (player.units.length + 1 > player.maxArmy) {
      player.maxArmy = player.units.length + 1;
    }
    if (instantSlot) {
      const slots = this._computeFormationSlots(player);
      const slot = slots[player.units.length - 1];
      if (slot) {
        u.x = slot.x;
        u.y = slot.y;
        this._resolveCircleCrates(u, UNIT_TYPES[type].radius);
      }
    }
    return u;
  }

  _computeFormationSlots(player) {
    // King (Hero) stands right in the CENTER, surrounded by INFINITE dynamic concentric rings:
    // Innermost: Mages -> Middle: Archers -> Outermost: Knights (shield wall)
    const mages = [];
    const archers = [];
    const knights = [];
    player.units.forEach((u, idx) => {
      if (u.type === 'mage') mages.push(idx);
      else if (u.type === 'knight') knights.push(idx);
      else archers.push(idx);
    });

    const ordered = [...mages, ...archers, ...knights];
    const slots = new Array(player.units.length);

    let cursor = 0;
    let rIdx = 0;
    while (cursor < ordered.length) {
      const radius = 50 + rIdx * 38;
      const capacity = rIdx === 0 ? 8 : Math.max(12, Math.floor((2 * Math.PI * radius) / 37));
      const remaining = ordered.length - cursor;
      const count = Math.min(capacity, remaining);
      const angleOffset = player.facing + (rIdx % 2 === 1 ? Math.PI / count : 0);

      for (let i = 0; i < count; i++) {
        const unitIdx = ordered[cursor++];
        const angle = angleOffset + (i / count) * Math.PI * 2;
        const slot = {
          x: player.x + Math.cos(angle) * radius,
          y: player.y + Math.sin(angle) * radius
        };
        this._resolveCircleCrates(slot, 16);
        slots[unitIdx] = slot;
      }
      rIdx++;
    }

    return slots;
  }

  _spawnSkeletonCamp(forceBoss = false, nearPos = null) {
    const pos = nearPos || this._findSafeSpawn(120, false);
    const campId = this._id('camp');
    const isBossCamp = forceBoss || Math.random() < 0.24;
    const count = isBossCamp ? 5 : Math.floor(randRange(5, 9));

    this.camps.push({ id: campId, x: pos.x, y: pos.y, isBossCamp });

    for (let i = 0; i < count; i++) {
      const tier = isBossCamp && i === 0 ? 'boss' : (!isBossCamp && i === 0 && Math.random() < 0.45 ? 'brute' : 'normal');
      const st = SKELETON_STATS[tier];
      const angle = (i / count) * Math.PI * 2;
      const r = tier === 'boss' ? 0 : randRange(18, 42);
      const sk = {
        id: this._id('sk'),
        campId,
        tier,
        isBoss: tier === 'boss',
        isWaveMob: false,
        homeX: pos.x,
        homeY: pos.y,
        x: pos.x + Math.cos(angle) * r,
        y: pos.y + Math.sin(angle) * r,
        vx: 0,
        vy: 0,
        facing: Math.PI / 2,
        hp: st.hp,
        maxHp: st.hp,
        attackTimer: randRange(0, 0.5),
        hitFlash: 0,
        wanderPhase: Math.random() * Math.PI * 2
      };
      this._resolveCircleCrates(sk, st.radius);
      this.skeletons.set(sk.id, sk);
    }
  }

  _startNextTDWave() {
    this.tdWave++;
    if (this.tdWave > TD_MAX_WAVES) {
      this._endMatch(true, '🏰 15 Dalga Temizlendi! Kutsal Kale Kurtarıldı!');
      return;
    }

    const wave = this.tdWave;
    const normalCount = 10 + wave * 5;
    const bruteCount = wave >= 2 ? Math.floor(wave * 1.4) : 0;
    const bossCount = wave % 3 === 0 || wave === TD_MAX_WAVES ? Math.ceil(wave / 3) : 0;

    this.tdSpawnQueue = [];
    for (let i = 0; i < normalCount; i++) this.tdSpawnQueue.push('normal');
    for (let i = 0; i < bruteCount; i++) this.tdSpawnQueue.push('brute');
    for (let i = 0; i < bossCount; i++) this.tdSpawnQueue.push('boss');
    // Shuffle slightly so waves feel lively
    for (let i = this.tdSpawnQueue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.tdSpawnQueue[i], this.tdSpawnQueue[j]] = [this.tdSpawnQueue[j], this.tdSpawnQueue[i]];
    }
    this.tdSpawnTimer = 0.2;

    const bossTag = bossCount > 0 ? ` (+${bossCount} Altın Boss!)` : '';
    this._pushKillFeed(`🌊 DALGA ${wave}/${TD_MAX_WAVES} BAŞLADI!${bossTag}`, '#fbbf24');
  }

  _spawnTDWaveSkeleton(tier) {
    const st = SKELETON_STATS[tier] || SKELETON_STATS.normal;
    const waveMult = 1 + (this.tdWave - 1) * 0.14;
    const edge = Math.floor(Math.random() * 4);
    const pad = TILE_SIZE * 2.4;
    const center = WORLD_SIZE / 2;
    let x = center, y = pad;
    if (edge === 0) { x = center + randRange(-550, 550); y = pad; }
    else if (edge === 1) { x = center + randRange(-550, 550); y = WORLD_SIZE - pad; }
    else if (edge === 2) { x = pad; y = center + randRange(-550, 550); }
    else { x = WORLD_SIZE - pad; y = center + randRange(-550, 550); }

    const sk = {
      id: this._id('sk'),
      campId: `wave_${this.tdWave}`,
      tier,
      isBoss: tier === 'boss',
      isWaveMob: true,
      homeX: WORLD_SIZE / 2,
      homeY: WORLD_SIZE / 2,
      x,
      y,
      vx: 0,
      vy: 0,
      facing: Math.atan2(WORLD_SIZE / 2 - y, WORLD_SIZE / 2 - x),
      hp: Math.round(st.hp * waveMult),
      maxHp: Math.round(st.hp * waveMult),
      damageMult: 1 + (this.tdWave - 1) * 0.08,
      attackTimer: randRange(0, 0.4),
      hitFlash: 0,
      wanderPhase: 0
    };
    this._resolveCircleCrates(sk, st.radius);
    this.skeletons.set(sk.id, sk);
  }

  _spawnAmbientPickup() {
    const pos = this._findSafeSpawn(50, false);
    const roll = Math.random();
    let kind = 'gold';
    let value = 14;
    if (roll < 0.66) {
      kind = 'gold';
      value = Math.random() < 0.25 ? 25 : 12;
    } else if (roll < 0.78) {
      kind = 'gp';
      value = 15;
    } else if (roll < 0.88) {
      kind = 'heal';
      value = 50;
    } else if (roll < 0.95) {
      kind = 'recruit';
      value = 1;
    } else {
      kind = 'boost';
      value = 6;
    }

    const item = {
      id: this._id('pk'),
      kind,
      value,
      x: pos.x,
      y: pos.y,
      bobPhase: Math.random() * Math.PI * 2,
      ttl: 90
    };
    this.pickups.set(item.id, item);
  }

  _dropPickup(x, y, kind, value) {
    const px = x + randRange(-28, 28);
    const py = y + randRange(-28, 28);
    const item = {
      id: this._id('pk'),
      kind,
      value,
      x: px,
      y: py,
      bobPhase: Math.random() * Math.PI * 2,
      ttl: 40
    };
    this._resolveCircleCrates(item, 14);
    this.pickups.set(item.id, item);
  }

  _emitEvent(ev) {
    if (this.pendingEvents.length < 220) {
      this.pendingEvents.push(ev);
    }
  }

  _pushKillFeed(text, color = '#fbbf24') {
    const entry = { id: this._id('kf'), text, color, time: this.time };
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 5) this.killFeed.pop();
    this._emitEvent({ type: 'killfeed', entry });
  }

  _recomputeScore(player) {
    let armyScore = 0;
    for (const u of player.units) {
      armyScore += UNIT_TYPES[u.type].scoreValue;
    }
    let towerScore = 0;
    for (const t of this.towers.values()) {
      if (t.ownerId === player.id) towerScore += TOWER_TYPES[t.type].scoreValue;
    }
    const upgradeSum = Object.values(player.upgrades || {}).reduce((a, b) => a + (b - 1), 0);
    player.score = armyScore + towerScore + upgradeSum * 85 + player.kills * 160 + player.skeletonKills * 15 + Math.floor(player.gold * 0.4);
  }

  _getSquadPower(player) {
    let power = player.hp * 0.6 + 80;
    for (const u of player.units) {
      power += u.type === 'knight' ? 60 : u.type === 'mage' ? 62 : 44;
    }
    return power;
  }

  _tryAutoRecruit(player) {
    if (!player.autoRecruit || player.units.length >= this._getArmyLimit(player)) return;

    const counts = { archer: 0, knight: 0, mage: 0 };
    for (const u of player.units) counts[u.type]++;

    let desired = 'archer';
    if (counts.knight < 3) {
      desired = 'knight';
    } else if (counts.archer < 9) {
      desired = 'archer';
    } else if (counts.knight < Math.floor(counts.archer / 2)) {
      desired = 'knight';
    } else if (counts.mage < Math.floor(counts.archer / 3)) {
      desired = 'mage';
    } else {
      const r = (counts.archer + counts.knight + counts.mage) % 5;
      desired = r === 0 || r === 2 ? 'knight' : r === 4 ? 'mage' : 'archer';
    }

    if (player.gold >= UNIT_TYPES[desired].cost) {
      this.recruitUnit(player.id, desired);
    }
  }

  _updateBotAI(bot, dt) {
    const ai = bot.botAI;
    ai.decisionTimer -= dt;
    ai.towerTimer -= dt;
    ai.upgradeTimer -= dt;

    this._tryAutoRecruit(bot);

    // Bots upgrade periodically
    if (ai.upgradeTimer <= 0) {
      ai.upgradeTimer = randRange(9, 18);
      const order = ['knight', 'archer', 'hero', 'tower', 'mage'];
      for (const upg of order) {
        if (this.buyUpgrade(bot.id, upg)) break;
      }
    }

    // Bots build defensive towers (especially near Castle in TD mode!)
    if (ai.towerTimer <= 0 && bot.gold >= 95) {
      ai.towerTimer = randRange(14, 28);
      if (this.gameMode === 'td' && this.castle) {
        const dCastle = Math.hypot(bot.x - this.castle.x, bot.y - this.castle.y);
        if (dCastle < 420 && dCastle > 140) {
          this.placeTower(bot.id, Math.random() < 0.4 ? 'cannon' : 'arrow');
        }
      } else if (Math.random() < 0.45) {
        this.placeTower(bot.id, Math.random() < 0.35 ? 'cannon' : 'arrow');
      }
    }

    // Battle Royale storm avoidance has highest priority!
    if (this.storm) {
      const dCenter = Math.hypot(bot.x - this.storm.centerX, bot.y - this.storm.centerY);
      if (dCenter > this.storm.radius - 130) {
        const dx = this.storm.centerX - bot.x;
        const dy = this.storm.centerY - bot.y;
        const len = Math.hypot(dx, dy) || 1;
        bot.input.moveX = dx / len;
        bot.input.moveY = dy / len;
        if (dCenter > this.storm.radius - 30 && bot.dashCooldown <= 0) bot.input.dash = true;
        return;
      }
    }

    let tx = 0;
    let ty = 0;

    if (this.gameMode === 'td' && this.castle) {
      // Co-op Tower Defense defender AI: intercept closest wave skeleton threatening the Castle!
      let targetSk = null;
      let bestScore = Infinity;
      for (const sk of this.skeletons.values()) {
        const dCastle = Math.hypot(sk.x - this.castle.x, sk.y - this.castle.y);
        const dBot = Math.hypot(sk.x - bot.x, sk.y - bot.y);
        const score = dCastle * 0.7 + dBot * 0.4;
        if (score < bestScore && dBot < 950) {
          bestScore = score;
          targetSk = sk;
        }
      }

      if (targetSk) {
        const dx = targetSk.x - bot.x;
        const dy = targetSk.y - bot.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 155) {
          tx = -dx;
          ty = -dy;
        } else {
          tx = dx;
          ty = dy;
        }
      } else {
        ai.patrolAngle += dt * 0.42;
        const gx = this.castle.x + Math.cos(ai.patrolAngle) * 290;
        const gy = this.castle.y + Math.sin(ai.patrolAngle) * 290;
        tx = gx - bot.x;
        ty = gy - bot.y;
      }
    } else {
      // Arena / Battle Royale PvP + PvE AI
      const myPower = this._getSquadPower(bot);
      let threat = null;
      let threatDist = Infinity;
      let prey = null;
      let preyDist = Infinity;

      for (const other of this.players.values()) {
        if (this._areFriendly(bot, other) || !other.alive || other.spawnShield > 0) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d > 720) continue;
        const otherPower = this._getSquadPower(other);

        if (otherPower > myPower * 1.25 && d < threatDist) {
          threatDist = d;
          threat = other;
        } else if (myPower > otherPower * 1.15 && d < preyDist) {
          preyDist = d;
          prey = other;
        }
      }

      let nearestSkeleton = null;
      let skelDist = Infinity;
      for (const sk of this.skeletons.values()) {
        const d = Math.hypot(sk.x - bot.x, sk.y - bot.y);
        if (d < skelDist && d < 540) {
          skelDist = d;
          nearestSkeleton = sk;
        }
      }

      let nearestPickup = null;
      let pickDist = Infinity;
      for (const pk of this.pickups.values()) {
        const d = Math.hypot(pk.x - bot.x, pk.y - bot.y);
        const weight = pk.kind === 'recruit' ? 0.45 : pk.kind === 'gp' ? 0.65 : pk.kind === 'heal' && bot.hp < bot.maxHp * 0.7 ? 0.5 : 1.0;
        if (d * weight < pickDist && d < 460) {
          pickDist = d * weight;
          nearestPickup = pk;
        }
      }

      if (threat && threatDist < 420) {
        tx = bot.x - threat.x;
        ty = bot.y - threat.y;
        if (threatDist < 260 && bot.dashCooldown <= 0) bot.input.dash = true;
      } else if (prey && preyDist < 540 && bot.hp > bot.maxHp * 0.45) {
        tx = prey.x - bot.x;
        ty = prey.y - bot.y;
        if (preyDist < 360 && preyDist > 160 && bot.dashCooldown <= 0 && Math.random() < 0.05) {
          bot.input.dash = true;
        }
      } else if (nearestPickup && pickDist < 240) {
        tx = nearestPickup.x - bot.x;
        ty = nearestPickup.y - bot.y;
      } else if (nearestSkeleton && bot.units.length >= 3) {
        const dx = nearestSkeleton.x - bot.x;
        const dy = nearestSkeleton.y - bot.y;
        if (skelDist < 170) {
          tx = -dx;
          ty = -dy;
        } else {
          tx = dx;
          ty = dy;
        }
      } else {
        if (ai.decisionTimer <= 0) {
          ai.decisionTimer = randRange(1.6, 3.4);
          const edgeMargin = 450;
          if (bot.x < edgeMargin || bot.x > WORLD_SIZE - edgeMargin ||
              bot.y < edgeMargin || bot.y > WORLD_SIZE - edgeMargin) {
            ai.wanderAngle = Math.atan2(WORLD_SIZE / 2 - bot.y, WORLD_SIZE / 2 - bot.x) + randRange(-0.5, 0.5);
          } else {
            ai.wanderAngle += randRange(-1.1, 1.1);
          }
        }
        tx = Math.cos(ai.wanderAngle);
        ty = Math.sin(ai.wanderAngle);
      }
    }

    const len = Math.hypot(tx, ty) || 1;
    let dirX = tx / len;
    let dirY = ty / len;
    if (this._isPointBlocked(bot.x + dirX * 72, bot.y + dirY * 72, 28)) {
      const perpX = -dirY;
      const perpY = dirX;
      if (!this._isPointBlocked(bot.x + perpX * 72, bot.y + perpY * 72, 28)) {
        dirX = perpX;
        dirY = perpY;
      } else {
        dirX = -perpX;
        dirY = -perpY;
      }
    }

    bot.input.moveX = dirX;
    bot.input.moveY = dirY;
  }

  _refreshCachedTarget(cached) {
    if (!cached) return null;
    if (cached.kind === 'hero') {
      const p = cached.player;
      if (!p || !p.alive || p.spawnShield > 0) return null;
      cached.x = p.x;
      cached.y = p.y;
      cached.vx = p.vx;
      cached.vy = p.vy;
      return cached;
    }
    if (cached.kind === 'unit') {
      const p = cached.player;
      const u = cached.unit;
      if (!p || !p.alive || p.spawnShield > 0 || !u || u.hp <= 0) return null;
      cached.x = u.x;
      cached.y = u.y;
      cached.vx = u.vx;
      cached.vy = u.vy;
      return cached;
    }
    if (cached.kind === 'skeleton') {
      const sk = cached.skeleton;
      if (!sk || sk.hp <= 0 || !this.skeletons.has(sk.id)) return null;
      cached.x = sk.x;
      cached.y = sk.y;
      cached.vx = sk.vx;
      cached.vy = sk.vy;
      return cached;
    }
    if (cached.kind === 'tower') {
      const tw = cached.tower;
      if (!tw || tw.hp <= 0 || !this.towers.has(tw.id)) return null;
      cached.x = tw.x;
      cached.y = tw.y;
      return cached;
    }
    if (cached.kind === 'castle') {
      if (!this.castle || this.castle.hp <= 0) return null;
      cached.x = this.castle.x;
      cached.y = this.castle.y;
      return cached;
    }
    return null;
  }

  _findNearestHostileForUnit(owner, ux, uy, maxRange) {
    let best = null;
    let bestD2 = maxRange * maxRange;

    // Check enemy players (skipped for friendly players in TD co-op!)
    if (this.gameMode !== 'td') {
      for (const other of this.players.values()) {
        if (this._areFriendly(owner, other) || !other.alive || other.spawnShield > 0) continue;
        if (distSq(ux, uy, other.x, other.y) > (maxRange + 320) * (maxRange + 320)) continue;

        const hd2 = distSq(ux, uy, other.x, other.y);
        if (hd2 < bestD2) {
          bestD2 = hd2;
          best = { kind: 'hero', player: other, x: other.x, y: other.y, vx: other.vx, vy: other.vy };
        }

        for (let i = 0; i < other.units.length; i++) {
          const ou = other.units[i];
          const ud2 = distSq(ux, uy, ou.x, ou.y);
          if (ud2 < bestD2) {
            bestD2 = ud2;
            best = { kind: 'unit', player: other, unit: ou, x: ou.x, y: ou.y, vx: ou.vx, vy: ou.vy };
          }
        }
      }

      // Check enemy towers
      for (const tw of this.towers.values()) {
        if (owner && tw.ownerId === owner.id) continue;
        const td2 = distSq(ux, uy, tw.x, tw.y);
        if (td2 < bestD2) {
          bestD2 = td2;
          best = { kind: 'tower', tower: tw, x: tw.x, y: tw.y, vx: 0, vy: 0 };
        }
      }
    }

    // Check skeletons
    for (const sk of this.skeletons.values()) {
      const sd2 = distSq(ux, uy, sk.x, sk.y);
      if (sd2 < bestD2) {
        bestD2 = sd2;
        best = { kind: 'skeleton', skeleton: sk, x: sk.x, y: sk.y, vx: sk.vx, vy: sk.vy };
      }
    }

    return best;
  }

  _applyDamage(target, damage, attackerPlayer) {
    if (!target) return;

    if (target.kind === 'castle') {
      if (!this.castle) return;
      this.castle.hp = Math.max(0, this.castle.hp - damage);
      this.castle.hitFlash = 0.16;
      this._emitEvent({ type: 'hit', x: this.castle.x + randRange(-25, 25), y: this.castle.y - 25, damage: Math.round(damage), color: '#f87171' });
      if (this.castle.hp <= 0) {
        this._endMatch(false, '💀 Kutsal Kale Yıkıldı! İskeletler kazandı.');
      }
      return;
    }

    if (target.kind === 'tower') {
      const tw = target.tower;
      if (!this.towers.has(tw.id)) return;
      const twOwner = this.players.get(tw.ownerId);
      if (twOwner && twOwner.godMode) return;
      tw.hp -= damage;
      tw.hitFlash = 0.14;
      this._emitEvent({ type: 'hit', x: tw.x, y: tw.y - 16, damage: Math.round(damage), color: '#fbbf24' });
      if (tw.hp <= 0) {
        this.towers.delete(tw.id);
        this._emitEvent({ type: 'death', kind: 'tower', colorId: tw.colorId, x: tw.x, y: tw.y });
        this._dropPickup(tw.x, tw.y, 'gold', 35);
        this._dropPickup(tw.x, tw.y, 'gp', 20);
        if (attackerPlayer && attackerPlayer.alive) {
          attackerPlayer.gold += 30;
          attackerPlayer.gp += 18;
          this._recomputeScore(attackerPlayer);
        }
        if (twOwner) this._recomputeScore(twOwner);
      }
      return;
    }

    if (target.kind === 'skeleton') {
      const sk = target.skeleton;
      if (!this.skeletons.has(sk.id)) return;
      sk.hp -= damage;
      sk.hitFlash = 0.14;
      this._emitEvent({ type: 'hit', x: sk.x, y: sk.y, damage: Math.round(damage), color: '#ffffff' });

      if (sk.hp <= 0) {
        this.skeletons.delete(sk.id);
        const st = SKELETON_STATS[sk.tier] || SKELETON_STATS.normal;
        this._emitEvent({ type: 'death', kind: 'skeleton', isBoss: sk.isBoss, x: sk.x, y: sk.y });

        const dropCount = sk.isBoss ? 5 : 1;
        for (let i = 0; i < dropCount; i++) {
          this._dropPickup(sk.x, sk.y, 'gold', Math.ceil(st.goldDrop / dropCount));
        }
        if (sk.isBoss || sk.tier === 'brute' || Math.random() < 0.25) {
          this._dropPickup(sk.x, sk.y, 'gp', st.gpDrop);
        }
        if (sk.isBoss || Math.random() < 0.12) {
          this._dropPickup(sk.x, sk.y, 'heal', 45);
        }

        if (attackerPlayer && attackerPlayer.alive) {
          attackerPlayer.skeletonKills++;
          if (sk.isBoss) attackerPlayer.bossKills = (attackerPlayer.bossKills || 0) + 1;
          attackerPlayer.gold += Math.ceil(st.goldDrop * 0.45);
          attackerPlayer.totalGold += Math.ceil(st.goldDrop * 0.45);
          attackerPlayer.gp += Math.ceil(st.gpDrop * 0.55);
          this._recomputeScore(attackerPlayer);
          if (sk.isBoss) {
            this._pushKillFeed(`👑 ${attackerPlayer.name}, Altın İskelet Kralı'nı devirdi!`, '#fbbf24');
          }
        }
      }
      return;
    }

    if (target.kind === 'unit') {
      const victimPlayer = target.player;
      const u = target.unit;
      if (!victimPlayer.alive || victimPlayer.godMode || victimPlayer.spawnShield > 0) return;
      const idx = victimPlayer.units.indexOf(u);
      if (idx === -1) return;

      u.hp -= damage;
      u.hitFlash = 0.14;
      victimPlayer.lastCombatTime = this.time;
      this._emitEvent({ type: 'hit', x: u.x, y: u.y, damage: Math.round(damage), color: '#fde047' });

      if (u.hp <= 0) {
        victimPlayer.units.splice(idx, 1);
        this._recomputeScore(victimPlayer);
        this._emitEvent({ type: 'death', kind: 'unit', colorId: victimPlayer.colorId, x: u.x, y: u.y });
        this._dropPickup(u.x, u.y, 'gold', Math.max(10, Math.floor(UNIT_TYPES[u.type].cost * 0.5)));
        if (attackerPlayer && attackerPlayer.alive) {
          attackerPlayer.gp += 6;
        }
      }
      return;
    }

    if (target.kind === 'hero') {
      const victim = target.player;
      if (!victim.alive || victim.godMode || victim.spawnShield > 0) return;
      victim.hp -= damage;
      victim.hitFlash = 0.16;
      victim.lastCombatTime = this.time;
      this._emitEvent({ type: 'hit', x: victim.x, y: victim.y, damage: Math.round(damage), color: '#fb7185' });

      if (victim.hp <= 0) {
        this._killPlayer(victim, attackerPlayer);
      }
    }
  }

  _killPlayer(victim, killer) {
    victim.alive = false;
    victim.hp = 0;

    const totalBurst = Math.min(18, 5 + Math.floor(victim.units.length * 0.7));
    for (let i = 0; i < totalBurst; i++) {
      const angle = (i / totalBurst) * Math.PI * 2 + Math.random() * 0.3;
      const r = randRange(15, 75);
      this._dropPickup(victim.x + Math.cos(angle) * r, victim.y + Math.sin(angle) * r, 'gold', 20);
    }
    this._dropPickup(victim.x, victim.y, 'gp', 35);
    this._dropPickup(victim.x, victim.y, 'heal', 80);

    for (const u of victim.units) {
      this._emitEvent({ type: 'death', kind: 'unit', colorId: victim.colorId, x: u.x, y: u.y });
    }
    victim.units = [];

    // Destroy victim's towers
    for (const [tid, t] of this.towers) {
      if (t.ownerId === victim.id) this.towers.delete(tid);
    }

    this._emitEvent({
      type: 'death',
      kind: 'hero',
      playerId: victim.id,
      killerId: killer ? killer.id : null,
      colorId: victim.colorId,
      x: victim.x,
      y: victim.y
    });

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      const bounty = 55 + Math.floor(victim.gold * 0.4);
      killer.gold += bounty;
      killer.totalGold += bounty;
      killer.gp += 40;
      this._recomputeScore(killer);
      this._pushKillFeed(`${killer.name}, ${victim.name} ordusunu yok etti!`, '#38bdf8');
    } else {
      const reason = this.gameMode === 'royale' ? 'fırtınada veya savaşta düştü!' : 'İskeletlere yenik düştü!';
      this._pushKillFeed(`${victim.name}, ${reason}`, '#f87171');
    }

    if (victim.isBot) {
      this.players.delete(victim.id);
    }
  }

  resetMatch() {
    this.matchNumber++;
    this.matchState = 'playing';
    this.matchTimeLeft = MATCH_DURATION;
    this.intermissionLeft = 0;
    this.oneMinWarned = false;
    this.matchResults = null;

    const humans = [];
    for (const p of this.players.values()) {
      if (!p.isBot) {
        humans.push({
          id: p.id,
          name: p.name,
          colorId: p.colorId,
          heroClass: p.heroClass,
          cosmetics: p.cosmetics,
          isAdmin: p.isAdmin,
          godMode: p.godMode,
          adminBoost: p.adminBoost,
          autoRecruit: p.autoRecruit
        });
      }
    }

    this.players.clear();
    this.towers.clear();
    this.skeletons.clear();
    this.camps = [];
    this.projectiles = [];
    this.pickups.clear();
    this.killFeed = [];
    this.events = [];
    this.pendingEvents = [];
    this._lbCacheTime = -1;

    this._initModeState();
    this._seedWorld();

    for (const h of humans) {
      const np = this.addPlayer({
        id: h.id,
        name: h.name,
        colorId: h.colorId,
        heroClass: h.heroClass,
        cosmetics: h.cosmetics,
        isBot: false,
        isAdmin: h.isAdmin
      });
      np.godMode = h.godMode;
      np.adminBoost = h.adminBoost;
      np.autoRecruit = h.autoRecruit;
    }

    const modeInfo = GAME_MODES[this.gameMode];
    this._emitEvent({ type: 'matchReset', matchNumber: this.matchNumber, gameMode: this.gameMode });
    this._pushKillFeed(`${modeInfo.icon} ${modeInfo.name} — Maç #${this.matchNumber} başladı!`, '#4ade80');
  }

  _endMatch(isVictory = true, customSummary = null) {
    if (this.matchState === 'ended') return;
    this.matchState = 'ended';
    this.intermissionLeft = MATCH_INTERMISSION;
    const rankings = this.getLeaderboard(10);
    this.matchResults = {
      matchNumber: this.matchNumber,
      gameMode: this.gameMode,
      isVictory,
      summary: customSummary,
      winner: rankings[0] || null,
      rankings,
      tdWaveReached: this.tdWave
    };
    const msg = customSummary || (rankings[0] ? `🏆 MAÇ BİTTİ! Şampiyon: ${rankings[0].name}` : '🏆 MAÇ BİTTİ!');
    this._pushKillFeed(msg, isVictory ? '#fbbf24' : '#f87171');
    this._emitEvent({ type: 'matchEnded', results: this.matchResults });
  }

  executeAdminAction(adminPlayerId, action, payload = {}) {
    const admin = adminPlayerId ? this.players.get(adminPlayerId) : null;

    if (action === 'setMode' && payload.mode && GAME_MODES[payload.mode]) {
      this.setGameMode(payload.mode);
      return { ok: true };
    }

    if (action === 'giveGold' && admin && admin.alive) {
      const amount = Math.max(10, Math.min(5000, Number(payload.amount) || 500));
      admin.gold += amount;
      admin.totalGold += amount;
      this._recomputeScore(admin);
      this._emitEvent({ type: 'pickup', kind: 'gold', value: amount, playerId: admin.id, x: admin.x, y: admin.y });
      return { ok: true };
    }

    if (action === 'giveGP' && admin && admin.alive) {
      const amount = Math.max(10, Math.min(5000, Number(payload.amount) || 500));
      admin.gp += amount;
      this._emitEvent({ type: 'pickup', kind: 'gp', value: amount, playerId: admin.id, x: admin.x, y: admin.y });
      return { ok: true };
    }

    if (action === 'maxUpgrades' && admin && admin.alive) {
      for (const k of Object.keys(UPGRADE_DEFS)) {
        admin.upgrades[k] = UPGRADE_DEFS[k].maxLevel;
      }
      this._applyUpgradesToPlayerEntities(admin, null);
      this._recomputeScore(admin);
      this._pushKillFeed(`⭐ ${admin.name} tüm yükseltmeleri Seviye 5 (MAX) yaptı!`, '#fbbf24');
      return { ok: true };
    }

    if (action === 'spawnUnits' && admin && admin.alive) {
      const unitType = payload.unitType === 'knight' || payload.unitType === 'mage' ? payload.unitType : 'archer';
      const count = Math.max(1, Math.min(25, Number(payload.count) || 5));
      for (let i = 0; i < count; i++) {
        if (admin.units.length >= MAX_ARMY_SIZE) break;
        const u = this._createUnitForPlayer(admin, unitType, false);
        this._emitEvent({ type: 'recruit', playerId: admin.id, unitType, x: u.x, y: u.y });
      }
      this._recomputeScore(admin);
      return { ok: true };
    }

    if (action === 'fillArmy' && admin && admin.alive) {
      const pattern = ['archer', 'archer', 'knight', 'mage'];
      let idx = 0;
      while (admin.units.length < MAX_ARMY_SIZE) {
        const type = pattern[idx++ % pattern.length];
        this._createUnitForPlayer(admin, type, false);
      }
      this._recomputeScore(admin);
      this._emitEvent({ type: 'recruit', playerId: admin.id, unitType: 'archer', x: admin.x, y: admin.y });
      this._pushKillFeed(`⚔️ ${admin.name} ordusunu fulledi! (${admin.units.length + 1}/${MAX_ARMY_SIZE + 1})`, '#fbbf24');
      return { ok: true };
    }

    if (action === 'toggleGod' && admin) {
      admin.godMode = !admin.godMode;
      if (admin.godMode) {
        admin.hp = admin.maxHp;
        for (const u of admin.units) u.hp = u.maxHp;
      }
      this._pushKillFeed(`🛡️ ${admin.name} Ölümsüzlük: ${admin.godMode ? 'AÇIK' : 'KAPALI'}`, '#fbbf24');
      return { ok: true, godMode: admin.godMode };
    }

    if (action === 'toggleBoost' && admin) {
      admin.adminBoost = !admin.adminBoost;
      this._pushKillFeed(`⚡ ${admin.name} Süper Güç: ${admin.adminBoost ? 'AÇIK' : 'KAPALI'}`, '#f472b6');
      return { ok: true, adminBoost: admin.adminBoost };
    }

    if (action === 'healFull' && admin && admin.alive) {
      admin.hp = admin.maxHp;
      for (const u of admin.units) u.hp = u.maxHp;
      if (this.castle) this.castle.hp = this.castle.maxHp;
      this._emitEvent({ type: 'pickup', kind: 'heal', value: 100, playerId: admin.id, x: admin.x, y: admin.y });
      return { ok: true };
    }

    if (action === 'spawnBoss') {
      const pos = admin && admin.alive
        ? { x: clamp(admin.x + Math.cos(admin.facing) * 280, 180, WORLD_SIZE - 180), y: clamp(admin.y + Math.sin(admin.facing) * 280, 180, WORLD_SIZE - 180) }
        : this._findSafeSpawn(140, false);
      this._spawnSkeletonCamp(true, pos);
      this._pushKillFeed('👑 Admin, Altın İskelet Kralı çağırdı!', '#fbbf24');
      return { ok: true };
    }

    if (action === 'nextWave' && this.gameMode === 'td') {
      this.tdWaveCooldown = 0;
      this._startNextTDWave();
      return { ok: true };
    }

    if (action === 'shrinkStorm' && this.storm) {
      this.storm.radius = Math.max(this.storm.minRadius, this.storm.radius - 260);
      this._pushKillFeed('🔥 Admin fırtına çemberini daralttı!', '#fb7185');
      return { ok: true };
    }

    if (action === 'addTime') {
      const sec = Number(payload.seconds) || 120;
      if (this.matchState === 'playing') {
        this.matchTimeLeft = clamp(this.matchTimeLeft + sec, 5, 3600);
        if (this.matchTimeLeft > 60) this.oneMinWarned = false;
      }
      return { ok: true };
    }

    if (action === 'setTime') {
      const sec = clamp(Number(payload.seconds) || MATCH_DURATION, 5, 3600);
      if (this.matchState === 'playing') {
        this.matchTimeLeft = sec;
        this.oneMinWarned = sec <= 60;
      }
      return { ok: true };
    }

    if (action === 'resetMatch') {
      this.resetMatch();
      return { ok: true };
    }

    if (action === 'smitePlayer' && payload.targetId) {
      const target = this.players.get(payload.targetId);
      if (target && target.alive && target.id !== adminPlayerId) {
        target.godMode = false;
        this._killPlayer(target, admin && admin.alive ? admin : null);
        this._pushKillFeed(`⚡ Admin, ${target.name} ordusunu arenadan sildi!`, '#f87171');
      }
      return { ok: true };
    }

    if (action === 'spawnBots') {
      const n = Math.max(1, Math.min(8, Number(payload.count) || 3));
      for (let i = 0; i < n; i++) this.spawnBot();
      this._pushKillFeed(`🤖 Admin, arenaya +${n} bot ekledi!`, '#38bdf8');
      return { ok: true };
    }

    if (action === 'clearBots') {
      for (const [id, p] of [...this.players.entries()]) {
        if (p.isBot) this.removePlayer(id);
      }
      this._pushKillFeed('🧹 Admin tüm botları temizledi!', '#94a3b8');
      return { ok: true };
    }

    if (action === 'broadcast' && payload.text) {
      const msg = String(payload.text).trim().slice(0, 70);
      if (msg) {
        this._pushKillFeed(`📢 [ADMIN]: ${msg}`, '#fde047');
      }
      return { ok: true };
    }

    return { ok: false };
  }

  step(dt) {
    this.time += dt;
    this.events = this.pendingEvents;
    this.pendingEvents = [];

    // 10-Minute Match Lifecycle
    if (this.matchState === 'ended') {
      this.intermissionLeft -= dt;
      if (this.intermissionLeft <= 0) {
        this.resetMatch();
      }
      return;
    }

    this.matchTimeLeft -= dt;
    if (!this.oneMinWarned && this.matchTimeLeft <= 60 && this.matchTimeLeft > 0) {
      this.oneMinWarned = true;
      this._pushKillFeed('⏳ SON 1 DAKİKA! Zirve için savaş!', '#fb7185');
    }
    if (this.matchTimeLeft <= 0) {
      if (this.gameMode === 'td') {
        this._endMatch(true, '🏰 10 Dakika Doldu! Kutsal Kale Başarıyla Korundu!');
      } else {
        this._endMatch(true);
      }
      return;
    }

    // Mode-Specific Updates: Battle Royale Storm
    if (this.gameMode === 'royale' && this.storm) {
      if (this.storm.radius > this.storm.minRadius) {
        this.storm.radius = Math.max(this.storm.minRadius, this.storm.radius - this.storm.shrinkSpeed * dt);
      }
      this.stormTickAccum += dt;
      if (this.stormTickAccum >= 0.55) {
        this.stormTickAccum = 0;
        const r2 = this.storm.radius * this.storm.radius;
        for (const p of this.players.values()) {
          if (!p.alive || p.godMode) continue;
          if (distSq(p.x, p.y, this.storm.centerX, this.storm.centerY) > r2) {
            this._applyDamage({ kind: 'hero', player: p }, this.storm.damagePerTick, null);
          }
          for (let i = p.units.length - 1; i >= 0; i--) {
            const u = p.units[i];
            if (distSq(u.x, u.y, this.storm.centerX, this.storm.centerY) > r2) {
              this._applyDamage({ kind: 'unit', player: p, unit: u }, this.storm.damagePerTick * 0.7, null);
            }
          }
        }
      }

      // Check Battle Royale last-squad-standing winner!
      let alivePlayers = [];
      for (const p of this.players.values()) {
        if (p.alive) alivePlayers.push(p);
      }
      if (alivePlayers.length <= 1 && this.royaleStartCount >= 2 && this.matchTimeLeft < MATCH_DURATION - 4) {
        const champ = alivePlayers[0];
        this._endMatch(true, champ ? `🔥 BATTLE ROYALE ŞAMPİYONU: ${champ.name}!` : '🔥 BATTLE ROYALE BİTTİ!');
        return;
      }
    }

    // Mode-Specific Updates: 10-Player Tower Defense Waves & Central Castle Turret
    if (this.gameMode === 'td' && this.castle) {
      if (this.castle.hitFlash > 0) this.castle.hitFlash = Math.max(0, this.castle.hitFlash - dt);
      if (this.castle.attackTimer > 0) this.castle.attackTimer = Math.max(0, this.castle.attackTimer - dt);

      // Castle fires radiant defense bolts at nearby skeletons
      if (this.castle.attackTimer <= 0) {
        let nearest = null;
        let bestD2 = this.castle.range * this.castle.range;
        for (const sk of this.skeletons.values()) {
          const d2 = distSq(this.castle.x, this.castle.y, sk.x, sk.y);
          if (d2 < bestD2) {
            bestD2 = d2;
            nearest = sk;
          }
        }
        if (nearest) {
          this.castle.attackTimer = 0.45;
          const angle = Math.atan2(nearest.y - this.castle.y, nearest.x - this.castle.x);
          this.projectiles.push({
            id: this._id('pr'),
            kind: 'magic',
            ownerId: '__castle__',
            colorId: 'amber',
            x: this.castle.x + Math.cos(angle) * 52,
            y: this.castle.y + Math.sin(angle) * 52,
            vx: Math.cos(angle) * 660,
            vy: Math.sin(angle) * 660,
            angle,
            damage: 42,
            splashRadius: 64,
            ttl: 0.72
          });
        }
      }

      // Wave spawner progression
      if (this.tdSpawnQueue.length > 0) {
        this.tdSpawnTimer -= dt;
        if (this.tdSpawnTimer <= 0) {
          this.tdSpawnTimer = Math.max(0.22, 0.75 - this.tdWave * 0.035);
          const tier = this.tdSpawnQueue.shift();
          this._spawnTDWaveSkeleton(tier);
        }
      } else if (this.skeletons.size === 0) {
        if (this.tdWave > 0 && this.tdWaveCooldown <= 0) {
          // Wave cleared! Reward all 10 defenders!
          const goldReward = 45 + this.tdWave * 12;
          const gpReward = 25 + this.tdWave * 8;
          for (const p of this.players.values()) {
            if (!p.alive) continue;
            p.gold += goldReward;
            p.totalGold += goldReward;
            p.gp += gpReward;
            this._recomputeScore(p);
          }
          if (this.castle) {
            this.castle.hp = Math.min(this.castle.maxHp, this.castle.hp + 250);
          }
          this._pushKillFeed(`✅ Dalga ${this.tdWave} Temizlendi! (+${goldReward}g, +${gpReward} GP)`, '#4ade80');
          if (this.tdWave >= TD_MAX_WAVES) {
            this._endMatch(true, '🏰 15 Dalga Temizlendi! Kutsal Kale Kurtarıldı!');
            return;
          }
          this.tdWaveCooldown = 9;
        }
        this.tdWaveCooldown -= dt;
        if (this.tdWaveCooldown <= 0) {
          this._startNextTDWave();
        }
      }
    }

    // 1. Update Players & Bots
    for (const p of this.players.values()) {
      if (!p.alive) continue;

      if (p.isBot) {
        this._updateBotAI(p, dt);
      } else {
        this._tryAutoRecruit(p);
      }

      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
      if (p.attackTimer > 0) p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
      if (p.spawnShield > 0) p.spawnShield = Math.max(0, p.spawnShield - dt);

      if (p.input.dash && p.dashCooldown <= 0) {
        p.dashTimer = 0.36;
        p.dashCooldown = 3.8;
        this._emitEvent({ type: 'dash', playerId: p.id, x: p.x, y: p.y, colorId: p.colorId });
      }
      p.input.dash = false;

      if (this.time - p.lastCombatTime > 4.0 && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + 15 * dt);
      }

      const heroStats = this._getHeroEffectiveStats(p);
      const sizePenalty = Math.max(0.76, 1 - p.units.length * 0.005);
      const dashMult = p.dashTimer > 0 ? 1.85 : 1.0;
      const boostMult = (p.boostTimer > 0 ? 1.25 : 1.0) * (p.adminBoost ? 1.55 : 1.0);
      const speed = heroStats.speed * sizePenalty * dashMult * boostMult;

      const moveMag = Math.hypot(p.input.moveX, p.input.moveY);
      if (moveMag > 0.05) {
        p.vx = p.input.moveX * speed;
        p.vy = p.input.moveY * speed;
        const targetAngle = Math.atan2(p.vy, p.vx);
        let diff = targetAngle - p.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.facing += diff * Math.min(1, dt * 11);
      } else {
        p.vx *= 0.78;
        p.vy *= 0.78;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      this._resolveCircleCrates(p, UNIT_TYPES.hero.radius);

      // Hero Attack (supports King melee, Ranger arrow, Archmage splash!)
      if (p.attackTimer <= 0) {
        const target = this._findNearestHostileForUnit(p, p.x, p.y, heroStats.range + 16);
        if (target) {
          p.attackTimer = heroStats.attackCooldown * (p.boostTimer > 0 ? 0.78 : 1) * (p.adminBoost ? 0.65 : 1);
          const dmg = heroStats.damage * (p.adminBoost ? 2.0 : 1.0);
          const angle = Math.atan2(target.y - p.y, target.x - p.x);

          if (heroStats.attackType === 'melee') {
            this._emitEvent({ type: 'slash', x: p.x, y: p.y, angle, radius: 60, color: p.adminBoost || p.upgrades.hero >= 3 ? '#fde047' : '#ffffff' });
            this._applyDamage(target, dmg, p);
          } else {
            this.projectiles.push({
              id: this._id('pr'),
              kind: heroStats.attackType === 'magic' ? 'magic' : 'arrow',
              ownerId: p.id,
              colorId: p.colorId,
              x: p.x + Math.cos(angle) * 18,
              y: p.y + Math.sin(angle) * 18,
              vx: Math.cos(angle) * (heroStats.projectileSpeed || 640),
              vy: Math.sin(angle) * (heroStats.projectileSpeed || 640),
              angle,
              damage: dmg,
              splashRadius: heroStats.splashRadius || 0,
              ttl: (heroStats.range + 90) / (heroStats.projectileSpeed || 640)
            });
            this._emitEvent({ type: 'shoot', kind: heroStats.attackType === 'magic' ? 'mage' : 'archer', x: p.x, y: p.y, ownerId: p.id });
          }
        }
      }

      // Squad Units (King dead-center, rings around!)
      const slots = this._computeFormationSlots(p);
      const unitFollowSpeed = speed * 1.4;
      const uSpecs = {
        archer: this._getUnitEffectiveStats(p, 'archer'),
        knight: this._getUnitEffectiveStats(p, 'knight'),
        mage: this._getUnitEffectiveStats(p, 'mage')
      };

      for (let i = 0; i < p.units.length; i++) {
        const u = p.units[i];
        const spec = uSpecs[u.type] || uSpecs.archer;
        if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
        if (u.attackTimer > 0) u.attackTimer = Math.max(0, u.attackTimer - dt);
        if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 5);
        u._retargetTimer = (u._retargetTimer || 0) - dt;

        let goalX = slots[i].x;
        let goalY = slots[i].y;
        const combatRange = u.type === 'knight' ? 155 : spec.range;
        let target = null;

        // Only scan nearby hostiles when ready to attack OR knight periodic chase check (~12x faster AI!)
        if (u.attackTimer <= 0.04 || (u.type === 'knight' && u._retargetTimer <= 0)) {
          target = this._findNearestHostileForUnit(p, u.x, u.y, combatRange);
          u._cachedTarget = target;
          u._retargetTimer = 0.16 + Math.random() * 0.08;
        } else if (u.type === 'knight' && u._cachedTarget) {
          target = this._refreshCachedTarget(u._cachedTarget);
        }

        if (u.type === 'knight' && target && distSq(p.x, p.y, target.x, target.y) < 210 * 210) {
          goalX = target.x;
          goalY = target.y;
        }

        const dx = goalX - u.x;
        const dy = goalY - u.y;
        const d = Math.hypot(dx, dy);

        if (d > 2) {
          const desiredSpd = Math.min(unitFollowSpeed, d * 7.5);
          u.vx = (dx / d) * desiredSpd;
          u.vy = (dy / d) * desiredSpd;
        } else {
          u.vx *= 0.7;
          u.vy *= 0.7;
        }

        for (let j = i + 1; j < p.units.length; j++) {
          const o = p.units[j];
          const sdx = u.x - o.x;
          if (sdx > 29 || sdx < -29) continue;
          const sdy = u.y - o.y;
          if (sdy > 29 || sdy < -29) continue;
          const minSep = 29;
          const sd2 = sdx * sdx + sdy * sdy;
          if (sd2 < minSep * minSep && sd2 > 0.01) {
            const sd = Math.sqrt(sd2);
            const push = (minSep - sd) * 4.5;
            const nx = sdx / sd;
            const ny = sdy / sd;
            u.vx += nx * push;
            u.vy += ny * push;
            o.vx -= nx * push;
            o.vy -= ny * push;
          }
        }

        u.x += u.vx * dt;
        u.y += u.vy * dt;

        const maxCatchup = Math.max(460, 260 + Math.sqrt(p.units.length) * 48);
        if (distSq(u.x, u.y, p.x, p.y) > maxCatchup * maxCatchup) {
          u.x = slots[i].x;
          u.y = slots[i].y;
        }
        this._resolveCircleCrates(u, UNIT_TYPES[u.type].radius);

        if (target) {
          u.facing = Math.atan2(target.y - u.y, target.x - u.x);
        } else {
          u.facing = p.facing;
        }

        if (target && u.attackTimer <= 0) {
          const distToTarget = Math.hypot(target.x - u.x, target.y - u.y);
          if (distToTarget <= spec.range + 16) {
            u.attackTimer = spec.attackCooldown * (p.boostTimer > 0 ? 0.78 : 1) * (p.adminBoost ? 0.65 : 1);
            u.recoil = 1;
            const dmg = spec.damage * (p.adminBoost ? 2.0 : 1.0);

            if (u.type === 'knight') {
              const slashCol = spec.level >= 3 ? '#fde047' : '#e2e8f0';
              this._emitEvent({ type: 'slash', x: u.x, y: u.y, angle: u.facing, radius: 42 + spec.level * 2, color: slashCol });
              this._applyDamage(target, dmg, p);
            } else {
              const travelT = distToTarget / spec.projectileSpeed;
              const aimX = target.x + (target.vx || 0) * travelT * 0.45;
              const aimY = target.y + (target.vy || 0) * travelT * 0.45;
              const angle = Math.atan2(aimY - u.y, aimX - u.x);
              this.projectiles.push({
                id: this._id('pr'),
                kind: u.type === 'mage' ? 'magic' : 'arrow',
                upgraded: spec.level >= 3,
                ownerId: p.id,
                colorId: p.colorId,
                x: u.x + Math.cos(angle) * 14,
                y: u.y + Math.sin(angle) * 14,
                vx: Math.cos(angle) * spec.projectileSpeed,
                vy: Math.sin(angle) * spec.projectileSpeed,
                angle,
                damage: dmg,
                splashRadius: spec.splashRadius || 0,
                ttl: (spec.range + 90) / spec.projectileSpeed
              });
              this._emitEvent({ type: 'shoot', kind: u.type, x: u.x, y: u.y, ownerId: p.id });
            }
          }
        }
      }

      // Collect Pickups
      const pickupRadius = Math.min(200, 56 + Math.sqrt(p.units.length) * 18);
      const pr2 = pickupRadius * pickupRadius;
      for (const [pkId, pk] of this.pickups) {
        if (distSq(p.x, p.y, pk.x, pk.y) <= pr2) {
          this.pickups.delete(pkId);
          if (pk.kind === 'gold') {
            p.gold += pk.value;
            p.totalGold += pk.value;
            p.gp += Math.max(2, Math.floor(pk.value * 0.25));
          } else if (pk.kind === 'gp') {
            p.gp += pk.value;
          } else if (pk.kind === 'heal') {
            p.hp = Math.min(p.maxHp, p.hp + pk.value);
            for (const u of p.units) {
              u.hp = Math.min(u.maxHp, u.hp + pk.value * 0.65);
            }
          } else if (pk.kind === 'recruit') {
            if (p.units.length < this._getArmyLimit(p)) {
              this._createUnitForPlayer(p, 'archer', false);
            } else {
              p.gold += 25;
            }
          } else if (pk.kind === 'boost') {
            p.boostTimer = Math.max(p.boostTimer, pk.value);
          }
          this._recomputeScore(p);
          this._emitEvent({ type: 'pickup', kind: pk.kind, value: pk.value, playerId: p.id, x: pk.x, y: pk.y });
        }
      }
    }

    // 2. Update Player-Built Defense Towers
    for (const tw of this.towers.values()) {
      if (tw.hitFlash > 0) tw.hitFlash = Math.max(0, tw.hitFlash - dt);
      if (tw.attackTimer > 0) tw.attackTimer = Math.max(0, tw.attackTimer - dt);
      if (tw.recoil > 0) tw.recoil = Math.max(0, tw.recoil - dt * 5);

      const owner = this.players.get(tw.ownerId);
      if (!owner || !owner.alive) continue;
      const ts = this._getTowerEffectiveStats(owner, tw.type);

      const target = this._findNearestHostileForUnit(owner, tw.x, tw.y, ts.range);
      if (target) {
        tw.angle = Math.atan2(target.y - tw.y, target.x - tw.x);
        if (tw.attackTimer <= 0) {
          tw.attackTimer = ts.attackCooldown;
          tw.recoil = 1;
          const distToT = Math.hypot(target.x - tw.x, target.y - tw.y);
          const travelT = distToT / ts.projectileSpeed;
          const aimX = target.x + (target.vx || 0) * travelT * 0.4;
          const aimY = target.y + (target.vy || 0) * travelT * 0.4;
          const angle = Math.atan2(aimY - tw.y, aimX - tw.x);

          this.projectiles.push({
            id: this._id('pr'),
            kind: tw.type === 'cannon' ? 'cannon' : 'arrow',
            upgraded: tw.level >= 3,
            ownerId: owner.id,
            colorId: tw.colorId,
            x: tw.x + Math.cos(angle) * 22,
            y: tw.y + Math.sin(angle) * 22,
            vx: Math.cos(angle) * ts.projectileSpeed,
            vy: Math.sin(angle) * ts.projectileSpeed,
            angle,
            damage: ts.damage,
            splashRadius: ts.splashRadius || 0,
            ttl: (ts.range + 80) / ts.projectileSpeed
          });
          this._emitEvent({ type: 'shoot', kind: tw.type === 'cannon' ? 'mage' : 'archer', x: tw.x, y: tw.y, ownerId: owner.id });
        }
      }
    }

    // 3. Update Skeletons (Neutral Camps + TD Wave Invaders)
    for (const sk of this.skeletons.values()) {
      const st = SKELETON_STATS[sk.tier] || SKELETON_STATS.normal;
      if (sk.hitFlash > 0) sk.hitFlash = Math.max(0, sk.hitFlash - dt);
      if (sk.attackTimer > 0) sk.attackTimer = Math.max(0, sk.attackTimer - dt);
      sk._retargetTimer = (sk._retargetTimer || 0) - dt;

      let target = this._refreshCachedTarget(sk._cachedTarget);
      const aggroRange = sk.isWaveMob ? 260 : 340;
      if (target && target.kind !== 'castle' && distSq(sk.x, sk.y, target.x, target.y) > (aggroRange + 60) * (aggroRange + 60)) {
        target = null;
      }

      if (sk._retargetTimer <= 0 || !target) {
        sk._retargetTimer = 0.2 + Math.random() * 0.1;
        target = null;
        let bestD2 = aggroRange * aggroRange;

        for (const p of this.players.values()) {
          if (!p.alive || p.spawnShield > 0) continue;
          const hd2 = distSq(sk.x, sk.y, p.x, p.y);
          if (hd2 < bestD2) {
            bestD2 = hd2;
            target = { kind: 'hero', player: p, x: p.x, y: p.y };
          }
          if (hd2 < 520 * 520) {
            for (const u of p.units) {
              const ud2 = distSq(sk.x, sk.y, u.x, u.y);
              if (ud2 < bestD2) {
                bestD2 = ud2;
                target = { kind: 'unit', player: p, unit: u, x: u.x, y: u.y };
              }
            }
          }
        }

        // Skeletons also smash nearby player towers
        for (const tw of this.towers.values()) {
          const td2 = distSq(sk.x, sk.y, tw.x, tw.y);
          if (td2 < bestD2) {
            bestD2 = td2;
            target = { kind: 'tower', tower: tw, x: tw.x, y: tw.y };
          }
        }

        // Wave mobs march straight for the Central Castle if no blocker is right next to them!
        if (sk.isWaveMob && this.castle && !target) {
          target = { kind: 'castle', x: this.castle.x, y: this.castle.y };
        }
        sk._cachedTarget = target;
      }

      if (!sk.isWaveMob) {
        const homeDist = Math.hypot(sk.x - sk.homeX, sk.y - sk.homeY);
        if (homeDist > 420) {
          target = null;
          sk._cachedTarget = null;
        }
      }

      if (target) {
        const dx = target.x - sk.x;
        const dy = target.y - sk.y;
        const d = Math.hypot(dx, dy) || 1;
        sk.facing = Math.atan2(dy, dx);

        const attackDist = target.kind === 'castle' ? this.castle.radius + st.radius + 14
          : target.kind === 'tower' ? 32 + st.radius + 10
          : st.range - 6;

        if (d > attackDist) {
          sk.vx = (dx / d) * st.speed;
          sk.vy = (dy / d) * st.speed;
        } else {
          sk.vx *= 0.5;
          sk.vy *= 0.5;
          if (sk.attackTimer <= 0) {
            sk.attackTimer = st.attackCooldown;
            this._applyDamage(target, st.damage * (sk.damageMult || 1), null);
          }
        }
      } else {
        sk.wanderPhase += dt * 0.9;
        const gx = sk.homeX + Math.cos(sk.wanderPhase) * 34;
        const gy = sk.homeY + Math.sin(sk.wanderPhase * 1.2) * 34;
        const dx = gx - sk.x;
        const dy = gy - sk.y;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          sk.vx = (dx / d) * 42;
          sk.vy = (dy / d) * 42;
          sk.facing = Math.atan2(dy, dx);
        } else {
          sk.vx *= 0.8;
          sk.vy *= 0.8;
        }
      }

      sk.x += sk.vx * dt;
      sk.y += sk.vy * dt;
      this._resolveCircleCrates(sk, st.radius);
    }

    // Soft separation between nearby skeletons (fast AABB reject + re-resolve crates)
    const skArr = [...this.skeletons.values()];
    for (let i = 0; i < skArr.length; i++) {
      const a = skArr[i];
      let aMoved = false;
      for (let j = i + 1; j < skArr.length; j++) {
        const b = skArr[j];
        const dx = a.x - b.x;
        if (dx > 26 || dx < -26) continue;
        const dy = a.y - b.y;
        if (dy > 26 || dy < -26) continue;
        const minSep = 26;
        const d2 = dx * dx + dy * dy;
        if (d2 < minSep * minSep && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const push = (minSep - d) * 0.4;
          const nx = dx / d;
          const ny = dy / d;
          a.x += nx * push;
          a.y += ny * push;
          b.x -= nx * push;
          b.y -= ny * push;
          aMoved = true;
          b._sepMoved = true;
        }
      }
      if (aMoved || a._sepMoved) {
        const st = SKELETON_STATS[a.tier] || SKELETON_STATS.normal;
        this._resolveCircleCrates(a, st.radius);
        a._sepMoved = false;
      }
    }

    // 4. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.ttl -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.ttl <= 0 || this._pointHitsCrate(pr.x, pr.y)) {
        if (pr.ttl > 0) {
          this._emitEvent({ type: 'crateHit', x: pr.x, y: pr.y, kind: pr.kind });
        }
        this.projectiles.splice(i, 1);
        continue;
      }

      const owner = pr.ownerId === '__castle__' ? null : this.players.get(pr.ownerId);
      let hitTarget = null;

      if (this.gameMode !== 'td' && pr.ownerId !== '__castle__') {
        for (const other of this.players.values()) {
          if (this._areFriendly(owner, other) || !other.alive || other.spawnShield > 0) continue;
          if (distSq(pr.x, pr.y, other.x, other.y) <= 24 * 24) {
            hitTarget = { kind: 'hero', player: other, x: other.x, y: other.y };
            break;
          }
          for (const ou of other.units) {
            if (distSq(pr.x, pr.y, ou.x, ou.y) <= 19 * 19) {
              hitTarget = { kind: 'unit', player: other, unit: ou, x: ou.x, y: ou.y };
              break;
            }
          }
          if (hitTarget) break;
        }

        if (!hitTarget) {
          for (const tw of this.towers.values()) {
            if (tw.ownerId === pr.ownerId) continue;
            if (distSq(pr.x, pr.y, tw.x, tw.y) <= 30 * 30) {
              hitTarget = { kind: 'tower', tower: tw, x: tw.x, y: tw.y };
              break;
            }
          }
        }
      }

      if (!hitTarget) {
        for (const sk of this.skeletons.values()) {
          const r = sk.isBoss ? 25 : sk.tier === 'brute' ? 21 : 18;
          if (distSq(pr.x, pr.y, sk.x, sk.y) <= r * r) {
            hitTarget = { kind: 'skeleton', skeleton: sk, x: sk.x, y: sk.y };
            break;
          }
        }
      }

      if (hitTarget) {
        if (pr.splashRadius > 0) {
          this._emitEvent({ type: 'splash', x: pr.x, y: pr.y, radius: pr.splashRadius, colorId: pr.kind === 'cannon' ? 'amber' : pr.colorId });
          this._applySplashDamage(pr.x, pr.y, pr.splashRadius, pr.damage, owner);
        } else {
          this._applyDamage(hitTarget, pr.damage, owner);
        }
        this.projectiles.splice(i, 1);
      }
    }

    // 5. Expire old pickups & replenish world
    for (const [id, pk] of this.pickups) {
      pk.ttl -= dt;
      if (pk.ttl <= 0) this.pickups.delete(id);
    }
    while (this.pickups.size < this.targetLoot) {
      this._spawnAmbientPickup();
    }

    // Replenish neutral camps (Arena & Battle Royale only)
    if (this.gameMode !== 'td') {
      const activeCampIds = new Set();
      for (const sk of this.skeletons.values()) activeCampIds.add(sk.campId);
      this.camps = this.camps.filter(c => activeCampIds.has(c.id));
      if (this.camps.length < this.targetCamps && Math.random() < dt * 0.9) {
        this._spawnSkeletonCamp();
      }
    }

    // Replenish bots (Arena & TD maintain full lively rooms; Battle Royale has NO respawns!)
    if (this.gameMode === 'arena') {
      let aliveBots = 0;
      for (const p of this.players.values()) if (p.isBot && p.alive) aliveBots++;
      if (aliveBots < this.targetBots && Math.random() < dt * 1.4) {
        this.spawnBot();
      }
    } else if (this.gameMode === 'td') {
      let aliveDefenders = 0;
      for (const p of this.players.values()) if (p.alive) aliveDefenders++;
      if (aliveDefenders < TD_MAX_TEAM && Math.random() < dt * 0.8) {
        this.spawnBot();
      }
    }
  }

  _applySplashDamage(x, y, radius, damage, owner) {
    const r2 = radius * radius;

    if (this.gameMode !== 'td' && owner) {
      for (const other of this.players.values()) {
        if (this._areFriendly(owner, other) || !other.alive || other.spawnShield > 0) continue;
        if (distSq(x, y, other.x, other.y) <= r2) {
          this._applyDamage({ kind: 'hero', player: other }, damage, owner);
        }
        for (let i = other.units.length - 1; i >= 0; i--) {
          const ou = other.units[i];
          if (distSq(x, y, ou.x, ou.y) <= r2) {
            this._applyDamage({ kind: 'unit', player: other, unit: ou }, damage, owner);
          }
        }
      }
      for (const tw of [...this.towers.values()]) {
        if (tw.ownerId === owner.id) continue;
        if (distSq(x, y, tw.x, tw.y) <= r2) {
          this._applyDamage({ kind: 'tower', tower: tw }, damage, owner);
        }
      }
    }

    for (const sk of [...this.skeletons.values()]) {
      if (distSq(x, y, sk.x, sk.y) <= r2) {
        this._applyDamage({ kind: 'skeleton', skeleton: sk }, damage, owner);
      }
    }
  }

  getLeaderboard(limit = 8) {
    return [...this.players.values()]
      .filter(p => p.alive)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(p => ({
        id: p.id,
        name: p.name,
        colorId: p.colorId,
        isAdmin: !!p.isAdmin,
        score: p.score,
        army: p.units.length + 1,
        kills: p.kills
      }));
  }

  // Zero-allocation fast state view for local/mobile rendering (avoids ~800 object allocations/frame!)
  getRenderState() {
    const players = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      p.towerCount = 0;
      players.push(p);
    }
    const towers = [];
    for (const tw of this.towers.values()) {
      towers.push(tw);
      const owner = this.players.get(tw.ownerId);
      if (owner) owner.towerCount = (owner.towerCount || 0) + 1;
    }
    const skeletons = [];
    for (const sk of this.skeletons.values()) skeletons.push(sk);
    const pickups = [];
    for (const pk of this.pickups.values()) pickups.push(pk);

    if (this.time - this._lbCacheTime >= 0.25 || this._lbCacheTime < 0) {
      this._lbCacheTime = this.time;
      this._cachedLeaderboard = this.getLeaderboard(8);
    }

    const drainedEvents = this.events.length || this.pendingEvents.length
      ? this.events.concat(this.pendingEvents.splice(0))
      : [];
    this.events = [];

    return {
      t: this.time,
      gameMode: this.gameMode,
      matchNumber: this.matchNumber,
      matchState: this.matchState,
      matchTimeLeft: Math.max(0, Math.ceil(this.matchTimeLeft)),
      intermissionLeft: Math.max(0, Math.ceil(this.intermissionLeft)),
      matchResults: this.matchResults,
      storm: this.storm,
      royaleAlive: this.gameMode === 'royale' ? players.length : null,
      royaleTotal: this.gameMode === 'royale' ? Math.max(players.length, this.royaleStartCount) : null,
      castle: this.castle,
      tdWave: this.gameMode === 'td' ? this.tdWave : 0,
      tdMaxWaves: TD_MAX_WAVES,
      tdNextWaveIn: this.gameMode === 'td' && this.tdSpawnQueue.length === 0 && this.skeletons.size === 0 ? Math.max(0, Math.ceil(this.tdWaveCooldown)) : 0,
      tdDefenders: this.gameMode === 'td' ? players.length : 0,
      players,
      towers,
      skeletons,
      pickups,
      projectiles: this.projectiles,
      leaderboard: this._cachedLeaderboard,
      events: drainedEvents
    };
  }

  getSnapshot() {
    const players = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      let towerCount = 0;
      for (const t of this.towers.values()) if (t.ownerId === p.id) towerCount++;

      players.push({
        id: p.id,
        name: p.name,
        colorId: p.colorId,
        heroClass: p.heroClass,
        cosmetics: p.cosmetics,
        isBot: p.isBot,
        isAdmin: !!p.isAdmin,
        godMode: !!p.godMode,
        adminBoost: !!p.adminBoost,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx),
        vy: Math.round(p.vy),
        facing: Math.round(p.facing * 100) / 100,
        hp: Math.round(p.hp),
        maxHp: p.maxHp,
        hitFlash: p.hitFlash,
        dashTimer: p.dashTimer,
        dashCooldown: Math.round(p.dashCooldown * 10) / 10,
        boostTimer: Math.round(p.boostTimer * 10) / 10,
        spawnShield: Math.round((p.spawnShield || 0) * 10) / 10,
        gold: Math.round(p.gold),
        gp: Math.round(p.gp),
        totalGold: Math.round(p.totalGold),
        kills: p.kills,
        skeletonKills: p.skeletonKills,
        bossKills: p.bossKills || 0,
        towersBuilt: p.towersBuilt || 0,
        highestUpgradeLv: p.highestUpgradeLv || 1,
        score: p.score,
        maxArmy: p.maxArmy,
        towerCount,
        upgrades: { ...p.upgrades },
        autoRecruit: p.autoRecruit,
        units: p.units.map(u => ({
          id: u.id,
          type: u.type,
          level: (p.upgrades && p.upgrades[u.type]) || 1,
          x: Math.round(u.x * 10) / 10,
          y: Math.round(u.y * 10) / 10,
          facing: Math.round(u.facing * 100) / 100,
          hp: Math.round(u.hp),
          maxHp: u.maxHp,
          hitFlash: u.hitFlash,
          recoil: u.recoil
        }))
      });
    }

    const towers = [];
    for (const tw of this.towers.values()) {
      towers.push({
        id: tw.id,
        type: tw.type,
        ownerId: tw.ownerId,
        colorId: tw.colorId,
        level: tw.level,
        x: Math.round(tw.x),
        y: Math.round(tw.y),
        angle: Math.round(tw.angle * 100) / 100,
        hp: Math.round(tw.hp),
        maxHp: tw.maxHp,
        hitFlash: tw.hitFlash,
        recoil: tw.recoil
      });
    }

    const skeletons = [];
    for (const sk of this.skeletons.values()) {
      skeletons.push({
        id: sk.id,
        tier: sk.tier,
        isBoss: sk.isBoss,
        x: Math.round(sk.x * 10) / 10,
        y: Math.round(sk.y * 10) / 10,
        facing: Math.round(sk.facing * 100) / 100,
        hp: Math.round(sk.hp),
        maxHp: sk.maxHp,
        hitFlash: sk.hitFlash
      });
    }

    const pickups = [];
    for (const pk of this.pickups.values()) {
      pickups.push({
        id: pk.id,
        kind: pk.kind,
        value: pk.value,
        x: Math.round(pk.x),
        y: Math.round(pk.y),
        bobPhase: pk.bobPhase
      });
    }

    const projectiles = this.projectiles.map(pr => ({
      id: pr.id,
      kind: pr.kind,
      upgraded: !!pr.upgraded,
      colorId: pr.colorId,
      x: Math.round(pr.x * 10) / 10,
      y: Math.round(pr.y * 10) / 10,
      angle: Math.round(pr.angle * 100) / 100
    }));

    return {
      t: Math.round(this.time * 100) / 100,
      gameMode: this.gameMode,
      matchNumber: this.matchNumber,
      matchState: this.matchState,
      matchTimeLeft: Math.max(0, Math.ceil(this.matchTimeLeft)),
      intermissionLeft: Math.max(0, Math.ceil(this.intermissionLeft)),
      matchResults: this.matchResults,
      storm: this.storm ? {
        centerX: this.storm.centerX,
        centerY: this.storm.centerY,
        radius: Math.round(this.storm.radius)
      } : null,
      royaleAlive: this.gameMode === 'royale' ? players.length : null,
      royaleTotal: this.gameMode === 'royale' ? Math.max(players.length, this.royaleStartCount) : null,
      castle: this.castle ? {
        x: this.castle.x,
        y: this.castle.y,
        hp: Math.round(this.castle.hp),
        maxHp: this.castle.maxHp,
        radius: this.castle.radius,
        hitFlash: this.castle.hitFlash
      } : null,
      tdWave: this.gameMode === 'td' ? this.tdWave : 0,
      tdMaxWaves: TD_MAX_WAVES,
      tdNextWaveIn: this.gameMode === 'td' && this.tdSpawnQueue.length === 0 && this.skeletons.size === 0 ? Math.max(0, Math.ceil(this.tdWaveCooldown)) : 0,
      tdDefenders: this.gameMode === 'td' ? players.length : 0,
      players,
      towers,
      skeletons,
      pickups,
      projectiles,
      leaderboard: this.getLeaderboard(8),
      events: this.events.concat(this.pendingEvents.splice(0))
    };
  }
}
