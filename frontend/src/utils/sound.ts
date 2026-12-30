import voicesUrl from '../assets/taunts.mp3';
import type { TauntId } from '../../../shared/taunts';

/**
 * Web Audio plays synthesized game effects and recorded table talk.
 * Browsers only allow sound after the player has
 * clicked or typed on the page, and some (Safari especially) pause the audio
 * again when the tab is hidden, the window loses focus, or the output device
 * changes. So the audio is woken on every click or key press, whenever the
 * page comes back into view, and right before each sound if it has gone to
 * sleep in the meantime.
 */
const KEY = 'monopoly-deal-sound';

export type StealSoundType = 'sly-deal' | 'force-deal' | 'deal-breaker';

// A sound asked for while the audio was asleep still plays if it wakes within this long
const LATE_SOUND_MS = 4000;

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let primed = false;
let waking = false;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) {
    const created = new AudioContext();
    ctx = created;
    // Temporary: shows when the browser puts the audio to sleep or wakes it
    created.addEventListener('statechange', () => report(`audio now ${created.state}`, 'state-changed', ''));
  }
  return ctx;
}

function running(a: AudioContext) {
  return a.state === 'running';
}

/**
 * Ask the audio to wake. Inside a click or key press this always works; outside
 * one it works once the player has interacted with the page at least once.
 */
function wake(fromInput: boolean) {
  const a = audio();
  if (!a) return;
  if (!running(a)) void a.resume().catch(() => {});
  // iOS and older Safari only fully unlock after a sound starts inside a user gesture
  if (fromInput && !primed) {
    try {
      const src = a.createBufferSource();
      src.buffer = a.createBuffer(1, 1, 22050);
      src.connect(a.destination);
      src.start(0);
      primed = true;
    } catch {
      // Nothing to do; the next input tries again
    }
  }
}

/** What happened to one sound, for finding out why sounds go missing. */
export interface SoundReport {
  sound: string;
  outcome: 'played' | 'woke-and-played' | 'never-woke' | 'sound-off' | 'no-audio' | 'state-changed';
  stateBefore: string;
  hidden: boolean;
  focused: boolean;
  /** The player's clock when it happened, to show any delay before it reached the server */
  at: number;
}
let reporter: ((report: SoundReport) => void) | null = null;
/** Sends each sound's outcome somewhere (the game server's logs). */
export function setSoundReporter(fn: ((report: SoundReport) => void) | null) {
  reporter = fn;
}
function report(sound: string, outcome: SoundReport['outcome'], stateBefore: string) {
  try {
    reporter?.({
      sound,
      outcome,
      stateBefore,
      hidden: document.visibilityState !== 'visible',
      focused: document.hasFocus(),
      at: Date.now(),
    });
  } catch {
    // Reporting never gets in the way of the game
  }
}

