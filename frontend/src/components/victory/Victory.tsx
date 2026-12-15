import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Player, PropertySet } from '../../../../shared/types';
import Avatar from '../Avatar';
import Card from '../Card';
import { setCards } from '../table/setCards';
import { playVictorySound } from '../../utils/sound';
import { animateVictory } from './animation';
import './victory.css';

interface Props {
  winner?: Player;
  isMe: boolean;
  children: ReactNode;
}

function winningSets(sets: PropertySet[]) {
  const complete = sets.filter(set => set.isComplete);
  return complete.filter((set, index) =>
    complete.findIndex(other => other.color === set.color) === index
  ).slice(0, 3);
}

export default function Victory({ winner, isMe, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [finished, setFinished] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const title = isMe ? 'You win!' : (winner?.name || 'Someone') + ' wins!';
  const sets = winningSets(winner?.propertySets ?? []);
  const name = winner?.name;

  useEffect(() => {
    const el = dialog.current;
    if (finished || !el || name === undefined) return;
    el.showModal();
    const stop = animateVictory(el, isMe ? null : name, () => setFinished(true));
    const mute = playVictorySound();
    return () => {
      stop();
      mute();
      el.close();
    };
  }, [finished, isMe, name]);

  if (finished || !winner) {
    return (
      <div className="ui-backdrop">
        <div role="dialog" aria-modal="true" aria-labelledby="game-over-title" className="ui-dialog ui-pane max-w-md text-center">
          <p className="ui-eyebrow">Game over</p>
          <h3 id="game-over-title" className="!text-3xl !leading-tight">{title}</h3>
          <div className="victory-results">
            {sets.map(set => (
              <div key={set.id}>
                {setCards(set).map(card => (
                  <Card key={card.id} card={card} size="tiny" activeColor={set.color} />
                ))}
              </div>
            ))}
          </div>
          <p>3 full property sets.</p>
          {children}
        </div>
      </div>
    );
  }

  return (
    <dialog ref={dialog} className="victory" aria-label={title} onCancel={() => setFinished(true)}>
      <canvas aria-hidden="true" />
      <div className="victory-cast" aria-hidden="true">
        {sets.map(set => (
          <div className="victory-set" key={set.id}>
            {setCards(set).map(card => (
              <div key={card.id} className="victory-card">
                <Card card={card} activeColor={set.color} />
              </div>
            ))}
          </div>
        ))}
        <Avatar className="victory-portrait" name={winner.name} avatarUrl={winner.avatarUrl} />
      </div>
      <canvas aria-hidden="true" />
      <button type="button" onClick={() => setFinished(true)}>Skip animation</button>
    </dialog>
  );
}
