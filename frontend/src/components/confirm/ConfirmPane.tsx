import { useEffect, useRef, useState } from 'react';
import { Stage } from './scenes';
import { rememberSkip, sceneCopy, sceneRole } from './sceneData';
import type { Scene } from './sceneData';

// From the press: the burst lands at 1.32s and the last line at 1.35s,
// then the pane holds so the result can be read.
const CLOSE_AFTER_MS = 3300;

interface ConfirmPaneProps {
  scene: Scene;
  playsLeft: number;
  /** 'ask' shows the question first. 'play' starts the scene at once. */
  mode: 'ask' | 'play';
  /** Called on the press. The scene keeps playing after it. */
  onConfirm?: () => void;
  onBack?: () => void;
  /** The scene finished, or the player dismissed it. */
  onDone: () => void;
  /** Words for the button that backs out. */
  backLabel?: string;
  /** Hides the "don't ask again" box (a Just Say No is a choice, not a confirm). */
  hideSkip?: boolean;
  /**
   * False while the outcome is still open (the server hasn't taken the play,
   * or the other player can still say no). The scene holds until it is true.
   */
  ready?: boolean;
  /** What the pane says while it holds. */
  waiting?: { title: string; body: string };
}

type Phase = 'ask' | 'waiting' | 'playing';

export default function ConfirmPane({
  scene,
  playsLeft,
  mode,
  onConfirm,
  onBack,
  onDone,
  backLabel = 'Back',
  hideSkip,
  ready = true,
  waiting,
}: ConfirmPaneProps) {
  const [phase, setPhase] = useState<Phase>(mode === 'play' ? (ready ? 'playing' : 'waiting') : 'ask');
  // The scene started after a wait, so it skips the button press
  const [late, setLate] = useState(false);
  const playing = phase === 'playing';
  const [skipNext, setSkipNext] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  const copy = sceneCopy(scene, playsLeft);

  useEffect(() => {
    if (phase === 'ask') {
      primary.current?.focus();
      return;
    }
    if (phase !== 'playing') return;
    const t = setTimeout(onDone, CLOSE_AFTER_MS);
    return () => clearTimeout(t);
  }, [phase, onDone]);

  // The outcome came in: play the scene
  useEffect(() => {
    if (phase === 'waiting' && ready) {
      setLate(true);
      setPhase('playing');
    }
  }, [phase, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (phase === 'ask') onBack?.();
      else onDone();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, onBack, onDone]);

  const press = () => {
    if (skipNext) rememberSkip();
    setPhase(ready ? 'playing' : 'waiting');
    onConfirm?.();
  };

  return (
    <div className="ui-backdrop" onClick={() => (phase === 'ask' ? onBack?.() : onDone())}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className={`cf ${sceneRole(scene)} ${playing ? 'play' : ''} ${mode === 'play' || late ? 'skip' : ''} ${phase === 'waiting' ? 'wait' : ''}`}
        onClick={e => {
          e.stopPropagation();
          if (playing) onDone();
        }}
      >
        <Stage scene={scene} />
        <div className="cf-copy" aria-live="polite">
          <div className="cf-c1">
            <h3 id="confirm-title">{copy.title}</h3>
            <p>{copy.body}</p>
            {!hideSkip && (
              <label className="cf-check">
                <input type="checkbox" checked={skipNext} onChange={e => setSkipNext(e.target.checked)} />
                Don't ask me to confirm again
              </label>
            )}
            <div className="cf-btns">
              <button type="button" className="ui-btn ui-btn-secondary" onClick={onBack}>{backLabel}</button>
              <button type="button" ref={primary} className={`ui-btn ${scene.kind === 'jsn' ? 'ui-btn-danger' : 'ui-btn-primary'} cf-pri`} onClick={press}>
                {copy.button}
              </button>
            </div>
          </div>
          {phase === 'waiting' && (
            <div className="cf-wait" role="status">
              <h3><span className="rt-dot" aria-hidden="true" />{waiting?.title ?? 'Sending…'}</h3>
              <p>{waiting?.body ?? ''}</p>
              <div className="cf-btns">
                <button type="button" className="ui-btn ui-btn-secondary" onClick={onDone}>Close</button>
              </div>
            </div>
          )}
          <div className="cf-c2" aria-hidden={!playing}>
            <h3>{copy.c2[0]}</h3>
            <p>{copy.c2[1]}</p>
          </div>
          <div className="cf-c3" aria-hidden={!playing}>
            <h3>{copy.c3[0]}</h3>
            <p>{copy.c3[1]}</p>
          </div>
        </div>
        <span className="cf-close">Click to close</span>
      </div>
    </div>
  );
}
