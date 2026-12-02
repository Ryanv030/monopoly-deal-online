/**
 * Short game sounds made in the browser with the Web Audio API, so there are
 * no audio files to load. Browsers only allow sound after the player has
 * clicked or typed on the page, so the audio context wakes on the first input.
 */
const KEY = 'monopoly-deal-sound';

export type StealSoundType = 'sly-deal' | 'force-deal' | 'deal-breaker';

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

function readyAudio(): AudioContext | null {
  if (!soundOn()) return null;
  const a = audio();
  if (!a || a.state !== 'running') return null;
  return a;
}

function getNoiseBuffer(a: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === a.sampleRate) return noiseBuffer;
  const length = a.sampleRate;
  const buffer = a.createBuffer(1, length, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/** Wakes the audio context after a user gesture (for example toggling Sound on). */
export function unlockSound() {
  void audio()?.resume();
}

/** Call once: wakes the audio up on the player's first click or key press. */
export function unlockSoundOnFirstInput() {
  const wake = () => {
    void audio()?.resume();
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
  };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  return () => {
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
  };
}

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked; it just stays on for this visit
  }
}

/** Helper for a single shaped tone with optional pitch glide and lowpass filter. */
function tone(
  a: AudioContext,
  opts: {
    type?: OscillatorType;
    freq: number;
    endFreq?: number;
    start: number;
    duration: number;
    attack?: number;
    peak: number;
    filterFreq?: number;
    filterEndFreq?: number;
  },
) {
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, opts.start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.start + opts.duration);
  }

  const attack = Math.min(opts.attack ?? 0.015, opts.duration * 0.4);
  gain.gain.setValueAtTime(0.0001, opts.start);
  gain.gain.linearRampToValueAtTime(opts.peak, opts.start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  if (opts.filterFreq !== undefined) {
    const filter = a.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(opts.filterFreq, opts.start);
    if (opts.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(opts.filterEndFreq, opts.start + opts.duration);
    }
    osc.connect(filter).connect(gain).connect(a.destination);
  } else {
    osc.connect(gain).connect(a.destination);
  }

  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + 0.03);
}

/** Helper for a short filtered noise burst (clicks, whooshes, cracks). */
function noiseBurst(
  a: AudioContext,
  opts: {
    start: number;
    duration: number;
    peak: number;
    filterType?: BiquadFilterType;
    freq: number;
    endFreq?: number;
    q?: number;
    attack?: number;
  },
) {
  const src = a.createBufferSource();
  src.buffer = getNoiseBuffer(a);
  const filter = a.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.Q.value = opts.q ?? 2;
  filter.frequency.setValueAtTime(opts.freq, opts.start);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(opts.endFreq, opts.start + opts.duration);
  }

  const gain = a.createGain();
  const attack = Math.min(opts.attack ?? 0.01, opts.duration * 0.4);
  gain.gain.setValueAtTime(0.0001, opts.start);
  gain.gain.linearRampToValueAtTime(opts.peak, opts.start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  src.connect(filter).connect(gain).connect(a.destination);
  src.start(opts.start);
  src.stop(opts.start + opts.duration + 0.03);
}

/** Two rising notes: it's your turn. */
export function playTurnChime(): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;
  [[659.25, 0], [880, 0.14]].forEach(([freq, at]) => {
    tone(a, { type: 'sine', freq, start: start + at, duration: 0.5, attack: 0.02, peak: 0.22 });
  });
  return 650;
}

/**
 * Sly Deal: sneaky creeping tiptoe plucks followed by a quick upward "yoink"
 * swipe.
 */
export function playSlyDealSound(): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;

  // Four sneaky chromatic tiptoe steps
  const steps = [329.63, 349.23, 369.99, 392.0];
  steps.forEach((freq, i) => {
    tone(a, {
      type: 'triangle',
      freq,
      start: start + i * 0.085,
      duration: 0.075,
      attack: 0.006,
      peak: 0.16,
      filterFreq: 1600,
    });
  });

  // Upward swipe "yoink!"
  tone(a, {
    type: 'sine',
    freq: 440,
    endFreq: 1320,
    start: start + 0.36,
    duration: 0.2,
    attack: 0.012,
    peak: 0.2,
  });
  tone(a, {
    type: 'triangle',
    freq: 660,
    endFreq: 1760,
    start: start + 0.37,
    duration: 0.16,
    attack: 0.01,
    peak: 0.09,
    filterFreq: 2600,
  });
  noiseBurst(a, {
    start: start + 0.35,
    duration: 0.18,
    peak: 0.08,
    freq: 1800,
    endFreq: 4200,
    q: 2.5,
  });

  return 650;
}

