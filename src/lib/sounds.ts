"use client";

export type StudioSound =
  | "join"
  | "leave"
  | "mute"
  | "unmute"
  | "cam-on"
  | "cam-off"
  | "message"
  | "dm"
  | "hand"
  | "reaction"
  | "share-on"
  | "share-off"
  | "poll"
  | "qa"
  | "breakout"
  | "record-on"
  | "record-off"
  | "notification"
  | "cohost"
  | "applause"
  | "ding"
  | "fanfare"
  | "alert"
  | "click";

const STORAGE_KEY = "meetat:sound-enabled";
const VOLUME_KEY = "meetat:sound-volume";

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.8;
  private hydrated = false;

  private ensureHydrated() {
    if (this.hydrated || typeof window === "undefined") return;
    this.hydrated = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "false") this.enabled = false;
      const vol = parseFloat(window.localStorage.getItem(VOLUME_KEY) ?? "");
      if (Number.isFinite(vol) && vol >= 0 && vol <= 1) {
        this.volume = vol;
      }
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

  public getVolume(): number {
    this.ensureHydrated();
    return this.volume;
  }

  public setVolume(next: number) {
    this.hydrated = true;
    this.volume = Math.max(0, Math.min(1, next));
    try {
      window.localStorage.setItem(VOLUME_KEY, String(this.volume));
    } catch {
      // Ignore storage errors.
    }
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
    const vol = this.volume;
    if (vol <= 0.001) return;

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
    filter.frequency.setValueAtTime(2800, now);

    const peak = Math.max(0.0002, gainPeak * vol);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startOffset: number,
    duration: number,
    gainPeak: number
  ) {
    const vol = this.volume;
    if (vol <= 0.001) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / sampleCount);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400 + Math.random() * 800, ctx.currentTime + startOffset);
    filter.Q.setValueAtTime(1.1, ctx.currentTime + startOffset);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0002, gainPeak * vol), ctx.currentTime + startOffset);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime + startOffset);
  }

  public play(sound: StudioSound, force = false) {
    this.ensureHydrated();
    if (!this.enabled && !force) return;
    const ctx = this.getContext();
    if (!ctx) return;

    switch (sound) {
      case "join":
        this.playTone(ctx, 392, 392, 0, 0.22, 0.075, "sine");
        this.playTone(ctx, 587.33, 587.33, 0.09, 0.34, 0.065, "sine");
        this.playTone(ctx, 783.99, 783.99, 0.17, 0.42, 0.032, "triangle");
        break;
      case "leave":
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
      case "dm":
        this.playTone(ctx, 740, 740, 0, 0.09, 0.045, "triangle");
        this.playTone(ctx, 987.77, 987.77, 0.07, 0.14, 0.04, "sine");
        this.playTone(ctx, 1174.66, 1174.66, 0.14, 0.2, 0.028, "sine");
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
      case "poll":
        this.playTone(ctx, 493.88, 659.25, 0, 0.12, 0.045, "triangle");
        this.playTone(ctx, 739.99, 739.99, 0.08, 0.2, 0.035, "sine");
        break;
      case "qa":
        this.playTone(ctx, 587.33, 587.33, 0, 0.1, 0.04, "sine");
        this.playTone(ctx, 698.46, 880, 0.08, 0.18, 0.038, "sine");
        break;
      case "breakout":
        this.playTone(ctx, 392, 523.25, 0, 0.18, 0.055, "sine");
        this.playTone(ctx, 523.25, 659.25, 0.12, 0.24, 0.048, "sine");
        break;
      case "record-on":
        this.playTone(ctx, 440, 440, 0, 0.14, 0.05, "sine");
        this.playTone(ctx, 587.33, 587.33, 0.12, 0.22, 0.05, "sine");
        break;
      case "record-off":
        this.playTone(ctx, 587.33, 440, 0, 0.18, 0.045, "sine");
        break;
      case "notification":
        this.playTone(ctx, 880, 880, 0, 0.12, 0.036, "sine");
        this.playTone(ctx, 1108.73, 1108.73, 0.09, 0.18, 0.03, "sine");
        break;
      case "cohost":
        this.playTone(ctx, 523.25, 523.25, 0, 0.11, 0.045, "triangle");
        this.playTone(ctx, 659.25, 659.25, 0.09, 0.12, 0.045, "triangle");
        this.playTone(ctx, 1046.5, 1046.5, 0.18, 0.28, 0.04, "sine");
        break;
      case "ding":
        this.playTone(ctx, 1046.5, 1046.5, 0, 0.45, 0.055, "sine");
        this.playTone(ctx, 2093, 2093, 0, 0.25, 0.018, "triangle");
        break;
      case "fanfare":
        this.playTone(ctx, 523.25, 523.25, 0, 0.14, 0.05, "triangle");
        this.playTone(ctx, 659.25, 659.25, 0.1, 0.14, 0.05, "triangle");
        this.playTone(ctx, 783.99, 783.99, 0.2, 0.16, 0.055, "triangle");
        this.playTone(ctx, 1046.5, 1046.5, 0.32, 0.42, 0.06, "sine");
        break;
      case "applause":
        for (let i = 0; i < 8; i++) {
          this.playNoiseBurst(ctx, i * 0.085 + Math.random() * 0.03, 0.075, 0.032);
        }
        break;
      case "alert":
        this.playTone(ctx, 622.25, 523.25, 0, 0.12, 0.05, "sawtooth");
        this.playTone(ctx, 622.25, 523.25, 0.16, 0.14, 0.045, "sawtooth");
        break;
      case "click":
        this.playTone(ctx, 980, 620, 0, 0.035, 0.02, "triangle");
        break;
    }
  }
}

export const studioSound = new StudioSoundEngine();
