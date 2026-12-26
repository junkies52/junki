/**
 * Gentle synthesized Web Audio API soundscape tailored to the mossy waterfall sanctuary.
 * Includes soft distant waterfall ambiance, stone pillar grinding slides, mechanical lever clunks,
 * crystalline cyan rune chimes, golden key resonance, door opening rumble, and warm harp chord for Elena's letters.
 */
class SanctuaryAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambientGain: GainNode | null = null;
  private started = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(muted ? 0 : 0.045, this.ctx.currentTime, 0.25);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.started) {
      this.started = true;
      this.startWaterfallAmbience();
    }
  }

  private startWaterfallAmbience(): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    // Soft pink/brown noise for lush distant waterfall mist
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.55;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.muted ? 0 : 0.045;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);
    noise.start();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideTo?: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  public playStep(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(135 + Math.random() * 25, 0.065, 'triangle', 0.04, 80);
  }

  public playStonePush(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.19);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(160, now + 0.18);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
    this.playTone(92, 0.16, 'sine', 0.07, 58);
  }

  public playPlateLit(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(523.25, 0.55, 'sine', 0.09); // C5
    this.playTone(659.25, 0.65, 'triangle', 0.06, undefined, 0.06); // E5
    this.playTone(1046.5, 0.85, 'sine', 0.055, undefined, 0.11); // C6 crystalline sparkle
  }

  public playLever(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(180, 0.09, 'square', 0.05, 95);
    this.playTone(260, 0.12, 'triangle', 0.065, 190, 0.05);
  }

  public playKeyPickup(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(659.25, 0.45, 'sine', 0.09, undefined, 0); // E5
    this.playTone(880, 0.55, 'sine', 0.085, undefined, 0.09); // A5
    this.playTone(1318.5, 0.8, 'triangle', 0.065, undefined, 0.18); // E6
  }

  public playDoorOpen(): void {
    if (this.muted || !this.ctx) return;
    // Deep ancient rumble + warm radiant chord
    this.playTone(72, 1.1, 'sawtooth', 0.045, 52);
    this.playTone(261.63, 1.3, 'sine', 0.07, undefined, 0.15);
    this.playTone(329.63, 1.35, 'sine', 0.065, undefined, 0.25);
    this.playTone(392.0, 1.45, 'sine', 0.06, undefined, 0.35);
    this.playTone(523.25, 1.6, 'triangle', 0.055, undefined, 0.46);
  }

  public playLetterReveal(): void {
    if (this.muted || !this.ctx) return;
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99]; // D major warm arpeggio
    notes.forEach((n, idx) => {
      this.playTone(n, 1.4, 'sine', 0.065, undefined, idx * 0.11);
    });
  }

  public playLanternFlare(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(440, 0.65, 'sine', 0.05, 880);
    this.playTone(659.25, 0.7, 'triangle', 0.04, 987.77, 0.08);
  }

  public playBlocked(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(115, 0.12, 'triangle', 0.06, 85);
  }
}

export const sanctuaryAudio = new SanctuaryAudio();