/**
 * Forced Deal: card grab, two crisscrossing pitch glides as the cards trade
 * places, and a crisp double landing snap.
 */
export function playForceDealSound(): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;

  // Quick card grab
  noiseBurst(a, { start, duration: 0.05, peak: 0.14, freq: 1400, q: 2, attack: 0.005 });
  tone(a, { type: 'sine', freq: 220, endFreq: 130, start, duration: 0.065, attack: 0.005, peak: 0.14 });

  // Two opposing glides crossing in midair
  tone(a, {
    type: 'triangle',
    freq: 330,
    endFreq: 659.25,
    start: start + 0.07,
    duration: 0.28,
    attack: 0.04,
    peak: 0.15,
    filterFreq: 2200,
  });
  tone(a, {
    type: 'triangle',
    freq: 659.25,
    endFreq: 330,
    start: start + 0.07,
    duration: 0.28,
    attack: 0.04,
    peak: 0.13,
    filterFreq: 2200,
  });
  noiseBurst(a, {
    start: start + 0.08,
    duration: 0.26,
    peak: 0.07,
    freq: 1000,
    endFreq: 2000,
    q: 1.8,
    attack: 0.06,
  });

  // Double card-slap landing
  [
    [587.33, 0.37],
    [440, 0.48],
  ].forEach(([freq, at]) => {
    tone(a, {
      type: 'triangle',
      freq,
      endFreq: freq * 0.92,
      start: start + at,
      duration: 0.12,
      attack: 0.005,
      peak: 0.18,
      filterFreq: 2000,
    });
    noiseBurst(a, { start: start + at, duration: 0.04, peak: 0.1, freq: 2200, q: 2, attack: 0.004 });
  });

  return 680;
}

/**
 * Deal Breaker: dramatic thunder crack, ominous chord stab, and a swirling
 * vortex pull as an entire complete set gets taken.
 */
export function playDealBreakerSound(): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;

  // Thunder punch + lightning crackle
  tone(a, {
    type: 'sine',
    freq: 145,
    endFreq: 38,
    start,
    duration: 0.38,
    attack: 0.008,
    peak: 0.28,
  });
  noiseBurst(a, {
    start,
    duration: 0.2,
    peak: 0.18,
    filterType: 'bandpass',
    freq: 2600,
    endFreq: 750,
    q: 1.2,
    attack: 0.004,
  });

  // Dramatic diminished stab (D4, F4, Ab4)
  [293.66, 349.23, 415.3].forEach((freq) => {
    tone(a, {
      type: 'sawtooth',
      freq,
      start: start + 0.04,
      duration: 0.44,
      attack: 0.015,
      peak: 0.075,
      filterFreq: 2400,
      filterEndFreq: 420,
    });
  });

  // Swirling vortex sweep with vibrato
  const swirlStart = start + 0.28;
  const swirlDur = 0.62;
  const osc = a.createOscillator();
  const lfo = a.createOscillator();
  const lfoGain = a.createGain();
  const gain = a.createGain();
  const filter = a.createBiquadFilter();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210, swirlStart);
  osc.frequency.exponentialRampToValueAtTime(840, swirlStart + swirlDur);

  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(10, swirlStart);
  lfoGain.gain.setValueAtTime(34, swirlStart);
  lfo.connect(lfoGain).connect(osc.frequency);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(700, swirlStart);
  filter.frequency.exponentialRampToValueAtTime(2800, swirlStart + swirlDur);

  gain.gain.setValueAtTime(0.0001, swirlStart);
  gain.gain.linearRampToValueAtTime(0.14, swirlStart + 0.22);
  gain.gain.exponentialRampToValueAtTime(0.0001, swirlStart + swirlDur);

  osc.connect(filter).connect(gain).connect(a.destination);
  osc.start(swirlStart);
  lfo.start(swirlStart);
  osc.stop(swirlStart + swirlDur + 0.03);
  lfo.stop(swirlStart + swirlDur + 0.03);

  noiseBurst(a, {
    start: swirlStart,
    duration: swirlDur,
    peak: 0.12,
    filterType: 'bandpass',
    freq: 450,
    endFreq: 2400,
    q: 3.5,
    attack: 0.14,
  });

  // Final vacuum snap
  tone(a, {
    type: 'sine',
    freq: 680,
    endFreq: 170,
    start: swirlStart + swirlDur - 0.04,
    duration: 0.1,
    attack: 0.005,
    peak: 0.18,
  });

  return 1050;
}

