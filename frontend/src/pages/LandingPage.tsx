import { useState, useEffect, useRef } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import Card from '../components/Card';
import SiteHeader, { REPO_URL } from '../components/SiteHeader';
import Avatar from '../components/Avatar';
import WhatsAppInvites from '../components/WhatsAppInvites';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { HAND } from '../utils/sampleHand';
import TipLink from '../components/TipLink';

const STEPS = [
  ['Draw 2', 'Start your turn with two cards from the deck. Pass Go gets you two more.'],
  ['Play up to 3', 'Bank money, lay down properties, or play actions. Action cards can be banked as money too.'],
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
  const { user, token, whatsappEnabled, googleClientId, initialized, signingIn, error: authError, signInWithGoogle, updateDisplayName, signOut } = useAuthStore();
  const [playerName, setPlayerName] = useState(() => user?.displayName ?? '');
  const [roomCode, setRoomCode] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const lastAutofilledName = useRef<string>(user?.displayName ?? '');

  const { createRoom, joinRoom, lastError } = useGameStore();

  // Pre-fill the name box when signing in with Google (unless the user already typed another name)
  useEffect(() => {
    if (!user) return;
    setPlayerName(current => {
      if (!current.trim() || current === lastAutofilledName.current) {
        lastAutofilledName.current = user.displayName;
        return user.displayName;
      }
      return current;
    });
  }, [user]);

  useEffect(() => {
    if (!prefilledRoomCode) return;
    const storedSession = localStorage.getItem('monopoly-deal-session');
    if (storedSession) {
      try {
        const session = JSON.parse(storedSession);
        // This player already has a seat here; the app is reconnecting them
        if (session.roomCode === prefilledRoomCode.toUpperCase()) return;
        if (session.playerName && !user) setPlayerName(session.playerName);
      } catch (e) {
        console.error('Error parsing stored session:', e);
      }
    }
    setRoomCode(prefilledRoomCode.toUpperCase());
    nameRef.current?.focus();
  }, [prefilledRoomCode, user]);

  const guest = initialized && googleClientId && !token;
  const busy = !initialized || signingIn;
  const name = playerName.trim();
  const code = roomCode.trim().toUpperCase();
  const invited = !!prefilledRoomCode && code === prefilledRoomCode.toUpperCase();
  const winPct = user && user.gamesPlayed > 0 ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : null;

  const syncProfileName = () => {
    if (user && name && name !== user.displayName) {
      void updateDisplayName(name);
    }
  };

  const create = (e?: FormEvent) => {
    e?.preventDefault();
    if (!name || busy) return;
    syncProfileName();
    createRoom(name);
  };
  const join = (e?: FormEvent) => {
    e?.preventDefault();
    if (!name || !code || busy) return;
    syncProfileName();
    joinRoom(code, name);
  };

  return (
    <div className="lp">
      <SiteHeader>
        <a href="/how-to-play">How to play</a>
        <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
        <TipLink className="lp-nav-tip" />
      </SiteHeader>

      <section className="lp-hero">
        <div className="lp-copy">
          <span className="lp-pill">Free · 2 to 5 players · No sign-up needed</span>
          <h1>Monopoly Deal<br />online with friends.</h1>
          <p className="lp-lede">
            Send your friends a private room link and play in real time on your phone or computer. Choose US or UK cards. No download needed.
          </p>

          <div id="play" className="ui-pane lp-form">
            {user && (
              <div className="lp-account">
                <Avatar name={user.displayName} avatarUrl={user.avatarUrl} className="lp-account-avatar" />
                <div className="lp-account-meta">
                  <strong className="lp-account-name">{user.displayName}</strong>
                  <span className="lp-account-stats">
                    {user.gamesPlayed > 0
                      ? `${user.gamesWon} win${user.gamesWon === 1 ? '' : 's'} · ${user.gamesPlayed} game${user.gamesPlayed === 1 ? '' : 's'} · ${winPct}%`
                      : 'Signed in · wins and stats tracked'}
                  </span>
                </div>
                <button
                  type="button"
                  className="lp-signout"
                  onClick={() => {
                    signOut();
                    lastAutofilledName.current = '';
                  }}
                >
                  Sign out
                </button>
              </div>
            )}
            {user && token && whatsappEnabled && <WhatsAppInvites key={user.id} token={token} />}
            {invited && (
              <p className="lp-invite">
                You're invited to room <strong>{code}</strong>. Add your name and join.
              </p>
            )}
            {guest && (
              <p className="lp-hint">You’re playing as a guest. Sign in below before joining or creating a room to save your record.</p>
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
                <button type="submit" className="ui-btn ui-btn-primary lp-btn lp-create" disabled={!name || busy}>
                  {guest ? 'Create as guest' : 'Create a room'}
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
                disabled={!name || !code || busy}
              >
                {guest ? 'Join as guest' : 'Join'}
              </button>
            </form>
            {initialized && !user && googleClientId && (
              <>
                <div className="lp-or">or sign in to track your wins</div>
                <GoogleSignInButton
                  clientId={googleClientId}
                  onCredential={signInWithGoogle}
                  disabled={signingIn}
                />
              </>
            )}
            {!invited && code && !name && <p className="lp-hint">Add your name above to join.</p>}
            {(lastError || authError) && <p className="lp-error" role="alert">{lastError || authError}</p>}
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
          <nav className="lp-guides" aria-label="Monopoly Deal guides">
            <a href="/how-to-play" className="lp-more">Full rules and card guide</a>
            <a href="/two-player" className="lp-more">Playing with two people</a>
            <a href="/just-say-no" className="lp-more">Just Say No and Deal Breaker</a>
            <a href="/rent-calculator" className="lp-more">Rent calculator</a>
          </nav>
          <section className="lp-questions" aria-labelledby="playing-online">
            <h2 id="playing-online">Playing Monopoly Deal online</h2>
            <details>
              <summary>How do I play with friends?</summary>
              <p>Enter your name and <a href="#play">create a room</a>. Send the invite link to your friends or give them the six-character room code. When everyone is in the lobby, the host starts the game. Rooms are private, so bring at least one friend.</p>
            </details>
            <details>
              <summary>Can we play with just two people?</summary>
              <p>Yes. Start as soon as both names appear in the lobby. You use the full deck, and cards that charge everyone target your one opponent. See the <a href="/two-player">two-player rules and strategy</a>.</p>
            </details>
            <details>
              <summary>Can I play on my phone while a friend uses a computer?</summary>
              <p>Yes. Each player opens the same link in their own browser. You can mix phones, tablets and computers in one game. Everyone sees the table, and only you see your hand.</p>
            </details>
            <details>
              <summary>Is it free to play without an account?</summary>
              <p>Yes. You can host or join as a guest for free, with no ads or app to install. Sign in before joining if you want to keep your win record across devices.</p>
            </details>
          </section>
          <p className="lp-tip">Free to play, with no ads. If you’re enjoying it, <TipLink>buy me a coffee</TipLink>.</p>
          <p className="lp-foot">
            A fan project. Not affiliated with or endorsed by Hasbro, which owns Monopoly and Monopoly Deal.
          </p>
        </div>
      </section>
    </div>
  );
}
