// Procedural Web Audio API synthesizer + adaptive BGM engine — zero external audio file dependencies.

export type BgmMood = 'title' | 'story' | 'tension' | 'combat' | 'chill' | 'silent';

interface MoodConfig {
  bpm: number;
  stepsPerBeat: number;
  filterHz: number;
  chords: number[][];
  bass: number[];
  arp: number[];
  drums: 'none' | 'pulse' | 'driving' | 'combat' | 'light';
}

const MIDI_HZ = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const C = (...notes: number[]) => notes.map(MIDI_HZ);

const BGM_MOODS: Record<Exclude<BgmMood, 'silent'>, MoodConfig> = {
  title: {
    bpm: 74,
    stepsPerBeat: 2,
    filterHz: 1850,
    chords: [
      C(50, 57, 62, 65),
      C(46, 53, 57, 62),
      C(43, 50, 55, 58),
      C(45, 52, 57, 62),
    ],
    bass: [38, 0, 0, 0, 38, 0, 0, 0, 34, 0, 0, 0, 34, 0, 0, 0, 31, 0, 0, 0, 31, 0, 0, 0, 33, 0, 0, 0, 33, 0, 0, 0],
    arp: [
      69, 0, 74, 0, 72, 0, 69, 0,
      65, 0, 74, 0, 69, 0, 65, 0,
      67, 0, 74, 0, 70, 0, 67, 0,
      69, 0, 76, 0, 74, 0, 64, 0,
    ],
    drums: 'pulse',
  },
  story: {
    bpm: 80,
    stepsPerBeat: 2,
    filterHz: 1700,
    chords: [
      C(45, 52, 57, 60),
      C(41, 48, 52, 57),
      C(50, 53, 57, 60),
      C(40, 47, 52, 56),
    ],
    bass: [33, 0, 0, 0, 33, 0, 40, 0, 29, 0, 0, 0, 29, 0, 36, 0, 38, 0, 0, 0, 38, 0, 33, 0, 28, 0, 0, 0, 28, 0, 35, 0],
    arp: [
      64, 0, 0, 72, 0, 69, 0, 0,
      65, 0, 0, 72, 0, 64, 0, 0,
      62, 0, 0, 69, 0, 65, 0, 0,
      64, 0, 0, 71, 0, 68, 0, 0,
    ],
    drums: 'none',
  },
  tension: {
    bpm: 112,
    stepsPerBeat: 2,
    filterHz: 2200,
    chords: [
      C(48, 51, 55, 60),
      C(44, 48, 51, 56),
      C(41, 44, 48, 53),
      C(43, 47, 50, 55),
    ],
    bass: [
      36, 36, 36, 39, 36, 36, 41, 39,
      32, 32, 32, 36, 32, 32, 39, 36,
      29, 29, 29, 32, 29, 29, 36, 32,
      31, 31, 31, 35, 31, 31, 38, 35,
    ],
    arp: [
      72, 0, 75, 72, 0, 79, 75, 0,
      68, 0, 72, 68, 0, 75, 72, 0,
      65, 0, 68, 65, 0, 72, 68, 0,
      67, 0, 71, 74, 0, 71, 67, 0,
    ],
    drums: 'driving',
  },
  combat: {
    bpm: 128,
    stepsPerBeat: 2,
    filterHz: 2600,
    chords: [
      C(40, 47, 52, 55),
      C(40, 47, 52, 55),
      C(48, 52, 55, 59),
      C(47, 51, 54, 59),
    ],
    bass: [
      28, 28, 40, 28, 28, 40, 31, 28,
      28, 28, 40, 28, 35, 28, 33, 31,
      36, 36, 48, 36, 36, 48, 43, 36,
      35, 35, 47, 35, 39, 35, 42, 35,
    ],
    arp: [
      76, 0, 79, 0, 76, 74, 0, 71,
      76, 0, 83, 0, 79, 76, 0, 74,
      72, 0, 76, 0, 79, 76, 0, 72,
      71, 0, 75, 0, 78, 75, 0, 71,
    ],
    drums: 'combat',
  },
  chill: {
    bpm: 96,
    stepsPerBeat: 2,
    filterHz: 2400,
    chords: [
      C(53, 57, 60, 64),
      C(50, 53, 57, 60),
      C(55, 58, 62, 65),
      C(48, 52, 55, 58),
    ],
    bass: [
      41, 0, 0, 48, 41, 0, 45, 0,
      38, 0, 0, 45, 38, 0, 41, 0,
      43, 0, 0, 50, 43, 0, 46, 0,
      36, 0, 0, 43, 36, 0, 40, 0,
    ],
    arp: [
      69, 0, 72, 76, 0, 74, 72, 0,
      65, 0, 69, 74, 0, 72, 69, 0,
      70, 0, 74, 77, 0, 74, 70, 0,
      67, 0, 72, 76, 0, 74, 72, 0,
    ],
    drums: 'light',
  },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private unlocked = false;

  private bgmBus: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmVolume = 0.6;
  private bgmMood: BgmMood = 'title';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmNextTime = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(m: boolean) {
    this.muted = m;
    this.syncBgmGain();
    if (m) {
      this.stopScheduler();
    } else if (this.unlocked && this.bgmMood !== 'silent') {
      this.startScheduler();
    }
  }

  public isMuted() {
    return this.muted;
  }

  public setBgmVolume(v: number) {
    this.bgmVolume = Math.min(1, Math.max(0, v));
    this.syncBgmGain();
    if (this.bgmVolume <= 0.001) {
      this.stopScheduler();
    } else if (!this.muted && this.unlocked && this.bgmMood !== 'silent') {
      this.startScheduler();
    }
  }

  public getBgmVolume() {
    return this.bgmVolume;
  }

  public setBgmMood(mood: BgmMood) {
    if (this.bgmMood === mood) return;
    this.bgmMood = mood;
    this.bgmStep = 0;
    if (mood === 'silent') {
      this.syncBgmGain();
      this.stopScheduler();
      return;
    }
    this.syncBgmGain();
    if (this.unlocked && !this.muted && this.bgmVolume > 0.001) {
      if (this.ctx) {
        this.bgmNextTime = Math.max(this.ctx.currentTime + 0.06, this.bgmNextTime);
      }
      this.startScheduler();
    }
  }

  public unlock() {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureBgmBus(ctx);
    this.syncBgmGain();
    if (!this.muted && this.bgmVolume > 0.001 && this.bgmMood !== 'silent') {
      this.startScheduler();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureBgmBus(ctx: AudioContext) {
    if (this.bgmBus && this.bgmFilter) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1900;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    filter.connect(gain);
    gain.connect(ctx.destination);
    this.bgmFilter = filter;
    this.bgmBus = gain;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private syncBgmGain() {
    if (!this.ctx || !this.bgmBus) return;
    const target =
      this.muted || this.bgmMood === 'silent' || this.bgmVolume <= 0.001
        ? 0.0001
        : this.bgmVolume * 0.28;
    const now = this.ctx.currentTime;
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setValueAtTime(Math.max(0.0001, this.bgmBus.gain.value), now);
    this.bgmBus.gain.exponentialRampToValueAtTime(target, now + 0.35);
  }

  private startScheduler() {
    if (this.bgmTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureBgmBus(ctx);
    this.bgmNextTime = ctx.currentTime + 0.08;
    this.bgmTimer = window.setInterval(() => this.schedulerTick(), 100);
  }

  private stopScheduler() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private schedulerTick() {
    if (this.muted || this.bgmMood === 'silent' || this.bgmVolume <= 0.001) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.bgmBus || !this.bgmFilter) return;

    const cfg = BGM_MOODS[this.bgmMood];
    const stepDur = 60 / cfg.bpm / cfg.stepsPerBeat;
    const lookAhead = 0.28;

    this.bgmFilter.frequency.setTargetAtTime(cfg.filterHz, ctx.currentTime, 0.25);

    if (this.bgmNextTime < ctx.currentTime - 0.1) {
      this.bgmNextTime = ctx.currentTime + 0.05;
    }

    while (this.bgmNextTime < ctx.currentTime + lookAhead) {
      this.scheduleStep(ctx, cfg, this.bgmStep, this.bgmNextTime, stepDur);
      this.bgmNextTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 32;
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    cfg: MoodConfig,
    step: number,
    time: number,
    stepDur: number,
  ) {
    if (!this.bgmFilter) return;

    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % cfg.chords.length;
      const chord = cfg.chords[chordIdx];
      const padDur = stepDur * 8.2;
      for (let i = 0; i < chord.length; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(chord[i], time);
        osc.detune.value = (i - 1.5) * 4.5;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(this.bgmMood === 'chill' ? 0.085 : 0.075, time + 0.18);
        g.gain.exponentialRampToValueAtTime(0.0001, time + padDur);
        osc.connect(g);
        g.connect(this.bgmFilter);
        osc.start(time);
        osc.stop(time + padDur + 0.05);
      }
    }

    const bassMidi = cfg.bass[step % cfg.bass.length];
    if (bassMidi > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const isHeavy = this.bgmMood === 'tension' || this.bgmMood === 'combat';
      osc.type = isHeavy ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(MIDI_HZ(bassMidi), time);
      const dur = isHeavy ? stepDur * 0.85 : stepDur * 2.2;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(isHeavy ? 0.14 : 0.18, time + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(g);
      g.connect(this.bgmFilter);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }

    const arpMidi = cfg.arp[step % cfg.arp.length];
    if (arpMidi > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = this.bgmMood === 'combat' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(MIDI_HZ(arpMidi), time);
      const dur = this.bgmMood === 'combat' ? stepDur * 0.72 : stepDur * 1.45;
      const peak = this.bgmMood === 'combat' ? 0.055 : 0.075;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
      osc.connect(g);
      g.connect(this.bgmFilter);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }

    const beatPos = step % 8;
    if (cfg.drums === 'pulse' && beatPos === 0) {
      this.scheduleKick(ctx, time, 0.12, 90, 38, 0.24);
    } else if (cfg.drums === 'light') {
      if (beatPos === 0 || beatPos === 4) {
        this.scheduleKick(ctx, time, 0.09, 120, 48, 0.14);
      }
      if (beatPos % 2 === 1) {
        this.scheduleHat(ctx, time, 0.025, 0.04, 5200);
      }
    } else if (cfg.drums === 'driving') {
      if (beatPos === 0 || beatPos === 4) {
        this.scheduleKick(ctx, time, 0.2, 130, 42, 0.18);
      }
      this.scheduleHat(ctx, time, beatPos % 2 === 0 ? 0.022 : 0.038, 0.045, 6200);
    } else if (cfg.drums === 'combat') {
      if (beatPos === 0 || beatPos === 3 || beatPos === 4) {
        this.scheduleKick(ctx, time, 0.26, 150, 40, 0.18);
      }
      if (beatPos === 2 || beatPos === 6) {
        this.scheduleHat(ctx, time, 0.11, 0.12, 1800);
      } else {
        this.scheduleHat(ctx, time, 0.032, 0.035, 6800);
      }
    }
  }

  private scheduleKick(
    ctx: AudioContext,
    time: number,
    vol: number,
    startHz: number,
    endHz: number,
    dur: number,
  ) {
    if (!this.bgmBus) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, time);
    osc.frequency.exponentialRampToValueAtTime(endHz, time + dur);
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.bgmBus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleHat(
    ctx: AudioContext,
    time: number,
    vol: number,
    dur: number,
    freq: number,
  ) {
    if (!this.bgmBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.bgmBus);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    startDelay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startDelay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, volume = 0.12, filterFreq = 800, startDelay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    const now = ctx.currentTime + startDelay;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  public uiClick() {
    this.tone(540, 680, 0.06, 'triangle', 0.07);
  }

  public systemDing() {
    this.tone(1320, 1760, 0.18, 'sine', 0.12);
    this.tone(1980, 1980, 0.25, 'triangle', 0.06, 0.04);
    this.noise(0.15, 0.04, 3400, 0.02);
  }

  public foresightFlash() {
    this.tone(110, 42, 0.55, 'sawtooth', 0.14);
    this.tone(1280, 260, 0.32, 'sine', 0.08);
    this.noise(0.28, 0.08, 1200);
  }

  public buyItem(useless = false) {
    if (useless) {
      this.tone(360, 240, 0.16, 'square', 0.07);
    } else {
      this.tone(720, 1080, 0.08, 'triangle', 0.11);
      this.tone(1080, 1440, 0.12, 'sine', 0.09, 0.05);
    }
  }

  public errorBeep() {
    this.tone(190, 140, 0.16, 'square', 0.09);
  }

  public rotateItem() {
    this.tone(420, 560, 0.05, 'triangle', 0.08);
  }

  public placeItem() {
    this.tone(240, 140, 0.08, 'triangle', 0.12);
    this.noise(0.05, 0.05, 600);
  }

  public lootSparkle() {
    this.tone(880, 1320, 0.11, 'sine', 0.1);
    this.tone(1320, 1760, 0.14, 'triangle', 0.07, 0.05);
  }

  public earthquake() {
    this.tone(62, 34, 0.85, 'sawtooth', 0.16);
    this.noise(0.85, 0.18, 180);
    this.noise(0.22, 0.08, 3200, 0.25);
  }

  public thunder() {
    this.noise(0.9, 0.2, 260);
    this.tone(90, 38, 0.65, 'sawtooth', 0.12);
  }

  public qteSuccess() {
    this.tone(520, 1040, 0.1, 'triangle', 0.13);
    this.tone(1040, 1560, 0.14, 'sine', 0.09, 0.04);
    this.noise(0.06, 0.07, 2600);
  }

  public qteMiss() {
    this.tone(180, 75, 0.22, 'sawtooth', 0.16);
    this.noise(0.16, 0.12, 420);
  }

  public geigerClick() {
    this.noise(0.022, 0.1, 4600);
  }

  public valveCreak() {
    this.tone(280, 220, 0.09, 'sawtooth', 0.05);
    this.noise(0.06, 0.06, 950);
  }

  public valveJam() {
    this.tone(120, 80, 0.25, 'square', 0.14);
    this.noise(0.2, 0.14, 520);
  }

  public oilSquirt() {
    this.noise(0.28, 0.1, 1800);
    this.tone(600, 1200, 0.12, 'sine', 0.07);
  }

  public heavyKick() {
    this.tone(130, 36, 0.26, 'sawtooth', 0.2);
    this.noise(0.18, 0.2, 300);
  }

  public doorSlam() {
    this.tone(95, 28, 0.7, 'sawtooth', 0.22);
    this.noise(0.55, 0.22, 220);
  }

  public systemSleep() {
    this.tone(880, 660, 0.25, 'sine', 0.1);
    this.tone(660, 440, 0.35, 'sine', 0.09, 0.22);
    this.tone(440, 330, 0.55, 'triangle', 0.08, 0.48);
  }

  public footstep() {
    this.tone(110, 55, 0.09, 'triangle', 0.12);
    this.noise(0.06, 0.07, 480);
  }

  public slipAndBonk() {
    this.noise(0.09, 0.16, 2900);
    this.tone(360, 980, 0.18, 'sine', 0.14, 0.08);
    this.tone(980, 210, 0.24, 'sine', 0.14, 0.26);
    this.tone(180, 68, 0.28, 'triangle', 0.24, 0.52);
    this.tone(720, 480, 0.22, 'square', 0.08, 0.52);
    this.noise(0.16, 0.18, 900, 0.52);
  }

  public comicalGameOver() {
    this.tone(293.66, 288, 0.36, 'sawtooth', 0.12, 0.0);
    this.tone(277.18, 272, 0.36, 'sawtooth', 0.12, 0.4);
    this.tone(261.63, 255, 0.36, 'sawtooth', 0.12, 0.8);
    this.tone(246.94, 215, 0.92, 'sawtooth', 0.13, 1.2);
  }

  public badEndingTone() {
    this.tone(220, 165, 0.45, 'sawtooth', 0.12, 0);
    this.tone(165, 92, 0.85, 'triangle', 0.14, 0.38);
  }
}

export const soundFX = new SoundEngine();
