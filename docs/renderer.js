import { WORLD_SIZE, TILE_SIZE, TEAM_PALETTES } from './shared/constants.js';

const PALETTE_MAP = new Map(TEAM_PALETTES.map(p => [p.id, p]));
function getPalette(colorId) {
  return PALETTE_MAP.get(colorId) || TEAM_PALETTES[0];
}

export class GameRenderer {
  constructor(canvas, minimapCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    this.minimapCanvas = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.isMobile = (typeof window !== 'undefined') && (
      window.innerWidth <= 860 ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
    );
    this.maxParticles = this.isMobile ? 85 : 220;
    this.maxFloaters = this.isMobile ? 22 : 48;

    this.camera = { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2, zoom: 1.0, shake: 0 };
    this.particles = [];
    this.slashes = [];
    this.floaters = [];
    this.splashes = [];
    this.dashTrails = [];
    this.time = 0;
    this._viewHalfW = 700;
    this._viewHalfH = 700;
    this._minimapAccum = 1;
    this._minimapBg = null;
    this._minimapCrateRef = null;
    this._vigGrad = null;
    this._crateRef = null;
    this._crateLen = -1;
    this._crateGridSet = new Set();

    this._floorPattern = this._createFloorPattern();
  }

  _syncCrateGrid(crates) {
    if (this._crateRef === crates && this._crateLen === crates.length) return;
    this._crateRef = crates;
    this._crateLen = crates.length;
    this._crateGridSet = new Set();
    for (let i = 0; i < crates.length; i++) {
      this._crateGridSet.add(`${crates[i].gx},${crates[i].gy}`);
    }
  }