/** Plays a sound now, or as soon as the sleeping audio wakes back up. */
function withAudio(sound: string, play: (a: AudioContext) => number): number {
  if (!soundOn()) {
    report(sound, 'sound-off', ctx?.state ?? 'none');
    return 0;
  }
  const stateBefore = ctx?.state ?? 'none';
  const a = audio();
  if (!a) {
    report(sound, 'no-audio', stateBefore);
    return 0;
  }
  if (running(a)) {
    report(sound, 'played', stateBefore);
    return play(a);
  }

  const askedAt = Date.now();
  let done = false;
  const playIfAwake = () => {
    if (done || !running(a)) return;
    done = true;
    a.removeEventListener('statechange', playIfAwake);
    if (soundOn() && Date.now() - askedAt < LATE_SOUND_MS) {
      report(sound, 'woke-and-played', stateBefore);
      play(a);
    } else {
      report(sound, 'never-woke', stateBefore);
    }
  };
  a.addEventListener('statechange', playIfAwake);
  window.setTimeout(() => {
    if (done) return;
    done = true;
    a.removeEventListener('statechange', playIfAwake);
    report(sound, 'never-woke', `${stateBefore}->${a.state}`);
  }, LATE_SOUND_MS);
  a.resume().then(playIfAwake, () => {});
  return 0;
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

/** Wakes the audio after a user gesture (for example toggling Sound on). */
export function unlockSound() {
  wake(true);
}

/**
 * Call once when the app starts. Keeps the audio awake for the whole visit:
 * every click or key press wakes it (clicks in the lobby count too), and so
 * does the page coming back into view or getting focus.
 */
export function keepSoundAwake() {
  if (waking || typeof window === 'undefined') return;
  waking = true;
  const onInput = () => wake(true);
  const onReturn = () => {
    if (document.visibilityState === 'visible') wake(false);
  };
  // Temporary: when Chrome hides, freezes or wakes the page
  const note = (what: string) => () => report(`page ${what}`, 'state-changed', ctx?.state ?? 'none');
  document.addEventListener('visibilitychange', () => note(document.visibilityState)());
  document.addEventListener('freeze', note('frozen'));
  document.addEventListener('resume', note('resumed'));
  window.addEventListener('blur', note('lost focus'));
  window.addEventListener('focus', note('got focus'));
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(type, onInput, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);
  window.addEventListener('pageshow', onReturn);
}

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  if (!on) stopTauntVoice();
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
  output: AudioNode = a.destination,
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
    osc.connect(filter).connect(gain).connect(output);
  } else {
    osc.connect(gain).connect(output);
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

// Each voice gets its own [offset, duration] in seconds so the speakers
// can take different pauses without time-stretching either performance.
type VoiceClip = [offset: number, duration: number];
const voiceLines: Record<TauntId, [VoiceClip, VoiceClip]> = {
  hurry: [[0.0, 0.86], [0.96, 1.23]],
  awake: [[2.29, 1.56], [3.95, 0.71]],
  'business-day': [[4.76, 1.72], [6.58, 2.02]],
  'all-that-time': [[8.7, 1.83], [10.63, 1.84]],
  rent: [[12.57, 1.41], [14.08, 1.36]],
  set: [[15.54, 2.19], [17.83, 2.16]],
  play: [[20.09, 0.92], [21.11, 0.91]],
  read: [[22.12, 1.75], [23.97, 1.19]],
  save: [[25.26, 1.24], [26.6, 1.68]],
  respect: [[28.38, 1.98], [30.46, 1.79]],
  comeback: [[32.35, 0.93], [33.38, 1.54]],
  gg: [[35.02, 0.98], [36.1, 1.84]],
};

let voices: Promise<AudioBuffer | null> | undefined;
let speaking: AudioBufferSourceNode | undefined;
let voiceSession = 0;

export function loadTauntVoices() {
  if (!soundOn()) return;
  const a = audio();
  if (!a) return;
  voices ??= fetch(voicesUrl)
    .then(response => {
      if (!response.ok) throw new Error('Voice clips unavailable');
      return response.arrayBuffer();
    })
    .then(bytes => a.decodeAudioData(bytes))
    .catch(() => {
      voices = undefined;
      return null; // Text still works offline. Try again on the next taunt.
    });
  return voices;
}

export function stopTauntVoice() {
  voiceSession++;
  speaking?.stop();
  speaking = undefined;
}

export async function playTauntVoice(id: TauntId, position: number) {
  if (speaking) return;
  const session = voiceSession;
  const requested = performance.now();
  const buffer = await loadTauntVoices();
  if (!buffer || speaking || session !== voiceSession) return;
  withAudio('taunt', a => {
    // Ignore late downloads or a sleeping tab waking after the exchange.
    if (speaking || session !== voiceSession || performance.now() - requested > 1500) return 0;
    const [offset, duration] = voiceLines[id][position % 2];
    const source = a.createBufferSource();
    source.buffer = buffer;
    source.connect(a.destination);
    source.onended = () => {
      if (speaking === source) speaking = undefined;
    };
    source.start(0, offset, duration);
    speaking = source;
    return duration * 1000;
  });
}

/** Two rising notes: it's your turn. */
export function playTurnChime(): number {
  return withAudio('turn', a => turnChime(a));
}

function turnChime(a: AudioContext): number {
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
  return withAudio('sly-deal', a => slyDealSound(a));
}

function slyDealSound(a: AudioContext): number {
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
  return withAudio('force-deal', a => forceDealSound(a));
}

function forceDealSound(a: AudioContext): number {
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
  return withAudio('deal-breaker', a => dealBreakerSound(a));
}

function dealBreakerSound(a: AudioContext): number {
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
  return withAudio('payment-due', a => paymentDueSound(a, cardName));
}

function paymentDueSound(a: AudioContext, cardName?: string): number {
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
  return withAudio('just-say-no', a => justSayNoSound(a));
}

function justSayNoSound(a: AudioContext): number {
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

/** Three card landings, then a rising chord as the crown lands. */
export function playVictorySound() {
  let stopped = false;
  let bus: GainNode | undefined;
  withAudio('victory', a => {
    if (stopped) return 0;
    bus = a.createGain();
    bus.gain.value = 0.32;
    bus.connect(a.destination);
    const now = a.currentTime;
    const note = (time: number, freq: number, duration: number, peak: number, type: OscillatorType = 'sine', endFreq = freq) =>
      tone(a, { start: now + time, freq, endFreq, duration, peak, type, attack: 0.013 }, bus);
    [523.25, 659.25, 784].forEach((freq, i) => {
      const start = 0.45 + i * 0.36;
      note(start, 157, 0.21, 0.7, 'sine', 44);
      note(start + 0.025, freq, 0.7, 0.36, 'triangle');
      note(start + 0.045, freq * 2, 0.44, 0.18);
    });
    note(2.04, 98, 0.46, 0.24, 'triangle', 392);
    note(2.51, 170, 0.83, 1, 'sine', 32);
    [261.63, 329.63, 392, 523.25, 659.25, 784, 1046.5].forEach((freq, i) => {
      note(2.52 + i * 0.025, freq, 2, 0.27, 'triangle');
      note(2.53 + i * 0.025, freq * 1.004, 1.65, 0.15);
      note(2.9 + i * 0.079, freq * 2, 1.4, 0.13);
      note(3.57 + i * 0.098, freq * 2, 1.5, 0.05);
    });
    return 5600;
  });
  return () => {
    stopped = true;
    bus?.disconnect();
  };
}
