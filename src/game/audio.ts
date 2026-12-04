import type { BirdType, MaterialType } from './types';

class GameAudioSystem {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private bgmMuted = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastStretchSound = 0;
  private lastImpactSound = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  public isBgmMuted(): boolean {
    return this.bgmMuted;
  }

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
  }

  public setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    if (muted) {
      this.stopBgm();
    }
  }

  public toggleAllMute(): boolean {
    const nextMuted = !(this.sfxMuted && this.bgmMuted);
    this.sfxMuted = nextMuted;
    this.bgmMuted = nextMuted;
    if (nextMuted) {
      this.stopBgm();
    } else {
      this.startBgm();
    }
    return nextMuted;
  }

  public startBgm(): void {
    if (this.bgmMuted || this.bgmTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Playful acoustic country-folk plucked rhythm
    const bassNotes = [196, 196, 220, 196, 261.63, 246.94, 196, 146.83];
    const leadNotes = [392, 0, 493.88, 523.25, 587.33, 0, 523.25, 440];

    this.bgmTimer = window.setInterval(() => {
      if (this.bgmMuted || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.bgmStep % bassNotes.length;
      this.bgmStep++;

      this.pluckNote(bassNotes[idx], now, 0.22, 0.045, 'triangle');
      if (leadNotes[idx] > 0) {
        this.pluckNote(leadNotes[idx], now + 0.02, 0.16, 0.032, 'sine');
      }
    }, 340);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private pluckNote(
    freq: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private jitter(base: number): number {
    return base * (0.93 + Math.random() * 0.14);
  }

  public playUiClick(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playStretch(ratio: number): void {
    if (this.sfxMuted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastStretchSound < 110) return;
    this.lastStretchSound = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    const baseFreq = 115 + ratio * 95;
    osc.frequency.setValueAtTime(this.jitter(baseFreq), now);
    osc.frequency.linearRampToValueAtTime(baseFreq * 1.12, now + 0.055);
    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340 + ratio * 220;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playLaunch(birdType: BirdType): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Elastic slingshot snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(160, now);
    snap.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    snap.frequency.exponentialRampToValueAtTime(130, now + 0.18);
    snapGain.gain.setValueAtTime(0.22, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    snap.connect(snapGain);
    snapGain.connect(ctx.destination);
    snap.start(now);
    snap.stop(now + 0.21);

    // Expressive bird cry
    const cry = ctx.createOscillator();
    const cryGain = ctx.createGain();
    const startFreq =
      birdType === 'blue'
        ? 980
        : birdType === 'yellow'
        ? 760
        : birdType === 'black'
        ? 340
        : 620;
    cry.type = birdType === 'black' ? 'sawtooth' : 'sine';
    cry.frequency.setValueAtTime(this.jitter(startFreq), now + 0.04);
    cry.frequency.exponentialRampToValueAtTime(startFreq * 1.48, now + 0.14);
    cry.frequency.exponentialRampToValueAtTime(startFreq * 0.85, now + 0.28);
    cryGain.gain.setValueAtTime(0.001, now + 0.04);
    cryGain.gain.linearRampToValueAtTime(0.14, now + 0.07);
    cryGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    cry.connect(cryGain);
    cryGain.connect(ctx.destination);
    cry.start(now + 0.04);
    cry.stop(now + 0.31);
  }

  public playAbility(birdType: BirdType): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (birdType === 'black') {
      this.playExplosion();
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (birdType === 'yellow') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(1550, now + 0.18);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    } else if (birdType === 'blue') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.setValueAtTime(980, now + 0.05);
      osc.frequency.setValueAtTime(1280, now + 0.1);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    } else {
      // Red sonic wave
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.24);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playMaterialHit(material: MaterialType, intensity: number): void {
    if (this.sfxMuted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastImpactSound < 45) return;
    this.lastImpactSound = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.24, Math.max(0.04, intensity * 0.18));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (material === 'ice') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.jitter(1650), now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);
      gain.gain.setValueAtTime(vol * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (material === 'stone' || material === 'boulder') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(this.jitter(140), now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.11);
      gain.gain.setValueAtTime(vol * 1.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else {
      // wood / tnt
      osc.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      osc.frequency.setValueAtTime(this.jitter(260), now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.08);
      gain.gain.setValueAtTime(vol * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
      return;
    }

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playMaterialBreak(material: MaterialType): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const dur = material === 'ice' ? 0.16 : 0.2;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = material === 'ice' ? 'highpass' : 'bandpass';
    filter.frequency.value =
      material === 'ice' ? 2400 : material === 'wood' ? 750 : 320;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  public playExplosion(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sub-bass shock
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    subGain.gain.setValueAtTime(0.36, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.46);

    // Filtered blast roar
    const dur = 0.48;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.42));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  public playPigPop(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Comedic squeal + pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(this.jitter(380), now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.06);
    osc.frequency.exponentialRampToValueAtTime(170, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playStar(starNum: number): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    const freq = notes[Math.max(0, Math.min(2, starNum - 1))];
    this.pluckNote(freq, now, 0.35, 0.2, 'triangle');
    this.pluckNote(freq * 1.5, now + 0.04, 0.28, 0.12, 'sine');
  }

  public playVictory(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5];
    melody.forEach((f, idx) => {
      this.pluckNote(f, now + idx * 0.11, 0.34, 0.18, 'triangle');
    });
  }

  public playDefeat(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [349.23, 311.13, 277.18, 220];
    notes.forEach((f, idx) => {
      this.pluckNote(f, now + idx * 0.14, 0.28, 0.14, 'sawtooth');
    });
  }
}

export const gameAudio = new GameAudioSystem();
