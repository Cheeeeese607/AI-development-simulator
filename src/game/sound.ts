class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureCtx(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = "square", vol = 0.045, delay = 0): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  click(): void {
    this.tone(520, 0.045, "square", 0.03);
  }

  coin(): void {
    this.tone(987, 0.07, "square", 0.035, 0);
    this.tone(1318, 0.14, "square", 0.035, 0.06);
  }

  tick(): void {
    this.tone(660, 0.03, "triangle", 0.028);
  }

  reveal(): void {
    this.tone(440, 0.07, "square", 0.04, 0);
    this.tone(587, 0.08, "square", 0.04, 0.06);
  }

  fanfare(grand = false): void {
    const notes = grand ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
    notes.forEach((f, i) => this.tone(f, i === notes.length - 1 ? 0.28 : 0.1, "square", 0.045, i * 0.09));
  }

  alert(): void {
    this.tone(330, 0.1, "sawtooth", 0.035, 0);
    this.tone(247, 0.15, "sawtooth", 0.035, 0.11);
  }
}

export const sound = new SoundEngine();
