/**
 * A short chime made in the browser, so there's no sound file to load.
 * Browsers only let a page play sound after the player has clicked or typed
 * on it, so the audio is switched on at the first click.
 */
const KEY = 'monopoly-deal-sound';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  if (!ctx) ctx = new AudioContext();
  return ctx;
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

/** Two rising notes: it's your turn. */
export function playTurnChime() {
  if (!soundOn()) return;
  const a = audio();
  if (!a || a.state !== 'running') return;
  const start = a.currentTime + 0.02;
  [[659.25, 0], [880, 0.14]].forEach(([freq, at]) => {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = start + at;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}
