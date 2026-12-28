/**
 * Procedural Web Audio synthesizer for warm wooden "tok" foley
 * and marimba/kalimba harmonic line-clear chords.
 */
class WoodAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Warm C-major / A-minor pentatonic frequencies across octaves
  private readonly pentatonic = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.0,  // G4
    440.0,  // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.0,  // A5
    1046.5, // C6
    1174.66,// D6
    1318.51,// E6
    1567.98,// G6
    1760.0, // A6
  ];

  constructor() {
    try {
      const saved = localStorage.getItem('zenwood_muted');
      if (saved === '1') this.muted = true;
    } catch {
      // Ignore storage failures
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('zenwood_muted', mute ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playPickup();
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Ignore autoplay rejection until next user gesture
      });
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.08);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.24));
    }
    this.noiseBuffer = buffer;
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  /** Warm, crisp wooden pickup "tok" */
  public playPickup(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Hollow body oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, t);
    osc.frequency.exponentialRampToValueAtTime(165, t + 0.055);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);

    // Subtle wood grain click transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, t);
      filter.Q.setValueAtTime(3.2, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.09, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(t);
    }
  }

  /** Deeper carved-wood drop "thok" scaled slightly by piece size */
  public playDrop(cellCount = 3): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const pitchScale = Math.max(0.82, 1.06 - cellCount * 0.032);

    // Primary resonant wood body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220 * pitchScale, t);
    osc.frequency.exponentialRampToValueAtTime(92 * pitchScale, t + 0.09);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.24, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);

    // Wooden harmonic overtone (short knock)
    const harm = ctx.createOscillator();
    const hGain = ctx.createGain();
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(480 * pitchScale, t);
    harm.frequency.exponentialRampToValueAtTime(250 * pitchScale, t + 0.045);
    hGain.gain.setValueAtTime(0.001, t);
    hGain.gain.linearRampToValueAtTime(0.09, t + 0.003);
    hGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    harm.connect(hGain);
    hGain.connect(ctx.destination);
    harm.start(t);
    harm.stop(t + 0.06);

    // Tactile seat click
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(760 * pitchScale, t);
      filter.Q.setValueAtTime(2.6, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(t);
    }
  }

  /** Soft muted double-tap when a block snaps back to the dock */
  public playInvalid(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(118, t + 0.065);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.09, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /** Play a single warm marimba/kalimba note */
  private playMarimbaNote(freq: number, startTime: number, volume: number, duration: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    // Fundamental sine tone
    const fund = ctx.createOscillator();
    const fGain = ctx.createGain();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, startTime);
    fGain.gain.setValueAtTime(0.001, startTime);
    fGain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    fGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    fund.connect(fGain);
    fGain.connect(ctx.destination);
    fund.start(startTime);
    fund.stop(startTime + duration + 0.03);

    // Classic marimba 3rd/4th harmonic ping with fast decay
    const overtone = ctx.createOscillator();
    const oGain = ctx.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 3.0, startTime);
    oGain.gain.setValueAtTime(0.001, startTime);
    oGain.gain.linearRampToValueAtTime(volume * 0.24, startTime + 0.004);
    oGain.gain.exponentialRampToValueAtTime(0.001, startTime + Math.min(0.18, duration * 0.35));
    overtone.connect(oGain);
    oGain.connect(ctx.destination);
    overtone.start(startTime);
    overtone.stop(startTime + 0.22);
  }

  /** Soft marimba/kalimba musical chord ascending smoothly with combo streak */
  public playClear(clearedGroups: number, combo: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const baseTime = ctx.currentTime + 0.02;
    const rootIndex = Math.min(8, Math.max(0, 2 + (combo - 1)));
    const noteCount = Math.min(5, 2 + clearedGroups + (combo >= 2 ? 1 : 0));
    const intervals = [0, 2, 3, 5, 7];

    for (let i = 0; i < noteCount; i++) {
      const idx = Math.min(this.pentatonic.length - 1, rootIndex + intervals[i]);
      const freq = this.pentatonic[idx];
      const delay = i * 0.052;
      const vol = 0.145 - i * 0.011;
      const dur = 0.62 + i * 0.08;
      this.playMarimbaNote(freq, baseTime + delay, Math.max(0.075, vol), dur);
    }
  }

  /** Sparkling rising chime when clearing a Gold Star bonus gem */
  public playStarBonus(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + 0.06;
    const freqs = [659.25, 880.0, 1046.5, 1318.51];
    freqs.forEach((f, i) => {
      this.playMarimbaNote(f, now + i * 0.045, 0.12, 0.65);
    });
  }

  /** Warm, tactile hollow wood-boom blast when a Bomb gem detonates a 3x3 area */
  public playBombBlast(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Low warm thump
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(165, t);
    sub.frequency.exponentialRampToValueAtTime(46, t + 0.24);
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.linearRampToValueAtTime(0.32, t + 0.01);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    sub.connect(sGain);
    sGain.connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.3);

    // Filtered crackle burst
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 0.18);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.2, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(t);
    }

    // Bright resonant accent ping
    this.playMarimbaNote(523.25, t + 0.04, 0.11, 0.45);
  }

  /** Celebratory warm fanfare arpeggio on Level Up */
  public playLevelUp(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + 0.12;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.playMarimbaNote(f, now + i * 0.062, 0.13, 0.78);
    });
  }

  /** Pleasant warm chord when unlocking a new board theme */
  public playThemeUnlock(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440.0, 523.25, 659.25, 880.0];
    notes.forEach((f, i) => {
      this.playMarimbaNote(f, now + i * 0.055, 0.115, 0.72);
    });
  }

  /** Staggered triple wood clack on tray refill or refresh */
  public playShuffle(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [280, 340, 410];
    freqs.forEach((f, i) => {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.56, t + 0.055);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    });
  }

  /** Rising warm harp/kalimba arpeggio for Second Chance clear */
  public playSecondChance(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playMarimbaNote(f, now + i * 0.068, 0.125, 0.85);
    });
  }

  /** Peaceful descending cadence on Game Over */
  public playGameOver(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const now = ctx.currentTime + 0.08;
    const notes = [523.25, 440.0, 329.63, 261.63];
    notes.forEach((f, i) => {
      this.playMarimbaNote(f, now + i * 0.115, 0.105, 0.72);
    });
  }

  /** Gentle button tap for HUD interactions */
  public playButton(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playMarimbaNote(587.33, t, 0.08, 0.22);
  }
}

export const audio = new WoodAudioEngine();
