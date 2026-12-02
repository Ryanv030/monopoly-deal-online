import type { ReactNode } from 'react';
import { useAuthStore } from '../store/authStore';
import Avatar from './Avatar';

export const REPO_URL = 'https://github.com/Ryanv030/monopoly-deal-online';

/** The brand bar on the landing page and in the lobby. */
export default function SiteHeader({ children }: { children?: ReactNode }) {
  const user = useAuthStore(s => s.user);
  return (
    <header className="lp-header">
      <a href="/" className="lp-brand">
        <span className="lp-mark" aria-hidden="true">D</span>
        Monopoly Deal <span className="lp-brand-sub">Online</span>
      </a>
      {(children || user) && (
        <nav className="lp-nav">
          {children}
          {user && (
            <span
              className="lp-nav-user"
              title={
                user.gamesPlayed > 0
                  ? `${user.displayName} · ${user.gamesWon} wins in ${user.gamesPlayed} games`
                  : `Signed in as ${user.displayName}`
              }
            >
              <Avatar name={user.displayName} avatarUrl={user.avatarUrl} className="lp-nav-user-av" />
              <span className="lp-nav-user-name">{user.displayName}</span>
              {user.gamesPlayed > 0 && <b className="lp-nav-user-wins">{user.gamesWon}W</b>}
            </span>
          )}
        </nav>
      )}
    </header>
  );
}
