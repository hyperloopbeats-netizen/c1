class StudioAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freq: number, endFreq: number, dur: number, type: OscillatorType, vol = 0.08, delay = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  jump(double = false): void {
    if (double) {
      this.tone(360, 680, 0.14, 'triangle', 0.08);
    } else {
      this.tone(240, 480, 0.12, 'triangle', 0.08);
    }
  }

  bounce(): void {
    this.tone(200, 760, 0.22, 'sine', 0.11);
    this.tone(320, 920, 0.18, 'triangle', 0.06, 0.02);
  }

  shard(): void {
    this.tone(740, 1080, 0.09, 'sine', 0.08);
    this.tone(1110, 1480, 0.12, 'triangle', 0.07, 0.055);
  }

  stomp(): void {
    this.tone(220, 90, 0.12, 'square', 0.08);
    this.tone(340, 560, 0.1, 'triangle', 0.07, 0.04);
  }

  checkpoint(): void {
    this.tone(523.25, 523.25, 0.12, 'triangle', 0.08, 0);
    this.tone(659.25, 659.25, 0.12, 'triangle', 0.08, 0.09);
    this.tone(783.99, 783.99, 0.24, 'triangle', 0.09, 0.18);
  }

  death(): void {
    this.tone(300, 110, 0.28, 'sawtooth', 0.07);
    this.tone(180, 65, 0.34, 'triangle', 0.06, 0.06);
  }

  build(): void {
    this.tone(420, 560, 0.07, 'square', 0.045);
  }

  agentBuild(): void {
    this.tone(440, 660, 0.11, 'sine', 0.06);
    this.tone(660, 880, 0.12, 'sine', 0.05, 0.07);
  }

  stageClear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, n, 0.28, 'triangle', 0.09, i * 0.1);
    });
  }
}

export const studioAudio = new StudioAudio();
