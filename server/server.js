import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { GameEngine } from '../shared/engine.js';
import { TICK_RATE, WORLD_SIZE, TILE_SIZE, DEFAULT_ADMIN_KEY, GAME_MODES } from '../shared/constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const SHARED_DIR = path.join(ROOT_DIR, 'shared');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || DEFAULT_ADMIN_KEY;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath;

  if (urlPath.startsWith('/shared/')) {
    filePath = path.join(SHARED_DIR, urlPath.slice('/shared/'.length));
  } else {
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    filePath = path.join(PUBLIC_DIR, rel);
  }

  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(PUBLIC_DIR) && !resolved.startsWith(SHARED_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(resolved, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolved);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

// Host 3 simultaneous rooms: Classic Arena, Battle Royale, and 10-Player Tower Defense!
const rooms = {
  arena: new GameEngine('arena'),
  royale: new GameEngine('royale'),
  td: new GameEngine('td')
};

const wss = new WebSocketServer({ server });
const clients = new Map(); // ws -> { roomId, playerId, isAdmin }

function getRoom(roomId) {
  return rooms[roomId] || rooms.arena;
}

wss.on('connection', (ws) => {
  clients.set(ws, { roomId: 'arena', playerId: null, isAdmin: false });

  ws.send(JSON.stringify({
    type: 'init',
    worldSize: WORLD_SIZE,
    tileSize: TILE_SIZE,
    crates: rooms.arena.crates
  }));

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const meta = clients.get(ws);
    if (!meta) return;
    const engine = getRoom(meta.roomId);

    if (msg.type === 'adminAuth') {
      const ok = typeof msg.key === 'string' && msg.key.trim() === ADMIN_KEY;
      meta.isAdmin = ok;
      if (ok && meta.playerId) {
        const p = engine.players.get(meta.playerId);
        if (p) p.isAdmin = true;
      }
      ws.send(JSON.stringify({ type: 'adminAuthResult', ok }));
    } else if (msg.type === 'selectMode' && GAME_MODES[msg.mode]) {
      if (meta.playerId) {
        engine.removePlayer(meta.playerId);
        meta.playerId = null;
      }
      meta.roomId = msg.mode;
      ws.send(JSON.stringify({
        type: 'init',
        worldSize: WORLD_SIZE,
        tileSize: TILE_SIZE,
        crates: getRoom(meta.roomId).crates
      }));
    } else if (msg.type === 'join') {
      const targetMode = GAME_MODES[msg.mode] ? msg.mode : meta.roomId;
      if (meta.playerId) {
        getRoom(meta.roomId).removePlayer(meta.playerId);
      }
      meta.roomId = targetMode;
      const targetEngine = getRoom(targetMode);
      const player = targetEngine.addPlayer({
        name: msg.name,
        colorId: msg.colorId,
        heroClass: msg.heroClass || 'king',
        cosmetics: msg.cosmetics || null,
        isBot: false,
        isAdmin: meta.isAdmin
      });
      meta.playerId = player.id;
      ws.send(JSON.stringify({ type: 'joined', playerId: player.id, mode: targetMode }));
    } else if (msg.type === 'input' && meta.playerId) {
      engine.setPlayerInput(meta.playerId, msg);
    } else if (msg.type === 'recruit' && meta.playerId) {
      engine.recruitUnit(meta.playerId, msg.unitType);
    } else if (msg.type === 'upgrade' && meta.playerId) {
      engine.buyUpgrade(meta.playerId, msg.upgradeId);
    } else if (msg.type === 'placeTower' && meta.playerId) {
      engine.placeTower(meta.playerId, msg.towerType);
    } else if (msg.type === 'toggleAuto' && meta.playerId) {
      engine.toggleAutoRecruit(meta.playerId);
    } else if (msg.type === 'leave' && meta.playerId) {
      engine.removePlayer(meta.playerId);
      meta.playerId = null;
    } else if (msg.type === 'adminAction') {
      if (!meta.isAdmin) {
        ws.send(JSON.stringify({ type: 'adminAuthResult', ok: false }));
        return;
      }
      if (msg.action === 'setMode' && msg.payload && GAME_MODES[msg.payload.mode]) {
        // Move admin cleanly to requested mode room
        const oldPlayer = meta.playerId ? engine.players.get(meta.playerId) : null;
        if (meta.playerId) engine.removePlayer(meta.playerId);
        meta.roomId = msg.payload.mode;
        const nextEngine = getRoom(meta.roomId);
        if (oldPlayer) {
          const np = nextEngine.addPlayer({
            name: oldPlayer.name,
            colorId: oldPlayer.colorId,
            heroClass: oldPlayer.heroClass,
            cosmetics: oldPlayer.cosmetics,
            isBot: false,
            isAdmin: true
          });
          meta.playerId = np.id;
          ws.send(JSON.stringify({ type: 'joined', playerId: np.id, mode: meta.roomId }));
        }
        return;
      }
      engine.executeAdminAction(meta.playerId, msg.action, msg.payload || {});
    }
  });

  ws.on('close', () => {
    const meta = clients.get(ws);
    if (meta && meta.playerId) {
      getRoom(meta.roomId).removePlayer(meta.playerId);
    }
    clients.delete(ws);
  });
});

// Authoritative simulation loop for all 3 rooms
const dt = 1 / TICK_RATE;
setInterval(() => {
  const payloads = {};
  for (const [roomId, eng] of Object.entries(rooms)) {
    eng.step(dt);
    payloads[roomId] = JSON.stringify({ type: 'state', state: eng.getSnapshot() });
  }

  for (const [ws, meta] of clients) {
    if (ws.readyState !== 1) continue;
    ws.send(payloads[meta.roomId]);

    if (meta.playerId) {
      const eng = getRoom(meta.roomId);
      const p = eng.players.get(meta.playerId);
      if (p && !p.alive) {
        ws.send(JSON.stringify({
          type: 'dead',
          stats: {
            score: p.score,
            kills: p.kills,
            skeletonKills: p.skeletonKills,
            bossKills: p.bossKills || 0,
            towersBuilt: p.towersBuilt || 0,
            highestUpgradeLv: p.highestUpgradeLv || 1,
            maxArmy: p.maxArmy,
            totalGold: Math.round(p.totalGold),
            survivedSec: Math.round(eng.time - p.spawnTime)
          }
        }));
        eng.removePlayer(meta.playerId);
        meta.playerId = null;
      }
    }
  }
}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`SQUAD.IO Multiplayer Server (Arena + Royale + 10P TD) running at http://localhost:${PORT}`);
});
