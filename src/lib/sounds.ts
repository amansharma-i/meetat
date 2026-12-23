"use client";

export type StudioSound =
  | "join"
  | "leave"
  | "mute"
  | "unmute"
  | "cam-on"
  | "cam-off"
  | "message"
  | "hand"
  | "reaction"
  | "share-on"
  | "share-off"
  | "click";

const STORAGE_KEY = "meetat:sound-enabled";

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private hydrated = false;

  private ensureHydrated() {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "false") this.enabled = false;
    } catch {
      // Ignore storage access errors in restricted browsers.
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    this.ensureHydrated();
    return this.enabled;
  }

  public setEnabled(next: boolean) {
    this.hydrated = true;
    this.enabled = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors.
    }
  }

  public toggle(): boolean {
    const next = !this.isEnabled();
    this.setEnabled(next);
    if (next) this.play("unmute", true);
    return next;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    endFreq: number,
    startOffset: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = "sine"
  ) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2400, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public play(sound: StudioSound, force = false) {
    this.ensureHydrated();
    if (!this.enabled && !force) return;
    const ctx = this.getContext();
    if (!ctx) return;

    switch (sound) {
      case "join":
        // Warm ascending studio fifth
        this.playTone(ctx, 392, 392, 0, 0.22, 0.075, "sine");
        this.playTone(ctx, 587.33, 587.33, 0.09, 0.34, 0.065, "sine");
        this.playTone(ctx, 783.99, 783.99, 0.17, 0.42, 0.032, "triangle");
        break;
      case "leave":
        // Soft descending close
        this.playTone(ctx, 493.88, 392, 0, 0.22, 0.058, "sine");
        this.playTone(ctx, 329.63, 293.66, 0.11, 0.32, 0.048, "sine");
        break;
      case "mute":
        this.playTone(ctx, 420, 290, 0, 0.09, 0.05, "sine");
        break;
      case "unmute":
        this.playTone(ctx, 310, 460, 0, 0.09, 0.05, "sine");
        break;
      case "cam-on":
        this.playTone(ctx, 520, 680, 0, 0.1, 0.042, "triangle");
        break;
      case "cam-off":
        this.playTone(ctx, 520, 340, 0, 0.1, 0.038, "triangle");
        break;
      case "message":
        this.playTone(ctx, 660, 660, 0, 0.11, 0.038, "sine");
        this.playTone(ctx, 880, 880, 0.07, 0.16, 0.032, "sine");
        break;
      case "hand":
        this.playTone(ctx, 523.25, 659.25, 0, 0.14, 0.048, "sine");
        this.playTone(ctx, 783.99, 783.99, 0.08, 0.22, 0.038, "sine");
        break;
      case "reaction":
        this.playTone(ctx, 720, 960, 0, 0.085, 0.03, "sine");
        break;
      case "share-on":
        this.playTone(ctx, 440, 554.37, 0, 0.16, 0.046, "sine");
        this.playTone(ctx, 659.25, 659.25, 0.08, 0.22, 0.04, "sine");
        break;
      case "share-off":
        this.playTone(ctx, 554.37, 440, 0, 0.15, 0.04, "sine");
        break;
      case "click":
        this.playTone(ctx, 980, 620, 0, 0.035, 0.02, "triangle");
        break;
    }
  }
}

export const studioSound = new StudioSoundEngine();
