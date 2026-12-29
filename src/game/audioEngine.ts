/**
 * Procedural Web Audio synthesizer for Mafia Nights: The Circle.
 * Zero external audio files — generates atmospheric mansion drone,
 * surface-aware pitch-varied footsteps, heavy door latches, cues, and stings.
 */

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private muted = false;
  private paused = false;
  private masterVol = 0.7;
  private musicVol = 0.45;
  private sfxVol = 0.75;
  private lastStepTime = 0;

  ensureStarted(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applyVolumes();
    this.startAmbientDrone();
  }

  private applyVolumes(): void {
    if (!this.masterGain || !this.musicGain || !this.sfxGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const activeMaster = this.muted || this.paused ? 0 : this.masterVol;
    this.masterGain.gain.setTargetAtTime(activeMaster, now, 0.06);
    this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.06);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyVolumes();
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.musicVol = Math.max(0, Math.min(1, music));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.applyVolumes();
  }

  private startAmbientDrone(): void {
    if (!this.ctx || !this.musicGain || this.droneOscs.length > 0) return;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 290;
    filter.Q.value = 1.2;
    filter.connect(this.musicGain);

    const freqs = [73.42, 110.0, 146.83];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = f < 100 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      g.gain.value = f < 100 ? 0.05 : 0.035;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      this.droneOscs.push(osc);
    }

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    this.droneOscs.push(lfo);
  }

  playFootstep(running = false, surface: 'marble' | 'carpet' | 'wood' = 'marble'): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const minInterval = running ? 0.27 : 0.42;
    if (now - this.lastStepTime < minInterval) return;
    this.lastStepTime = now;

    const buf = this.ctx.createBuffer(1, 2048, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    const decay = surface === 'carpet' ? 180 : 280;
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / decay);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = surface === 'carpet' ? 260 : surface === 'wood' ? 400 : 540;
    const pitchJitter = 0.92 + Math.random() * 0.16;
    filter.frequency.value = (running ? baseFreq * 1.18 : baseFreq) * pitchJitter;
    filter.Q.value = surface === 'carpet' ? 1.2 : 2.2;

    const g = this.ctx.createGain();
    g.gain.value = (running ? 0.15 : 0.095) * (surface === 'carpet' ? 0.7 : 1);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playDoorToggle(open: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(open ? 120 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 215 : 90, now + 0.22);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playInteract(): void {
    this.playTone(523.25 * (0.96 + Math.random() * 0.08), 0.12, 'sine', 0.12, 0);
    this.playTone(659.25 * (0.96 + Math.random() * 0.08), 0.18, 'sine', 0.1, 0.07);
  }

  playMissionComplete(): void {
    this.playTone(293.66, 0.25, 'triangle', 0.16, 0);
    this.playTone(440.0, 0.28, 'triangle', 0.15, 0.1);
    this.playTone(587.33, 0.55, 'sine', 0.18, 0.22);
  }

  playMeetingGong(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    this.playTone(110, 1.8, 'sawtooth', 0.18, 0, 480);
    this.playTone(165, 1.5, 'triangle', 0.14, 0.02);
    this.playTone(220, 1.2, 'sine', 0.12, 0.05);
  }

  playRecruitmentInvite(): void {
    this.playTone(349.23, 0.22, 'sine', 0.14, 0);
    this.playTone(415.3, 0.35, 'sine', 0.14, 0.12);
    this.playTone(523.25, 0.5, 'triangle', 0.12, 0.24);
  }

  playCaptureAlert(): void {
    this.playTone(146.83, 0.9, 'sawtooth', 0.2, 0, 420);
    this.playTone(155.56, 0.9, 'sawtooth', 0.16, 0.05, 420);
  }

  playVictory(won: boolean): void {
    const notes = won ? [293.66, 369.99, 440, 587.33] : [293.66, 261.63, 220, 174.61];
    notes.forEach((n, i) => this.playTone(n, 0.55, 'triangle', 0.16, i * 0.14));
  }

  playGunshot(weapon: 'unarmed' | 'pistol' | 'smg' | 'blade'): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;

    if (weapon === 'blade' || weapon === 'unarmed') {
      // Crisp melee air whoosh / fist thud
      const len = weapon === 'blade' ? 3600 : 2800;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (weapon === 'blade' ? 520 : 380));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(weapon === 'blade' ? 1400 : 340, now);
      f.frequency.exponentialRampToValueAtTime(weapon === 'blade' ? 520 : 120, now + 0.12);
      const g = this.ctx.createGain();
      g.gain.value = 0.24;
      src.connect(f);
      f.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      return;
    }

    // Gunfire noise burst + low punch
    const isSuppressed = weapon === 'pistol';
    const bufLen = isSuppressed ? 3400 : 6200;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (isSuppressed ? 420 : 950));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isSuppressed ? 1650 : 3600, now);
    filter.frequency.exponentialRampToValueAtTime(isSuppressed ? 240 : 420, now + (isSuppressed ? 0.08 : 0.15));

    const g = this.ctx.createGain();
    g.gain.value = isSuppressed ? 0.26 : 0.34;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);

    // Sub punch
    this.playTone(isSuppressed ? 135 : 105, isSuppressed ? 0.075 : 0.11, 'triangle', isSuppressed ? 0.16 : 0.22, 0, 320);
  }

  playReload(): void {
    this.playTone(720, 0.05, 'square', 0.09, 0, 1200);
    this.playTone(460, 0.07, 'triangle', 0.12, 0.22);
    this.playTone(980, 0.06, 'triangle', 0.11, 0.55);
  }

  playEmptyClick(): void {
    this.playTone(1150, 0.035, 'square', 0.08, 0, 1800);
  }

  playHitMarker(headshot = false): void {
    this.playTone(headshot ? 1320 : 860, 0.065, 'sine', headshot ? 0.18 : 0.12, 0);
    if (headshot) {
      this.playTone(1760, 0.09, 'sine', 0.15, 0.04);
    }
  }

  playHeistTick(step = 0): void {
    this.playTone(620 + (step % 4) * 55, 0.045, 'triangle', 0.06, 0);
  }

  playParryClang(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    this.playTone(1480, 0.18, 'triangle', 0.22, 0);
    this.playTone(2217, 0.24, 'sine', 0.14, 0.015);
    this.playTone(880, 0.12, 'square', 0.08, 0, 1900);
  }

  playGlassShatter(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const len = 9000;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 1400);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2400, now);
    const g = this.ctx.createGain();
    g.gain.value = 0.26;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    this.playTone(3200, 0.1, 'sine', 0.09, 0.02);
    this.playTone(2650, 0.12, 'sine', 0.07, 0.07);
  }

  playElevatorDing(): void {
    this.playTone(880, 0.32, 'sine', 0.14, 0);
    this.playTone(1174.66, 0.45, 'sine', 0.12, 0.14);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    delay: number,
    lowpassFreq?: number
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.paused) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    if (lowpassFreq) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpassFreq;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }

    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  dispose(): void {
    for (const osc of this.droneOscs) {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    }
    this.droneOscs = [];
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
