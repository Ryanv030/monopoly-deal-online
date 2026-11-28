import { useState, useEffect, useRef } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { useGameStore } from '../store/gameStore';
import Card from '../components/Card';
import SiteHeader, { REPO_URL } from '../components/SiteHeader';
import { ActionType, CardType, PropertyColor, RentType } from '../../../shared/types';
import type { AnyCard } from '../../../shared/types';

/** The hand fanned over the table edge: one of each kind of card. */
const HAND: { card: AnyCard; activeColor?: PropertyColor }[] = [
  { card: { id: 'l-money', type: CardType.MONEY, value: 5 } },
  { card: { id: 'l-prop', type: CardType.PROPERTY, value: 4, color: PropertyColor.BLUE, name: 'Boardwalk', rentValues: [3, 8] } },
  { card: { id: 'l-sly', type: CardType.ACTION, value: 3, actionType: ActionType.SLY_DEAL, description: '' } },
  { card: { id: 'l-wild', type: CardType.PROPERTY_WILDCARD, value: 4, colors: [PropertyColor.GREEN, PropertyColor.RAILROAD] }, activeColor: PropertyColor.GREEN },
  { card: { id: 'l-rent', type: CardType.RENT, value: 1, rentType: RentType.STANDARD, colors: [PropertyColor.ORANGE, PropertyColor.PINK] } },
];

const STEPS = [
  ['Draw 2', 'Start your turn with two cards from the deck. Pass Go gets you two more.'],
  ['Play up to 3', 'Bank money, lay down properties, or play actions. Anything can be banked.'],
  ['Charge and steal', 'Rent, Debt Collector, Sly Deal, Forced Deal. Just Say No stops them cold.'],
  ['3 full sets wins', 'First to finish three complete property sets takes the game.'],
];

const FEATURES = [
  ['var(--sky-light-9)', "US or UK cards, host's choice"],
  ['var(--violet-light-9)', 'Steals play out on screen'],
  ['var(--emerald-light-9)', 'Games survive a refresh'],
  ['var(--brass-light-9)', 'Free and open source'],
];

interface LandingPageProps {
  prefilledRoomCode?: string;
}

export default function LandingPage({ prefilledRoomCode }: LandingPageProps) {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);

  const { createRoom, joinRoom, lastError } = useGameStore();

  useEffect(() => {
    if (!prefilledRoomCode) return;
    const storedSession = localStorage.getItem('monopoly-deal-session');
    if (storedSession) {
      try {
        const session = JSON.parse(storedSession);
        // This player already has a seat here; the app is reconnecting them
        if (session.roomCode === prefilledRoomCode.toUpperCase()) return;
        if (session.playerName) setPlayerName(session.playerName);
      } catch (e) {
        console.error('Error parsing stored session:', e);
      }
    }
    setRoomCode(prefilledRoomCode.toUpperCase());
    nameRef.current?.focus();
  }, [prefilledRoomCode]);

  const name = playerName.trim();
  const code = roomCode.trim().toUpperCase();
  const invited = !!prefilledRoomCode && code === prefilledRoomCode.toUpperCase();

  const create = (e?: FormEvent) => {
    e?.preventDefault();
    if (name) createRoom(name);
  };
  const join = (e?: FormEvent) => {
    e?.preventDefault();
    if (name && code) joinRoom(code, name);
  };

  return (
    <div className="lp">
      <SiteHeader>
        <a href="/how-to-play">How to play</a>
        <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
      </SiteHeader>

      <section className="lp-hero">
        <div className="lp-copy">
          <span className="lp-pill">Free · 2 to 5 players · No sign-up</span>
          <h1>Monopoly Deal,<br />online with friends.</h1>
          <p className="lp-lede">
            Make a room, send the code, and play at the same table from anywhere. Every rule is handled for you.
          </p>

          <div className="ui-pane lp-form">
            {invited && (
              <p className="lp-invite">
                You're invited to room <strong>{code}</strong>. Add your name and join.
              </p>
            )}
            <form onSubmit={invited ? join : create}>
              <label htmlFor="player-name" className="lp-label">Your name</label>
              <input
                id="player-name"
                ref={nameRef}
                className="lp-field"
                type="text"
                autoComplete="nickname"
                placeholder="What should we call you?"
                value={playerName}
                onChange={e => setPlayerName(e.target.value)}
                maxLength={20}
              />
              {!invited && (
                <button type="submit" className="ui-btn ui-btn-primary lp-btn lp-create" disabled={!name}>
                  Create a room
                </button>
              )}
            </form>

            {!invited && <div className="lp-or">or join a friend</div>}

            <form className="lp-join" onSubmit={join}>
              <label htmlFor="room-code" className="sr-only">Room code</label>
              <input
                id="room-code"
                className="lp-field lp-code"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="ROOM CODE"
                value={roomCode}
                onChange={e => setRoomCode(e.target.value.toUpperCase())}
                maxLength={6}
              />
              <button
                type="submit"
                className={`ui-btn lp-btn ${invited ? 'ui-btn-primary' : 'ui-btn-secondary'}`}
                disabled={!name || !code}
              >
                Join
              </button>
            </form>
            {!invited && code && !name && <p className="lp-hint">Add your name above to join.</p>}
            {lastError && <p className="lp-error" role="alert">{lastError}</p>}
          </div>
        </div>

        <div className="lp-stage" aria-hidden="true">
          <div className="lp-table" />
          <div className="lp-hand">
          {HAND.map(({ card, activeColor }, i) => (
            <div key={card.id} className="lp-hand-card" style={{ '--i': i - (HAND.length - 1) / 2 } as CSSProperties}>
              <Card card={card} activeColor={activeColor} />
            </div>
          ))}
          </div>
        </div>
      </section>

      <section id="how" className="lp-how">
        <div className="lp-inner">
          <h2>How it plays</h2>
          <ol className="lp-steps">
            {STEPS.map(([title, body], i) => (
              <li key={title} className="lp-step">
                <span className="lp-num">{i + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
          <ul className="lp-chips">
            {FEATURES.map(([dot, text]) => (
              <li key={text} className="lp-chip"><span style={{ background: dot }} />{text}</li>
            ))}
          </ul>
          <a href="/how-to-play" className="lp-more">Read the full rules</a>
          <p className="lp-foot">
            A fan project. Not affiliated with or endorsed by Hasbro, which owns Monopoly and Monopoly Deal.
          </p>
        </div>
      </section>
    </div>
  );
}
