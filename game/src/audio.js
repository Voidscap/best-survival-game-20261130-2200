// Synthesised sound: every effect is a small WebAudio oscillator, so the
// game ships no audio files at all. The context only starts after a user
// gesture, and the mute toggle survives a reload.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = window.localStorage.getItem('embervale-muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  // Call from a user gesture (a click or a keypress).
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext ?? window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem('embervale-muted', this.muted ? '1' : '0');
    } catch {
      // Storage may be unavailable; mute still holds for this session.
    }
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    if (this.muted || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // A sound failing must never break the game.
    }
  }

  pickup() { this.tone(660, 0.09, 'sine', 0.1, 990); }
  chop() { this.tone(190, 0.08, 'square', 0.08, 120); this.tone(520, 0.06, 'triangle', 0.07, 700, 0.02); }
  swing() { this.tone(320, 0.12, 'sine', 0.05, 140); }
  hit() { this.tone(140, 0.1, 'sawtooth', 0.12, 70); }
  hurt() { this.tone(220, 0.22, 'sawtooth', 0.14, 90); }
  craft() { this.tone(392, 0.1, 'triangle', 0.1); this.tone(523, 0.12, 'triangle', 0.1, null, 0.09); }
  eat() { this.tone(440, 0.08, 'sine', 0.09, 620); this.tone(620, 0.08, 'sine', 0.08, 780, 0.08); }
  fail() { this.tone(160, 0.14, 'square', 0.06, 120); }
  wolf() { this.tone(85, 0.5, 'sawtooth', 0.09, 55); }
  dawn() { this.tone(523, 0.16, 'sine', 0.09); this.tone(659, 0.16, 'sine', 0.09, null, 0.12); this.tone(784, 0.3, 'sine', 0.09, null, 0.24); }
  dusk() { this.tone(196, 0.4, 'triangle', 0.1, 130); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.1, null, i * 0.14)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.1, null, i * 0.16)); }
  click() { this.tone(700, 0.05, 'sine', 0.07); }
}
