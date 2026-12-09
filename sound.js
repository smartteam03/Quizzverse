class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.14, type = 'sine', gainPeak = 0.12, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  sfxJump() {
    this.playTone(260, 0.12, 'triangle', 0.11, 0);
    this.playTone(440, 0.14, 'triangle', 0.1, 0.05);
  }

  sfxCoin() {
    this.playTone(987.77, 0.09, 'sine', 0.12, 0);     // B5
    this.playTone(1318.51, 0.18, 'sine', 0.12, 0.07); // E6
  }

  sfxBook() {
    this.playTone(523.25, 0.1, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.12, 0.08);
    this.playTone(783.99, 0.18, 'triangle', 0.12, 0.16);
  }

  sfxCorrect() {
    this.playTone(523.25, 0.11, 'sine', 0.13, 0);
    this.playTone(659.25, 0.11, 'sine', 0.13, 0.09);
    this.playTone(1046.5, 0.24, 'sine', 0.14, 0.18);
  }

  sfxWrong() {
    this.playTone(233.08, 0.16, 'sawtooth', 0.09, 0);
    this.playTone(174.61, 0.22, 'sawtooth', 0.09, 0.12);
  }

  sfxStartGame() {
    this.playTone(440, 0.1, 'triangle', 0.12, 0);
    this.playTone(554.37, 0.1, 'triangle', 0.12, 0.09);
    this.playTone(659.25, 0.1, 'triangle', 0.12, 0.18);
    this.playTone(880, 0.25, 'triangle', 0.14, 0.27);
  }

  startBgm() {
    if (this.bgmTimer || this.muted) return;
    // Melodi pentatonik lembut ceria (C5 - D5 - E5 - G5 - A5)
    const notes = [523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99];
    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const freq = notes[this.bgmStep % notes.length];
      this.bgmStep++;
      this.playTone(freq, 0.28, 'sine', 0.032, 0);
    }, 480);
  }

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopBgm();
    } else {
      this.ensureContext();
      this.startBgm();
    }
    return this.muted;
  }
}

export const sound = new SoundEngine();