  _createFloorPattern() {
    const s = TILE_SIZE;
    const grid = 4;
    const off = document.createElement('canvas');
    off.width = s * grid;
    off.height = s * grid;
    const c = off.getContext('2d');

    const lightBases = ['#f2bc72', '#efba6f', '#f4c078', '#edba71'];
    const darkBases = ['#e3a354', '#e09f50', '#e6a658', '#dea052'];

    const drawTile = (gx, gy) => {
      const tx = gx * s;
      const ty = gy * s;
      const isLight = (gx + gy) % 2 === 0;
      const vIdx = (gx * 3 + gy * 5) % 4;
      const base = isLight ? lightBases[vIdx] : darkBases[vIdx];
      const topHi = isLight ? '#f9d092' : '#eeb56a';
      const botSh = isLight ? '#dea050' : '#ce8c3d';
      const gap = '#c9883b';

      c.fillStyle = gap;
      c.fillRect(tx, ty, s, s);
      c.fillStyle = base;
      c.fillRect(tx + 1.5, ty + 1.5, s - 3, s - 3);
      c.fillStyle = topHi;
      c.fillRect(tx + 1.5, ty + 1.5, s - 3, 3.5);
      c.fillRect(tx + 1.5, ty + 1.5, 3.5, s - 3);
      c.fillStyle = botSh;
      c.fillRect(tx + 1.5, ty + s - 5, s - 3, 3.5);
      c.fillRect(tx + s - 5, ty + 1.5, 3.5, s - 3);

      // Subtle sandstone grain & occasional weathered detail
      c.fillStyle = isLight ? 'rgba(180, 114, 42, 0.14)' : 'rgba(130, 74, 22, 0.15)';
      const seed = (gx + 1) * 31 + (gy + 1) * 17;
      for (let d = 0; d < 3; d++) {
        const px = tx + 10 + ((seed * (d + 3) * 13) % (s - 20));
        const py = ty + 10 + ((seed * (d + 5) * 19) % (s - 20));
        c.fillRect(px, py, 2.5, 2.5);
      }

      if ((gx + gy * 2) % 5 === 1) {
        c.strokeStyle = 'rgba(138, 82, 28, 0.22)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(tx + 14, ty + 20);
        c.lineTo(tx + 24, ty + 26);
        c.lineTo(tx + 21, ty + 34);
        c.stroke();
      }
    };

    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        drawTile(gx, gy);
      }
    }

    return this.ctx.createPattern(off, 'repeat');
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.isMobile = w <= 860 || !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    this.maxParticles = this.isMobile ? 85 : 220;
    this.maxFloaters = this.isMobile ? 22 : 48;
    const maxDpr = this.isMobile ? 1.15 : 1.75;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
    if (!this.isMobile) {
      const vig = this.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(20, 10, 4, 0)');
      vig.addColorStop(1, 'rgba(24, 12, 4, 0.24)');
      this._vigGrad = vig;
    } else {
      this._vigGrad = null;
    }
  }

  _isNearCamera(x, y) {
    return Math.abs(x - this.camera.x) <= this._viewHalfW && Math.abs(y - this.camera.y) <= this._viewHalfH;
  }

  ingestEvents(events, myPlayerId) {
    if (!events || !events.length) return;
    for (const ev of events) {
      if (ev.type === 'slash') {
        if (!this._isNearCamera(ev.x, ev.y)) continue;
        if (this.slashes.length < 36) {
          this.slashes.push({
            x: ev.x,
            y: ev.y,
            angle: ev.angle,
            radius: ev.radius || 46,
            color: ev.color || '#ffffff',
            life: 0.18,
            maxLife: 0.18
          });
        }
      } else if (ev.type === 'hit') {
        if (!this._isNearCamera(ev.x, ev.y)) continue;
        if (this.floaters.length < this.maxFloaters) {
          this.floaters.push({
            x: ev.x + (Math.random() - 0.5) * 18,
            y: ev.y - 24,
            text: `-${ev.damage}`,
            color: ev.color || '#ffffff',
            vy: -42,
            life: 0.62,
            maxLife: 0.62,
            scale: 1
          });
        }
        this._spawnBurst(ev.x, ev.y, ev.color || '#ffffff', this.isMobile ? 2 : 4, 85);
      } else if (ev.type === 'death') {
        if (ev.kind === 'hero' && (ev.playerId === myPlayerId || ev.killerId === myPlayerId)) {
          this.camera.shake = Math.max(this.camera.shake, 10);
        }
        if (!this._isNearCamera(ev.x, ev.y)) continue;
        const col = ev.kind === 'skeleton' ? '#f8fafc' : getPalette(ev.colorId).main;
        const count = this.isMobile
          ? (ev.kind === 'hero' || ev.kind === 'tower' ? 12 : ev.isBoss ? 10 : 5)
          : (ev.kind === 'hero' || ev.kind === 'tower' ? 22 : ev.isBoss ? 16 : 9);
        this._spawnBurst(ev.x, ev.y, col, count, ev.kind === 'hero' ? 190 : 125);
      } else if (ev.type === 'crateHit') {
        if (!this._isNearCamera(ev.x, ev.y)) continue;
        this._spawnBurst(ev.x, ev.y, ev.kind === 'magic' ? '#a855f7' : ev.kind === 'cannon' ? '#fb923c' : '#c08241', this.isMobile ? 3 : 5, 95);
      } else if (ev.type === 'splash') {
        if (!this._isNearCamera(ev.x, ev.y)) continue;
        const pal = getPalette(ev.colorId);
        if (this.splashes.length < 24) {
          this.splashes.push({
            x: ev.x,
            y: ev.y,
            maxR: ev.radius,
            color: pal.light,
            life: 0.26,
            maxLife: 0.26
          });
        }
        this._spawnBurst(ev.x, ev.y, pal.light, this.isMobile ? 6 : 10, 130);
      } else if (ev.type === 'pickup' && ev.playerId === myPlayerId) {
        const label = ev.kind === 'gold' ? `+${ev.value}g` :
          ev.kind === 'gp' ? `+${ev.value} GP` :
          ev.kind === 'heal' ? `+CAN` :
          ev.kind === 'recruit' ? `+OKÇU!` : `HIZ!`;
        const col = ev.kind === 'gold' ? '#fde047' :
          ev.kind === 'gp' ? '#c084fc' :
          ev.kind === 'heal' ? '#4ade80' :
          ev.kind === 'recruit' ? '#60a5fa' : '#f472b6';
        this.floaters.push({
          x: ev.x,
          y: ev.y - 20,
          text: label,
          color: col,
          vy: -52,
          life: 0.82,
          maxLife: 0.82,
          scale: 1.15
        });
      } else if (ev.type === 'upgrade') {
        if (this._isNearCamera(ev.x, ev.y)) {
          this._spawnBurst(ev.x, ev.y, '#fde047', this.isMobile ? 10 : 16, 145);
        }
        if (ev.playerId === myPlayerId) {
          this.floaters.push({
            x: ev.x,
            y: ev.y - 36,
            text: `SEVİYE ${ev.level}!`,
            color: '#fde047',
            vy: -58,
            life: 1.0,
            maxLife: 1.0,
            scale: 1.35
          });
        }
      } else if (ev.type === 'towerBuilt') {
        if (this._isNearCamera(ev.x, ev.y)) {
          this._spawnBurst(ev.x, ev.y, '#fbbf24', this.isMobile ? 8 : 14, 110);
        }
      } else if (ev.type === 'recruit') {
        if (this._isNearCamera(ev.x, ev.y)) {
          this._spawnBurst(ev.x, ev.y, '#60a5fa', this.isMobile ? 5 : 9, 95);
        }
      } else if (ev.type === 'dash') {
        if (this._isNearCamera(ev.x, ev.y)) {
          this._spawnBurst(ev.x, ev.y, '#fef3c7', this.isMobile ? 6 : 11, 120);
          this.dashTrails.push({
            x: ev.x,
            y: ev.y,
            color: getPalette(ev.colorId).light,
            life: 0.34,
            maxLife: 0.34
          });
        }
        if (ev.playerId === myPlayerId) {
          this.camera.shake = Math.max(this.camera.shake, 3.5);
        }
      }
    }
  }

  _spawnBurst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 4,
        color,
        life: 0.25 + Math.random() * 0.24,
        maxLife: 0.49
      });
    }
  }

  updateEffects(dt) {
    this.time += dt;
    if (this.camera.shake > 0) {
      this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.91;
      p.vy *= 0.91;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].life -= dt;
      if (this.splashes[i].life <= 0) this.splashes.splice(i, 1);
    }

    for (let i = this.dashTrails.length - 1; i >= 0; i--) {
      this.dashTrails[i].life -= dt;
      if (this.dashTrails[i].life <= 0) this.dashTrails.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
  }

  render(state, crates, myPlayerId, dt) {
    this.updateEffects(dt);
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    let focusPlayer = null;
    if (state && state.players && state.players.length > 0) {
      focusPlayer = state.players.find(p => p.id === myPlayerId);
      if (!focusPlayer && state.leaderboard && state.leaderboard.length > 0) {
        focusPlayer = state.players.find(p => p.id === state.leaderboard[0].id) || state.players[0];
      }
    }

    if (focusPlayer) {
      const lerp = 1 - Math.exp(-dt * 8);
      this.camera.x += (focusPlayer.x - this.camera.x) * lerp;
      this.camera.y += (focusPlayer.y - this.camera.y) * lerp;
      const armySize = (focusPlayer.units ? focusPlayer.units.length : 0) + 1;
      const mobileScale = Math.min(1, Math.min(w, h) / 680);
      const desiredZoom = Math.max(0.42, (1.12 - Math.sqrt(armySize) * 0.052) * (0.8 + mobileScale * 0.2));
      this.camera.zoom += (desiredZoom - this.camera.zoom) * (1 - Math.exp(-dt * 3.5));
    }

    const zoom = this.camera.zoom;
    const shakeX = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake : 0;
    const shakeY = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake : 0;

    ctx.fillStyle = '#5c361a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    const viewHalfW = (w / 2) / zoom + 160;
    const viewHalfH = (h / 2) / zoom + 160;
    this._viewHalfW = viewHalfW;
    this._viewHalfH = viewHalfH;
    const minX = this.camera.x - viewHalfW;
    const maxX = this.camera.x + viewHalfW;
    const minY = this.camera.y - viewHalfH;
    const maxY = this.camera.y + viewHalfH;

    // 1. Checkered Sandstone Floor + Arena Landmarks
    this._syncCrateGrid(crates || []);
    ctx.fillStyle = this._floorPattern;
    ctx.fillRect(TILE_SIZE, TILE_SIZE, WORLD_SIZE - TILE_SIZE * 2, WORLD_SIZE - TILE_SIZE * 2);
    this._drawArenaLandmarks(ctx, minX, maxX, minY, maxY);
    this._drawArenaBorder(ctx);

    if (!state) {
      ctx.restore();
      return;
    }

    // Spawn continuous subtle dash ring trails for actively dashing heroes
    if (dt > 0) {
      for (const p of state.players) {
        if (p.dashTimer > 0 && Math.random() < dt * 24) {
          this.dashTrails.push({
            x: p.x,
            y: p.y,
            color: getPalette(p.colorId).light,
            life: 0.24,
            maxLife: 0.24
          });
        }
      }
    }

    // Dash afterimage rings on ground
    for (const tr of this.dashTrails) {
      const a = Math.max(0, tr.life / tr.maxLife);
      ctx.save();
      ctx.globalAlpha = a * 0.45;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 3 * a;
      ctx.beginPath();
      ctx.ellipse(tr.x, tr.y + 4, 24 + (1 - a) * 14, 16 + (1 - a) * 9, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Pickups
    for (const pk of state.pickups) {
      if (pk.x < minX || pk.x > maxX || pk.y < minY || pk.y > maxY) continue;
      this._drawPickup(ctx, pk);
    }

    // 3. Splash rings on ground
    for (const sp of this.splashes) {
      const p = 1 - sp.life / sp.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.55;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.maxR * (0.35 + p * 0.65), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Y-sorted 2.5D entities (Crates + Castle + Towers + Skeletons + Heroes + Units)
    const drawList = [];
    const leaderId = state.leaderboard && state.leaderboard[0] ? state.leaderboard[0].id : null;

    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.x + c.w < minX || c.x > maxX || c.y + c.h < minY || c.y > maxY) continue;
      drawList.push({ sortY: c.y + c.h, kind: 'crate', data: c });
    }

    if (state.castle) {
      drawList.push({ sortY: state.castle.y + state.castle.radius * 0.7, kind: 'castle', data: state.castle });
    }

    if (state.towers) {
      for (const tw of state.towers) {
        if (tw.x < minX || tw.x > maxX || tw.y < minY || tw.y > maxY) continue;
        drawList.push({ sortY: tw.y + 24, kind: 'tower', data: tw, pal: getPalette(tw.colorId) });
      }
    }

    for (const sk of state.skeletons) {
      if (sk.x < minX || sk.x > maxX || sk.y < minY || sk.y > maxY) continue;
      drawList.push({ sortY: sk.y + 10, kind: 'skeleton', data: sk });
    }

    for (const p of state.players) {
      const pal = getPalette(p.colorId);
      const isLeader = p.id === leaderId;
      const isMe = p.id === myPlayerId;
      if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
        drawList.push({ sortY: p.y + 12, kind: 'hero', data: p, pal, isLeader, isMe });
      }
      for (const u of p.units) {
        if (u.x < minX || u.x > maxX || u.y < minY || u.y > maxY) continue;
        drawList.push({ sortY: u.y + 10, kind: 'unit', data: u, pal, player: p });
      }
    }

    drawList.sort((a, b) => a.sortY - b.sortY);

    // Crate shadows (aligned strictly to crate footprint — no upward overhang!)
    ctx.fillStyle = 'rgba(72, 38, 12, 0.28)';
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (c.x + c.w < minX || c.x > maxX || c.y + c.h < minY || c.y > maxY) continue;
      ctx.fillRect(c.x - 5, c.y + 6, c.w + 3, c.h + 3);
    }

    for (let i = 0; i < drawList.length; i++) {
      const item = drawList[i];
      if (item.kind === 'crate') this._drawCrate(ctx, item.data);
      else if (item.kind === 'castle') this._drawCastle(ctx, item.data);
      else if (item.kind === 'tower') this._drawTower(ctx, item.data, item.pal);
      else if (item.kind === 'skeleton') this._drawSkeleton(ctx, item.data);
      else if (item.kind === 'unit') this._drawUnit(ctx, item.data, item.pal);
      else if (item.kind === 'hero') this._drawHero(ctx, item.data, item.pal, item.isLeader, item.isMe);
    }

    // 5. Projectiles
    for (const pr of state.projectiles) {
      if (pr.x < minX || pr.x > maxX || pr.y < minY || pr.y > maxY) continue;
      this._drawProjectile(ctx, pr);
    }

    // 6. Sword Slash Arcs
    for (const sl of this.slashes) {
      const t = sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 7 * t;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sl.radius, -0.85, 0.85);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Battle Royale Storm Overlay
    if (state.storm) {
      this._drawStorm(ctx, state.storm);
    }

    // 9. Hero & Castle Overlays
    if (state.castle) {
      this._drawCastleOverlay(ctx, state.castle);
    }
    for (const p of state.players) {
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      this._drawHeroOverlay(ctx, p, getPalette(p.colorId), p.id === leaderId, p.id === myPlayerId);
    }

    // 10. Floating Numbers
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const alpha = Math.min(1, (f.life / f.maxLife) * 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(15 * f.scale)}px "Segoe UI", system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(20, 12, 6, 0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();

    // Cached subtle edge vignette on desktop (skipped on mobile for max GPU FPS!)
    if (this._vigGrad) {
      ctx.fillStyle = this._vigGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // Storm Warning Vignette when local player is outside safe zone!
    if (state.storm && focusPlayer && focusPlayer.id === myPlayerId) {
      const d = Math.hypot(focusPlayer.x - state.storm.centerX, focusPlayer.y - state.storm.centerY);
      if (d > state.storm.radius) {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.48)';
        ctx.lineWidth = 28;
        ctx.strokeRect(0, 0, w, h);
      }
    }

    if (this.mctx) {
      this._minimapAccum += dt;
      if (this._minimapAccum >= 0.12) {
        this._minimapAccum = 0;
        this._renderMinimap(state, crates, myPlayerId, leaderId);
      }
    }
  }

  _drawArenaLandmarks(ctx, minX, maxX, minY, maxY) {
    const cx = WORLD_SIZE / 2;
    const cy = WORLD_SIZE / 2;
    const pad = TILE_SIZE;
    const roadHalf = TILE_SIZE * 1.45;

    ctx.save();

    // 4 Cardinal Stone Avenues for instant spatial orientation
    ctx.fillStyle = 'rgba(130, 74, 24, 0.13)';
    if (cx + roadHalf >= minX && cx - roadHalf <= maxX) {
      ctx.fillRect(cx - roadHalf, pad, roadHalf * 2, WORLD_SIZE - pad * 2);
      ctx.strokeStyle = 'rgba(116, 62, 18, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - roadHalf, pad);
      ctx.lineTo(cx - roadHalf, WORLD_SIZE - pad);
      ctx.moveTo(cx + roadHalf, pad);
      ctx.lineTo(cx + roadHalf, WORLD_SIZE - pad);
      ctx.stroke();
    }
    if (cy + roadHalf >= minY && cy - roadHalf <= maxY) {
      ctx.fillRect(pad, cy - roadHalf, WORLD_SIZE - pad * 2, roadHalf * 2);
      ctx.strokeStyle = 'rgba(116, 62, 18, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pad, cy - roadHalf);
      ctx.lineTo(WORLD_SIZE - pad, cy - roadHalf);
      ctx.moveTo(pad, cy + roadHalf);
      ctx.lineTo(WORLD_SIZE - pad, cy + roadHalf);
      ctx.stroke();
    }

    // Central Royal Arena Medallion (only if visible)
    const medR = 310;
    if (cx + medR >= minX && cx - medR <= maxX && cy + medR >= minY && cy - medR <= maxY) {
      // Outer worn sandstone ring
      ctx.fillStyle = 'rgba(166, 98, 36, 0.16)';
      ctx.beginPath();
      ctx.arc(cx, cy, medR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(122, 66, 20, 0.34)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, medR - 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(254, 226, 150, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, medR - 22, 0, Math.PI * 2);
      ctx.stroke();

      // Inner battle circle + 8-point compass ticks
      ctx.fillStyle = 'rgba(245, 198, 122, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, 150, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(142, 78, 26, 0.36)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 150, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(122, 66, 20, 0.28)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 155, cy + Math.sin(a) * 155);
        ctx.lineTo(cx + Math.cos(a) * (medR - 26), cy + Math.sin(a) * (medR - 26));
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _drawArenaBorder(ctx) {
    const t = TILE_SIZE;
    const inner = WORLD_SIZE - t * 2;
    ctx.save();
    // Soft inner drop shadow cast by the fortress wall onto the arena floor
    ctx.strokeStyle = 'rgba(58, 28, 8, 0.22)';
    ctx.lineWidth = 26;
    ctx.strokeRect(t + 11, t + 11, inner - 22, inner - 22);

    ctx.strokeStyle = '#5c3114';
    ctx.lineWidth = 22;
    ctx.strokeRect(t - 11, t - 11, inner + 22, inner + 22);

    ctx.strokeStyle = '#b97838';
    ctx.lineWidth = 6;
    ctx.strokeRect(t - 4, t - 4, inner + 8, inner + 8);

    ctx.strokeStyle = '#fde68a';
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 2;
    ctx.strokeRect(t - 1, t - 1, inner + 2, inner + 2);
    ctx.restore();
  }

  _drawStorm(ctx, storm) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-600, -600, WORLD_SIZE + 1200, WORLD_SIZE + 1200);
    ctx.arc(storm.centerX, storm.centerY, storm.radius, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.24)';
    ctx.fill('evenodd');

    // Pulsing glowing storm edge (fast double-stroke instead of expensive shadowBlur!)
    const baseW = 8 + Math.sin(this.time * 5) * 2;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.32)';
    ctx.lineWidth = baseW + 12;
    ctx.beginPath();
    ctx.arc(storm.centerX, storm.centerY, storm.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = baseW;
    ctx.beginPath();
    ctx.arc(storm.centerX, storm.centerY, storm.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawCastle(ctx, castle) {
    const x = castle.x;
    const y = castle.y;
    const r = castle.radius;
    const flash = castle.hitFlash > 0;

    ctx.save();
    // Wide fortress shadow
    ctx.fillStyle = 'rgba(65, 36, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(x - 6, y + 14, r + 10, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base stone courtyard
    ctx.fillStyle = flash ? '#fecaca' : '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x - r, y - r, r * 2, r * 2, 18);
    ctx.fill();
    ctx.stroke();

    // Elevated upper wall
    ctx.fillStyle = flash ? '#ffffff' : '#94a3b8';
    ctx.beginPath();
    ctx.roundRect(x - r + 8, y - r - 12, (r - 8) * 2, (r - 8) * 2, 14);
    ctx.fill();
    ctx.stroke();

    // Inner royal courtyard floor
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(x - r + 20, y - r, (r - 20) * 2, (r - 20) * 2, 10);
    ctx.fill();

    // 4 Corner Watchtowers with Royal Blue/Gold roofs
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [cx, cy] of corners) {
      const tx = x + cx * (r - 12);
      const ty = y + cy * (r - 12) - 10;
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(tx, ty, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(tx, ty - 4, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(tx, ty - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Floating Sacred Crystal!
    const bob = Math.sin(this.time * 4) * 5;
    ctx.save();
    ctx.translate(x, y - 16 + bob);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(18, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _drawCastleOverlay(ctx, castle) {
    const x = castle.x;
    const y = castle.y - castle.radius - 34;
    const bw = 136;
    const bh = 12;
    const pct = Math.max(0, Math.min(1, castle.hp / castle.maxHp));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y, bw, bh, 6);
    ctx.fill();

    ctx.fillStyle = pct > 0.5 ? '#38bdf8' : pct > 0.25 ? '#fbbf24' : '#ef4444';
    if (pct > 0) {
      ctx.beginPath();
      ctx.roundRect(x - bw / 2 + 1.5, y + 1.5, (bw - 3) * pct, bh - 3, 4.5);
      ctx.fill();
    }

    ctx.font = '900 14px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    const label = `🏰 KUTSAL KALE  ${castle.hp} / ${castle.maxHp}`;
    ctx.strokeText(label, x, y - 6);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, x, y - 6);
    ctx.restore();
  }

  _drawTower(ctx, tw, pal) {
    const x = tw.x;
    const y = tw.y;
    const flash = tw.hitFlash > 0;
    const isCannon = tw.type === 'cannon';
    const isElite = tw.level >= 3;

    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(65, 36, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x - 4, y + 10, 30, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone Tower Base (2.5D cylindrical keep)
    ctx.fillStyle = flash ? '#ffffff' : isElite ? '#d97706' : '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, y + 4, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Elevated Stone Top Platform
    ctx.fillStyle = flash ? '#ffffff' : isElite ? '#fbbf24' : '#94a3b8';
    ctx.beginPath();
    ctx.arc(x, y - 10, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Team-colored inner roof ring
    ctx.fillStyle = pal.main;
    ctx.beginPath();
    ctx.arc(x, y - 10, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotating Turret Weapon
    ctx.save();
    ctx.translate(x, y - 12);
    ctx.rotate(tw.angle);
    const kick = tw.recoil ? -4 : 0;

    if (isCannon) {
      // Heavy Siege Cannon Barrel
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = isElite ? '#fde047' : '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-8 + kick, -8, 30, 16, 5);
      ctx.fill();
      ctx.stroke();
      // Glowing ember muzzle
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(19 + kick, -5, 4, 10);
    } else {
      // Twin Crossbow Ballista
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(6 + kick, 0, 16, -1.05, 1.05);
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6 + kick, -2.5, 28, 5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(20 + kick, -2, 6, 4);
    }
    ctx.restore();

    // Level tag & HP bar
    const bw = 44;
    const pct = Math.max(0, Math.min(1, tw.hp / tw.maxHp));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(x - bw / 2, y - 40, bw, 5.5);
    ctx.fillStyle = pal.light;
    ctx.fillRect(x - bw / 2 + 1, y - 39, (bw - 2) * pct, 3.5);

    if (tw.level > 1) {
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      const lvStr = `Lv.${tw.level}`;
      ctx.strokeText(lvStr, x, y - 43);
      ctx.fillText(lvStr, x, y - 43);
    }

    ctx.restore();
  }

  _drawCrate(ctx, c) {
    // Strictly aligned inside [c.x, c.x + c.w] x [c.y, c.y + c.h] so units north of crates NEVER clip!
    const hasBelow = this._crateGridSet.has(`${c.gx},${c.gy + 1}`);
    const frontH = hasBelow ? 0 : 14;
    const x = c.x;
    const y = c.y;
    const w = c.w;
    const topH = c.h - frontH;

    // 2.5D Front Wall (only on exposed south faces so stacked walls look cohesive!)
    if (frontH > 0) {
      ctx.fillStyle = '#6f411e';
      ctx.fillRect(x, y + topH, w, frontH);
      ctx.fillStyle = '#593215';
      ctx.fillRect(x + 4, y + topH + 3, w - 8, frontH - 6);
      ctx.strokeStyle = '#44240d';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 0.8, y + topH + 0.8, w - 1.6, frontH - 1.6);
    }

    // Wooden Top Panel
    ctx.fillStyle = '#bc7c3c';
    ctx.fillRect(x, y, w, topH);

    const insetX = 8;
    const insetY = hasBelow ? 8 : 7;
    ctx.fillStyle = '#9c5f27';
    ctx.fillRect(x + insetX, y + insetY, w - insetX * 2, topH - insetY * 2);

    // Wood plank lines
    ctx.strokeStyle = 'rgba(66, 34, 12, 0.44)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + insetX, y + topH * 0.36);
    ctx.lineTo(x + w - insetX, y + topH * 0.36);
    ctx.moveTo(x + insetX, y + topH * 0.66);
    ctx.lineTo(x + w - insetX, y + topH * 0.66);
    ctx.stroke();

    // Subtle top-left bevel highlight
    ctx.fillStyle = 'rgba(255, 228, 178, 0.34)';
    ctx.fillRect(x + 1, y + 1, w - 2, 3.5);
    ctx.fillRect(x + 1, y + 1, 3.5, topH - 2);

    // Corner iron rivets
    ctx.fillStyle = '#5a3519';
    const rOff = 4.5;
    ctx.fillRect(x + rOff, y + rOff, 3, 3);
    ctx.fillRect(x + w - rOff - 3, y + rOff, 3, 3);
    ctx.fillRect(x + rOff, y + topH - rOff - 3, 3, 3);
    ctx.fillRect(x + w - rOff - 3, y + topH - rOff - 3, 3, 3);

    // Crisp outer + inner border
    ctx.strokeStyle = '#542f13';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x + 0.9, y + 0.9, w - 1.8, topH - 1.8);
    ctx.strokeRect(x + insetX, y + insetY, w - insetX * 2, topH - insetY * 2);
  }

  _drawShadow(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(65, 36, 12, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawHeroAura(ctx, x, y, auraId) {
    if (!auraId || auraId === 'none') return;
    ctx.save();
    ctx.translate(x, y + 6);
    const t = this.time;

    if (auraId === 'fire_ring') {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -t * 36;
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 21, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting ember sparks
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const a = t * 2.6 + (i * Math.PI) / 2;
        ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 30, Math.sin(a) * 21, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (auraId === 'ice_stars') {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 31, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < 5; i++) {
        const a = -t * 1.9 + (i * Math.PI * 2) / 5;
        const px = Math.cos(a) * 31;
        const py = Math.sin(a) * 22;
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py - 5);
        ctx.lineTo(px + 3.5, py);
        ctx.lineTo(px, py + 5);
        ctx.lineTo(px - 3.5, py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (auraId === 'royal_gold') {
      const pulse = 0.78 + Math.sin(t * 4) * 0.16;
      ctx.fillStyle = `rgba(251, 191, 36, ${0.14 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 35, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 33, 23, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 7]);
      ctx.lineDashOffset = t * 22;
      ctx.beginPath();
      ctx.ellipse(0, 0, 27, 18.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (auraId === 'shadow_vortex') {
      ctx.fillStyle = 'rgba(88, 28, 135, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 35, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([12, 8]);
      ctx.lineDashOffset = t * 44;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#581c87';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -t * 32;
      ctx.beginPath();
      ctx.ellipse(0, 0, 25, 17, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawHeroHat(ctx, hatId, heroClass, pal, flash) {
    if (!hatId || hatId === 'none') {
      if (heroClass === 'archmage') {
        ctx.fillStyle = flash ? '#ffffff' : pal.main;
        ctx.beginPath();
        ctx.ellipse(0, -10, 17, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-10, -11);
        ctx.lineTo(0, -30);
        ctx.lineTo(10, -11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-9, -13, 18, 3.5);
      } else if (heroClass === 'ranger') {
        ctx.fillStyle = flash ? '#ffffff' : pal.dark;
        ctx.beginPath();
        ctx.arc(0, -8, 14.5, Math.PI * 0.85, Math.PI * 2.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.ellipse(7, -14, 5, 2.5, -0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = flash ? '#ffffff' : '#e68a2e';
        ctx.beginPath();
        ctx.arc(0, -8, 14, Math.PI * 0.85, Math.PI * 2.25);
        ctx.quadraticCurveTo(10, -1, 0, -2);
        ctx.quadraticCurveTo(-11, -1, -13, -7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (!flash) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.ellipse(-3, -13, 6.5, 3.8, -0.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }

    if (hatId === 'bandana') {
      // Base hair + bold warrior bandana with fluttering tails
      ctx.fillStyle = flash ? '#ffffff' : '#3b2414';
      ctx.beginPath();
      ctx.arc(0, -8, 13.8, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      const wave = Math.sin(this.time * 7) * 2.5;
      ctx.fillStyle = flash ? '#ffffff' : '#ea580c';
      ctx.beginPath();
      ctx.moveTo(11, -11);
      ctx.lineTo(22, -14 + wave);
      ctx.lineTo(19, -8 + wave);
      ctx.lineTo(11, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillRect(-13.5, -13, 27, 5.5);
      ctx.strokeRect(-13.5, -13, 27, 5.5);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4, -12, 8, 3.5);
    } else if (hatId === 'viking') {
      // Curved ivory horns
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -11);
      ctx.quadraticCurveTo(-24, -14, -21, -26);
      ctx.quadraticCurveTo(-17, -18, -9, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(11, -11);
      ctx.quadraticCurveTo(24, -14, 21, -26);
      ctx.quadraticCurveTo(17, -18, 9, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iron dome + golden band
      ctx.fillStyle = flash ? '#ffffff' : '#94a3b8';
      ctx.strokeStyle = '#1f140d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -8, 14.5, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-14, -10.5, 28, 3.8);
      ctx.strokeRect(-14, -10.5, 28, 3.8);
    } else if (hatId === 'royal_crown') {
      // Hair under crown
      ctx.fillStyle = flash ? '#ffffff' : '#92400e';
      ctx.beginPath();
      ctx.arc(0, -8, 13.8, Math.PI * 0.9, Math.PI * 2.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Imperial ruby crown
      ctx.fillStyle = flash ? '#ffffff' : '#fbbf24';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -11);
      ctx.lineTo(-14, -23);
      ctx.lineTo(-6, -17);
      ctx.lineTo(0, -26);
      ctx.lineTo(6, -17);
      ctx.lineTo(14, -23);
      ctx.lineTo(12, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ruby gem
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -15, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fecaca';
      ctx.beginPath();
      ctx.arc(-1, -16, 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (hatId === 'samurai') {
      // Dark iron Kabuto helmet with crimson cords & golden crescent crest
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-17, -6);
      ctx.quadraticCurveTo(-15, -20, 0, -21);
      ctx.quadraticCurveTo(15, -20, 17, -6);
      ctx.lineTo(12, -8);
      ctx.lineTo(-12, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e11d48';
      ctx.fillRect(-13, -10.5, 26, 3);

      // Golden Maedate crescent horns
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(-13, -27);
      ctx.lineTo(-4, -18);
      ctx.lineTo(0, -23);
      ctx.lineTo(4, -18);
      ctx.lineTo(13, -27);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (hatId === 'dragon_helm') {
      // Obsidian & gold winged dragon helm with glowing visor
      ctx.fillStyle = flash ? '#ffffff' : '#1c1917';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;

      // Swept dragon wing fins
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(-24, -22);
      ctx.lineTo(-17, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(12, -10);
      ctx.lineTo(24, -22);
      ctx.lineTo(17, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Full helm dome
      ctx.beginPath();
      ctx.arc(0, -7, 15, Math.PI * 0.88, Math.PI * 2.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Golden ridge & glowing ember eyes
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-2.5, -22, 5, 13);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-7.5, -8, 5, 2.6);
      ctx.fillRect(2.5, -8, 5, 2.6);
    }
  }

  _drawHero(ctx, p, pal, isLeader, isMe) {
    const speed = Math.hypot(p.vx || 0, p.vy || 0);
    const bob = speed > 10 ? Math.abs(Math.sin(this.time * 12)) * 4.5 : Math.sin(this.time * 3) * 1;
    const x = p.x;
    const y = p.y - bob;
    const heroLv = (p.upgrades && p.upgrades.hero) || 1;
    const isUpgraded = heroLv >= 3;
    const heroClass = p.heroClass || 'king';
    const cos = p.cosmetics || {};
    const outfit = cos.outfit || 'default';
    const hat = cos.hat || 'none';
    const weaponSkin = cos.weapon || 'default';
    const aura = cos.aura || 'none';

    if (aura !== 'none') {
      this._drawHeroAura(ctx, p.x, p.y, aura);
    }

    if (isMe || isLeader) {
      ctx.save();
      ctx.strokeStyle = isLeader ? 'rgba(251, 191, 36, 0.85)' : 'rgba(59, 130, 246, 0.65)';
      ctx.lineWidth = isLeader ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 26, 18, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (p.godMode) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 33, 23, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 33, 23, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.spawnShield > 0) {
      const pulse = 0.55 + Math.sin(this.time * 8) * 0.25;
      ctx.save();
      ctx.fillStyle = `rgba(56, 189, 248, ${0.14 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 36, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.85 * pulse})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = -this.time * 24;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 36, 26, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.boostTimer > 0 || p.adminBoost) {
      ctx.save();
      ctx.strokeStyle = p.adminBoost ? '#fbbf24' : '#f472b6';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 6, 30, 21, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this._drawShadow(ctx, p.x, p.y + 4, 19, 12);

    ctx.save();
    ctx.translate(x, y);

    // Weapon Skin Theme
    const wepTheme = weaponSkin === 'flame'
      ? { blade: '#fb923c', edge: '#9a3412', glow: '#f97316', bow: '#ea580c', arrow: '#fde047', orb: '#fb923c' }
      : weaponSkin === 'frost_blade'
      ? { blade: '#bae6fd', edge: '#0284c7', glow: '#38bdf8', bow: '#38bdf8', arrow: '#e0f2fe', orb: '#7dd3fc' }
      : weaponSkin === 'emerald_venom'
      ? { blade: '#86efac', edge: '#15803d', glow: '#22c55e', bow: '#16a34a', arrow: '#bbf7d0', orb: '#4ade80' }
      : weaponSkin === 'void_edge'
      ? { blade: '#d8b4fe', edge: '#581c87', glow: '#a855f7', bow: '#7e22ce', arrow: '#f0abfc', orb: '#c084fc' }
      : null;

    // Hero Class Weapon (fast halo glow instead of GPU-stalling shadowBlur!)
    ctx.save();
    if (heroClass === 'ranger') {
      ctx.rotate(p.facing);
      if (wepTheme) {
        ctx.strokeStyle = wepTheme.glow;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(10, 0, 15, -1.2, 1.2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = wepTheme ? wepTheme.bow : isUpgraded ? '#fbbf24' : '#78350f';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(10, 0, 15, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = wepTheme ? wepTheme.arrow : '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(29, 0);
      ctx.stroke();
    } else if (heroClass === 'archmage') {
      ctx.rotate(p.facing + 0.35);
      ctx.strokeStyle = wepTheme ? wepTheme.edge : '#78350f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, 10);
      ctx.lineTo(30, 10);
      ctx.stroke();
      const orbCol = wepTheme ? wepTheme.orb : isUpgraded ? '#fde047' : pal.light;
      ctx.fillStyle = wepTheme ? wepTheme.glow : orbCol;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(32, 10, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = orbCol;
      ctx.beginPath();
      ctx.arc(32, 10, 6.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic King Broadsword (supports Weapon Skins + Lv 3+ Golden!)
      ctx.rotate(p.facing + 0.55);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(10, -2.5, 8, 5);
      ctx.fillStyle = wepTheme ? wepTheme.glow : '#fbbf24';
      ctx.fillRect(16, -8, 4.5, 16);
      if (wepTheme) {
        ctx.fillStyle = wepTheme.glow;
        ctx.globalAlpha = 0.26;
        ctx.beginPath();
        ctx.ellipse(36, 0, 19, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = wepTheme ? wepTheme.blade : isUpgraded ? '#fef08a' : '#f8fafc';
      ctx.strokeStyle = wepTheme ? wepTheme.edge : isUpgraded ? '#b45309' : '#334155';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(20, -5);
      ctx.lineTo(44, -2.2);
      ctx.lineTo(52, 0);
      ctx.lineTo(44, 2.2);
      ctx.lineTo(20, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Outfit / Armor Skin Palette
    const outfitTheme = outfit === 'shadow'
      ? { body: '#18181b', cloak: '#6b21a8', trim: '#c084fc' }
      : outfit === 'paladin'
      ? { body: '#eab308', cloak: '#f8fafc', trim: '#fef08a' }
      : outfit === 'crimson'
      ? { body: '#7f1d1d', cloak: '#dc2626', trim: '#fb923c' }
      : outfit === 'frost'
      ? { body: '#0369a1', cloak: '#bae6fd', trim: '#e0f2fe' }
      : outfit === 'celestial'
      ? { body: '#1e1b4b', cloak: '#d97706', trim: '#fde047' }
      : null;

    const flash = p.hitFlash > 0;
    // Body / Armor
    ctx.fillStyle = flash ? '#ffffff' : outfitTheme ? outfitTheme.body : isUpgraded ? '#b45309' : '#1e3a5f';
    ctx.strokeStyle = outfitTheme && !flash ? outfitTheme.trim : '#1f140d';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 4, 15.8, 13.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Team / Outfit shoulder cloak
    ctx.fillStyle = flash ? '#ffffff' : outfitTheme ? outfitTheme.cloak : pal.main;
    ctx.strokeStyle = '#1f140d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 6, 13.2, 8.2, 0, 0, Math.PI);
    ctx.fill();
    ctx.stroke();

    // Extra ornate chest emblem for Epik/Efsanevi outfits
    if (!flash && outfitTheme) {
      ctx.fillStyle = outfitTheme.trim;
      ctx.beginPath();
      ctx.arc(-11, 2, 3.2, 0, Math.PI * 2);
      ctx.arc(11, 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (outfit === 'celestial' || outfit === 'paladin') {
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.lineTo(4, 8);
        ctx.lineTo(0, 12);
        ctx.lineTo(-4, 8);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Head
    ctx.fillStyle = flash ? '#ffffff' : '#fed7aa';
    ctx.strokeStyle = '#1f140d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Headgear / Hat Skin (or class default)
    this._drawHeroHat(ctx, hat, heroClass, pal, flash);

    // Golden Crown for #1 Leader OR Lv 4+ Hero (skipped if already wearing Royal Crown hat!)
    if ((isLeader || heroLv >= 4) && hat !== 'royal_crown') {
      const cy = hat === 'none' && heroClass === 'archmage' ? -30 : -23;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, cy);
      ctx.lineTo(-10, cy - 9);
      ctx.lineTo(-4, cy - 4);
      ctx.lineTo(0, cy - 11);
      ctx.lineTo(4, cy - 4);
      ctx.lineTo(10, cy - 9);
      ctx.lineTo(9, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  renderHeroPreview(previewCanvas, { heroClass = 'king', colorId = 'blue', cosmetics = {} } = {}) {
    if (!previewCanvas) return;
    const pctx = previewCanvas.getContext('2d');
    if (!pctx) return;
    const w = previewCanvas.width;
    const h = previewCanvas.height;

    pctx.clearRect(0, 0, w, h);

    // Warm royal pedestal backdrop
    const bg = pctx.createRadialGradient(w / 2, h * 0.48, 12, w / 2, h * 0.5, w * 0.62);
    bg.addColorStop(0, '#5a3216');
    bg.addColorStop(1, '#241308');
    pctx.fillStyle = bg;
    pctx.fillRect(0, 0, w, h);

    // Subtle stone pedestal disc
    pctx.save();
    pctx.fillStyle = 'rgba(242, 188, 114, 0.22)';
    pctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    pctx.lineWidth = 2;
    pctx.beginPath();
    pctx.ellipse(w / 2, h * 0.68, w * 0.34, h * 0.14, 0, 0, Math.PI * 2);
    pctx.fill();
    pctx.stroke();
    pctx.restore();

    const pal = getPalette(colorId);
    const dummyHero = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      facing: -0.25 + Math.sin(this.time * 1.4) * 0.35,
      heroClass,
      cosmetics,
      upgrades: { hero: 1 },
      hitFlash: 0,
      godMode: false,
      spawnShield: 0,
      boostTimer: 0,
      adminBoost: false
    };

    pctx.save();
    pctx.translate(w / 2, h * 0.57);
    const scale = Math.min(w, h) / 96;
    pctx.scale(scale, scale);
    this._drawHero(pctx, dummyHero, pal, false, false);
    pctx.restore();
  }

  _drawUnit(ctx, u, pal) {
    const bob = Math.abs(Math.sin(this.time * 11 + u.x * 0.05)) * 3;
    const x = u.x;
    const y = u.y - bob;
    const lv = u.level || 1;
    const isElite = lv >= 3;

    this._drawShadow(ctx, u.x, u.y + 3, 13, 8.5);

    ctx.save();
    ctx.translate(x, y);

    const flash = u.hitFlash > 0;
    const outline = '#1f1610';

    if (u.type === 'archer') {
      ctx.save();
      ctx.rotate(u.facing);
      const pull = u.recoil ? -3 : 0;
      ctx.strokeStyle = isElite ? '#fbbf24' : '#6b3e1d';
      ctx.lineWidth = isElite ? 3.8 : 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(8 + pull, 0, 12, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(8 + pull + Math.cos(-1.15) * 12, Math.sin(-1.15) * 12);
      ctx.lineTo(6 + pull, 0);
      ctx.lineTo(8 + pull + Math.cos(1.15) * 12, Math.sin(1.15) * 12);
      ctx.stroke();
      ctx.strokeStyle = isElite ? '#fde047' : '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6 + pull, 0);
      ctx.lineTo(22 + pull, 0);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = flash ? '#ffffff' : pal.dark;
      ctx.strokeStyle = isElite ? '#fbbf24' : outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#ffffff' : pal.main;
      ctx.strokeStyle = outline;
      ctx.beginPath();
      ctx.ellipse(0, -4, 11.5, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (!flash) {
        ctx.fillStyle = isElite ? '#fde047' : pal.light;
        ctx.beginPath();
        ctx.ellipse(-2.5, -8, 5.5, 4, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (u.type === 'knight') {
      // Upgraded Paladin Knight at Lv 3+: Golden Armor + Radiant Tower Shield + Glowing Blade!
      ctx.save();
      ctx.rotate(u.facing);
      ctx.fillStyle = isElite ? '#fef08a' : '#f1f5f9';
      ctx.strokeStyle = isElite ? '#b45309' : '#334155';
      ctx.lineWidth = 1.8;
      ctx.fillRect(10, 6, isElite ? 21 : 17, isElite ? 4.8 : 4);
      ctx.strokeRect(10, 6, isElite ? 21 : 17, isElite ? 4.8 : 4);

      ctx.fillStyle = isElite ? '#fbbf24' : pal.main;
      ctx.strokeStyle = isElite ? '#fef08a' : '#e2e8f0';
      ctx.lineWidth = isElite ? 2.6 : 2.2;
      ctx.beginPath();
      ctx.ellipse(11, -10, isElite ? 6.5 : 5, isElite ? 11 : 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = flash ? '#ffffff' : isElite ? '#d97706' : '#64748b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 3, isElite ? 14.5 : 13.5, isElite ? 12.5 : 11.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#ffffff' : isElite ? '#fde047' : lv >= 2 ? '#e2e8f0' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, -5, 11.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-6, -5, 12, 2.8);

      ctx.fillStyle = flash ? '#ffffff' : pal.main;
      ctx.beginPath();
      ctx.ellipse(0, -14.5, 4.8, isElite ? 7.5 : 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (u.type === 'mage') {
      ctx.save();
      ctx.rotate(u.facing);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, 9);
      ctx.lineTo(22, 9);
      ctx.stroke();
      const orbCol = isElite ? '#fde047' : pal.light;
      ctx.fillStyle = orbCol;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(23, 9, isElite ? 9.5 : 7.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(23, 9, isElite ? 5.8 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = flash ? '#ffffff' : pal.dark;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#ffffff' : pal.main;
      ctx.beginPath();
      ctx.ellipse(0, -4, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(0, isElite ? -24 : -21);
      ctx.lineTo(8, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (!flash) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-7, -7, 14, 3);
      }
    }

    if (u.hp < u.maxHp) {
      const bw = 24;
      const pct = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(-bw / 2, -23, bw, 4);
      ctx.fillStyle = pct > 0.5 ? '#4ade80' : pct > 0.25 ? '#facc15' : '#f87171';
      ctx.fillRect(-bw / 2 + 0.5, -22.5, (bw - 1) * pct, 3);
    }

    ctx.restore();
  }

  _drawSkeleton(ctx, sk) {
    const scale = sk.isBoss ? 1.48 : sk.tier === 'brute' ? 1.24 : 1.0;
    const bob = Math.abs(Math.sin(this.time * 10 + sk.x * 0.08)) * 3;
    const x = sk.x;
    const y = sk.y - bob;

    this._drawShadow(ctx, sk.x, sk.y + 4, 12 * scale, 8 * scale);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const flash = sk.hitFlash > 0;

    if (sk.isBoss) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 5, 17, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Weapon
    ctx.save();
    ctx.rotate(sk.facing + 0.45);
    ctx.fillStyle = sk.tier === 'brute' ? '#64748b' : '#57361c';
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 1.5;
    ctx.fillRect(8, -2.5, sk.tier === 'brute' ? 16 : 13, 5);
    ctx.strokeRect(8, -2.5, sk.tier === 'brute' ? 16 : 13, 5);
    ctx.restore();

    ctx.fillStyle = sk.tier === 'brute' ? '#475569' : '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 4, 8.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#fecaca' : '#f8fafc';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -14, 20, 17, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-5, 0, 10, 3);

    ctx.fillStyle = sk.isBoss ? '#dc2626' : '#0f172a';
    ctx.beginPath();
    ctx.arc(-4, -5.5, 2.7, 0, Math.PI * 2);
    ctx.arc(4, -5.5, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Brute dark horned helmet
    if (sk.tier === 'brute') {
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(0, -11, 10.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Boss crown
    if (sk.isBoss) {
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, -14);
      ctx.lineTo(-8, -21);
      ctx.lineTo(-3, -17);
      ctx.lineTo(0, -23);
      ctx.lineTo(3, -17);
      ctx.lineTo(8, -21);
      ctx.lineTo(7, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (sk.hp < sk.maxHp || sk.isBoss || sk.tier === 'brute') {
      const bw = 24;
      const pct = Math.max(0, sk.hp / sk.maxHp);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(-bw / 2, -23, bw, 4);
      ctx.fillStyle = sk.isBoss ? '#fbbf24' : '#f87171';
      ctx.fillRect(-bw / 2 + 0.5, -22.5, (bw - 1) * pct, 3);
    }

    ctx.restore();
  }

  _drawPickup(ctx, pk) {
    const bob = Math.sin(this.time * 4.5 + pk.bobPhase) * 3.5;
    const x = pk.x;
    const y = pk.y + bob;

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(65, 36, 12, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 10 - bob, 10, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pk.kind === 'gold') {
      const big = pk.value >= 20;
      const r = big ? 11 : 8.5;
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (pk.kind === 'gp') {
      // Glowing violet-cyan Upgrade Point crystal!
      ctx.fillStyle = '#a855f7';
      ctx.strokeStyle = '#f3e8ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 11);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (pk.kind === 'heal') {
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2.5, -6, 5, 12);
      ctx.fillRect(-6, -2.5, 12, 5);
    } else if (pk.kind === 'recruit') {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + Math.sin(this.time * 6) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3b82f6';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -1, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+1', 0, -0.5);
    } else if (pk.kind === 'boost') {
      ctx.fillStyle = '#ec4899';
      ctx.strokeStyle = '#831843';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(2, -7);
      ctx.lineTo(-4, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 7);
      ctx.lineTo(5, -1);
      ctx.lineTo(1, -1);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  _drawProjectile(ctx, pr) {
    ctx.save();
    ctx.translate(pr.x, pr.y);
    ctx.rotate(pr.angle);

    if (pr.kind === 'cannon') {
      ctx.fillStyle = 'rgba(249, 115, 22, 0.30)';
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(-5, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'magic') {
      const pal = getPalette(pr.colorId);
      const col = pr.upgraded ? '#fde047' : pal.light;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, pr.upgraded ? 12.5 : 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, pr.upgraded ? 7.6 : 6.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(1, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = pr.upgraded ? 'rgba(253, 224, 71, 0.55)' : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-6, 0);
      ctx.stroke();

      ctx.strokeStyle = pr.upgraded ? '#fbbf24' : '#78350f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();

      ctx.fillStyle = getPalette(pr.colorId).light;
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(-15, -3.5);
      ctx.lineTo(-7, -2);
      ctx.lineTo(-7, 2);
      ctx.lineTo(-15, 3.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pr.upgraded ? '#fef08a' : '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(6, -3.5);
      ctx.lineTo(6, 3.5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  _drawHeroOverlay(ctx, p, pal, isLeader, isMe) {
    const x = p.x;
    const y = p.y - 44;
    const armyCount = (p.units ? p.units.length : 0) + 1;
    const heroLv = (p.upgrades && p.upgrades.hero) || 1;

    ctx.save();
    ctx.textAlign = 'center';

    const bw = 58;
    const bh = 7;
    const pct = Math.max(0, Math.min(1, p.hp / p.maxHp));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(x - bw / 2, y, bw, bh, 3.5);
    ctx.fill();

    ctx.fillStyle = p.spawnShield > 0 ? '#38bdf8' : isMe ? '#22c55e' : pal.main;
    if (pct > 0) {
      ctx.beginPath();
      ctx.roundRect(x - bw / 2 + 1, y + 1, (bw - 2) * pct, bh - 2, 2.5);
      ctx.fill();
    }

    const adminTag = p.isAdmin ? '[ADMIN] ' : '';
    const lvTag = heroLv > 1 ? ` ★${heroLv}` : '';
    const shieldTag = p.spawnShield > 0 ? ' 🛡️' : '';
    const label = `${isLeader ? '👑 ' : ''}${adminTag}${p.name}${lvTag} [${armyCount}]${shieldTag}`;
    ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 14;
    const pillH = 19;
    const pillY = y - 23;

    ctx.fillStyle = isMe ? 'rgba(24, 14, 7, 0.78)' : 'rgba(20, 12, 6, 0.68)';
    ctx.strokeStyle = isMe ? 'rgba(251, 191, 36, 0.55)' : 'rgba(184, 120, 58, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x - pillW / 2, pillY, pillW, pillH, 9.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.isAdmin ? '#fbbf24' : isMe ? '#fef08a' : '#fff7ed';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, pillY + pillH / 2 + 0.5);

    ctx.restore();
  }

  _renderMinimap(state, crates, myPlayerId, leaderId) {
    const m = this.mctx;
    const size = this.minimapCanvas.width;
    const scale = size / WORLD_SIZE;

    // Cache static minimap background + crates on an offscreen canvas!
    if (!this._minimapBg || this._minimapCrateRef !== crates || this._minimapBg.width !== size) {
      const off = document.createElement('canvas');
      off.width = size;
      off.height = size;
      const oc = off.getContext('2d');
      oc.fillStyle = 'rgba(42, 26, 14, 0.9)';
      oc.fillRect(0, 0, size, size);
      oc.fillStyle = 'rgba(186, 122, 58, 0.72)';
      for (let i = 0; i < crates.length; i++) {
        const c = crates[i];
        oc.fillRect(c.x * scale, c.y * scale, Math.max(2, c.w * scale), Math.max(2, c.h * scale));
      }
      this._minimapBg = off;
      this._minimapCrateRef = crates;
    }

    m.drawImage(this._minimapBg, 0, 0);

    // Storm ring on minimap
    if (state.storm) {
      m.strokeStyle = '#ef4444';
      m.lineWidth = 1.8;
      m.beginPath();
      m.arc(state.storm.centerX * scale, state.storm.centerY * scale, state.storm.radius * scale, 0, Math.PI * 2);
      m.stroke();
    }

    // Central Castle on minimap
    if (state.castle) {
      m.fillStyle = '#38bdf8';
      m.strokeStyle = '#fbbf24';
      m.lineWidth = 1.5;
      m.fillRect(state.castle.x * scale - 4.5, state.castle.y * scale - 4.5, 9, 9);
      m.strokeRect(state.castle.x * scale - 4.5, state.castle.y * scale - 4.5, 9, 9);
    }

    // Towers
    if (state.towers) {
      for (const tw of state.towers) {
        m.fillStyle = getPalette(tw.colorId).light;
        m.fillRect(tw.x * scale - 2, tw.y * scale - 2, 4, 4);
      }
    }

    // Skeletons
    m.fillStyle = 'rgba(248, 250, 252, 0.55)';
    for (const sk of state.skeletons) {
      m.fillRect(sk.x * scale - 1, sk.y * scale - 1, sk.isBoss ? 3.5 : 2, sk.isBoss ? 3.5 : 2);
    }

    // Players
    for (const p of state.players) {
      const isMe = p.id === myPlayerId;
      const isLeader = p.id === leaderId;
      const px = p.x * scale;
      const py = p.y * scale;
      m.beginPath();
      m.arc(px, py, isMe ? 4.5 : isLeader ? 4 : 3, 0, Math.PI * 2);
      m.fillStyle = isMe ? '#38bdf8' : isLeader ? '#fbbf24' : getPalette(p.colorId).main;
      m.fill();
      if (isMe || isLeader) {
        m.strokeStyle = '#ffffff';
        m.lineWidth = 1.4;
        m.stroke();
      }
    }
  }
}
