import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { EDITIONS, EDITION_LABELS } from '../../../shared/edition';
import SiteHeader from '../components/SiteHeader';
import Avatar from '../components/Avatar';

const MAX_PLAYERS = 5;
const EDITION_NOTES = {
  US: 'Mediterranean to Boardwalk, railroads, $3M',
  UK: 'Old Kent Road to Mayfair, stations, 3M',
} as const;

export default function LobbyPage() {
  const { roomCode, gameState, playerId, startGame, chooseEdition } = useGameStore();
  const [copied, setCopied] = useState(false);

  if (!gameState) {
    return (
      <div className="lp">
        <SiteHeader />
        <main className="lb-main">
          <div className="ui-pane lb-pane" role="status">
            <h1>Joining room…</h1>
            <p className="lb-sub">
              Connecting to <strong className="lp-code">{roomCode}</strong>.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const players = gameState.players;
  const isHost = players.find(p => p.id === playerId)?.isHost ?? false;
  const canStart = isHost && players.length >= 2;
  const inviteLink = `${window.location.origin}/game/${roomCode}`;
  const edition = gameState.edition ?? 'US';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: the link is still there to select by hand
    }
  };

  return (
    <div className="lp">
      <SiteHeader>
        <a href="/how-to-play" target="_blank" rel="noreferrer">How to play</a>
      </SiteHeader>
      <main className="lb-main">
        <div className="ui-pane lb-pane">
          <span className="ui-eyebrow">Lobby</span>
          <h1>Get everyone to the table</h1>
          <p className="lb-sub">Send friends the code or the link. Two to five players can join.</p>

          <div className="lb-code">
            <span className="ui-eyebrow">Room code</span>
            <strong className="lb-code-value">{roomCode}</strong>
            <div className="lb-link">
              <label htmlFor="invite-link" className="sr-only">Invite link</label>
              <input
                id="invite-link"
                className="lp-field"
                value={inviteLink}
                readOnly
                onFocus={e => e.currentTarget.select()}
              />
              <button type="button" className="ui-btn ui-btn-secondary" onClick={copy}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
          </div>

          <section className="lb-section" aria-labelledby="lb-players">
            <div className="lb-section-head">
              <h2 id="lb-players">Players</h2>
              <span className="lb-count">{players.length} of {MAX_PLAYERS}</span>
            </div>
            <ul className="lb-players">
              {players.map(player => (
                <li key={player.id} className={`lb-player ${player.id === playerId ? 'is-me' : ''}`}>
                  <Avatar name={player.name} avatarUrl={player.avatarUrl} className="lb-avatar">
                    <span className={`lb-dot ${player.connected ? 'is-on' : ''}`} />
                  </Avatar>
                  <span className="lb-name">
                    {player.name}
                    {player.id === playerId && <span className="lb-you"> (you)</span>}
                    {!player.connected && <span className="lb-you"> · away</span>}
                  </span>
                  {!player.userId ? (
                    <span className="lb-record">Guest</span>
                  ) : (
                    <span
                      className="lb-record"
                      title={`${player.gamesWon ?? 0} win${player.gamesWon === 1 ? '' : 's'} in ${player.gamesPlayed} game${player.gamesPlayed === 1 ? '' : 's'}`}
                    >
                      {player.gamesWon ?? 0}W · {player.gamesPlayed}G
                    </span>
                  )}
                  {player.isHost && <span className="ui-badge">Host</span>}
                </li>
              ))}
              {Array.from({ length: MAX_PLAYERS - players.length }).map((_, i) => (
                <li key={`empty-${i}`} className="lb-empty">Open seat</li>
              ))}
            </ul>
            {players.some(p => !p.userId) && (
              <p className="lb-note">Guests play under their name. To save wins to your account, sign in with Google before joining.</p>
            )}
          </section>

          {/* Which country's cards: the host picks, everyone sees it */}
          <section className="lb-section" aria-labelledby="lb-cards">
            <div className="lb-section-head">
              <h2 id="lb-cards">Cards</h2>
            </div>
            <div role="radiogroup" aria-labelledby="lb-cards" className="lb-editions">
              {EDITIONS.map(e => (
                <button
                  key={e}
                  type="button"
                  role="radio"
                  aria-checked={edition === e}
                  disabled={!isHost}
                  onClick={() => chooseEdition(e)}
                  className="ui-choice lb-edition"
                >
                  {EDITION_LABELS[e]}
                  <span>{EDITION_NOTES[e]}</span>
                </button>
              ))}
            </div>
            {!isHost && <p className="lb-note">The host picks the cards.</p>}
          </section>

          {isHost ? (
            <button type="button" onClick={startGame} disabled={!canStart} className="ui-btn ui-btn-primary lb-start">
              {canStart ? 'Start Game' : 'Waiting for one more player'}
            </button>
          ) : (
            <p className="lb-waiting" role="status">Waiting for the host to start the game</p>
          )}
          <p className="lb-rule">First to collect three complete property sets wins.</p>
        </div>
      </main>
    </div>
  );
}