/** Plays the distinct sound effect for Sly Deal, Forced Deal, or Deal Breaker. */
export function playStealSound(type: StealSoundType): number {
  switch (type) {
    case 'sly-deal':
      return playSlyDealSound();
    case 'force-deal':
      return playForceDealSound();
    case 'deal-breaker':
      return playDealBreakerSound();
  }
}

/**
 * Action on you (Rent, Debt Collector, or It's My Birthday): an unmistakable
 * alert so you know someone is charging you, even if you are looking away.
 */
export function playPaymentDueSound(cardName?: string): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;

  if (cardName === "It's My Birthday") {
    // Festive party fanfare + pop
    [
      [523.25, 0],
      [659.25, 0.09],
      [783.99, 0.18],
      [1046.5, 0.28],
    ].forEach(([freq, at], idx) => {
      tone(a, {
        type: 'triangle',
        freq,
        start: start + at,
        duration: idx === 3 ? 0.34 : 0.14,
        attack: 0.01,
        peak: idx === 3 ? 0.2 : 0.15,
      });
    });
    noiseBurst(a, { start: start + 0.27, duration: 0.07, peak: 0.1, freq: 2800, q: 1.5, attack: 0.004 });
    return 640;
  }

  if (cardName === 'Debt Collector') {
    // Bold knock-knock + collector bell
    [0, 0.13].forEach((at) => {
      tone(a, {
        type: 'sine',
        freq: 190,
        endFreq: 90,
        start: start + at,
        duration: 0.09,
        attack: 0.005,
        peak: 0.22,
      });
      noiseBurst(a, { start: start + at, duration: 0.045, peak: 0.14, freq: 900, q: 2, attack: 0.004 });
    });
    [587.33, 880].forEach((freq, idx) => {
      tone(a, {
        type: 'triangle',
        freq,
        start: start + 0.26 + idx * 0.04,
        duration: 0.36,
        attack: 0.01,
        peak: 0.16,
      });
    });
    return 660;
  }

  // Rent / default payment due: crisp cash-register chime
  noiseBurst(a, { start, duration: 0.04, peak: 0.11, freq: 3800, q: 3, attack: 0.003 });
  [
    [739.99, 0.03],
    [987.77, 0.14],
  ].forEach(([freq, at]) => {
    tone(a, { type: 'sine', freq, start: start + at, duration: 0.4, attack: 0.008, peak: 0.18 });
    tone(a, { type: 'sine', freq: freq * 2, start: start + at, duration: 0.22, attack: 0.008, peak: 0.06 });
  });
  return 580;
}

/** Just Say No: a crisp stamp thud and descending "nope!" deny. */
export function playJustSayNoSound(): number {
  const a = readyAudio();
  if (!a) return 0;
  const start = a.currentTime + 0.02;

  // Stamp thud
  tone(a, { type: 'sine', freq: 155, endFreq: 52, start, duration: 0.12, attack: 0.005, peak: 0.24 });
  noiseBurst(a, { start, duration: 0.06, peak: 0.15, filterType: 'lowpass', freq: 850, q: 1, attack: 0.004 });

  // Descending two-note "nope!"
  [
    [622.25, 0.04, 0.14],
    [466.16, 0.16, 0.28],
  ].forEach(([freq, at, dur]) => {
    tone(a, {
      type: 'sawtooth',
      freq,
      start: start + at,
      duration: dur,
      attack: 0.008,
      peak: 0.11,
      filterFreq: 1600,
    });
    tone(a, {
      type: 'triangle',
      freq,
      start: start + at,
      duration: dur,
      attack: 0.008,
      peak: 0.14,
    });
  });

  return 480;
}
