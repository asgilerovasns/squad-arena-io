export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._lastShoot = 0;
    this._lastHit = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freqStart, freqEnd, duration, type = 'triangle', gainVal = 0.08) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playShoot(kind) {
    const now = performance.now();
    if (now - this._lastShoot < 95) return;
    this._lastShoot = now;
    if (kind === 'mage') {
      this._tone(520, 260, 0.11, 'sine', 0.055);
    } else {
      this._tone(340, 170, 0.07, 'triangle', 0.045);
    }
  }

  playSlash() {
    this._tone(260, 95, 0.09, 'sawtooth', 0.045);
  }

  playPickup(kind) {
    if (kind === 'gold') {
      this._tone(720, 1080, 0.09, 'sine', 0.07);
    } else if (kind === 'heal') {
      this._tone(440, 680, 0.16, 'sine', 0.08);
    } else if (kind === 'recruit') {
      this._tone(520, 780, 0.14, 'triangle', 0.085);
    } else {
      this._tone(600, 1200, 0.18, 'triangle', 0.08);
    }
  }

  playRecruit() {
    this._tone(480, 720, 0.12, 'triangle', 0.075);
  }

  playDash() {
    this._tone(210, 520, 0.16, 'sine', 0.075);
  }

  playKill() {
    const now = performance.now();
    if (now - this._lastHit < 70) return;
    this._lastHit = now;
    this._tone(320, 640, 0.15, 'triangle', 0.09);
  }

  playDeath() {
    this._tone(280, 75, 0.42, 'sawtooth', 0.11);
  }

  playUpgrade() {
    this._tone(520, 880, 0.14, 'triangle', 0.09);
    setTimeout(() => this._tone(780, 1240, 0.18, 'sine', 0.085), 90);
  }

  playTowerBuild() {
    this._tone(240, 420, 0.13, 'square', 0.06);
  }
}
