import type { ReactNode } from 'react';

export const REPO_URL = 'https://github.com/Ryanv030/monopoly-deal-online';

/** The brand bar on the landing page and in the lobby. */
export default function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="lp-header">
      <a href="/" className="lp-brand">
        <span className="lp-mark" aria-hidden="true">D</span>
        Monopoly Deal <span className="lp-brand-sub">Online</span>
      </a>
      {children && <nav className="lp-nav">{children}</nav>}
    </header>
  );
}
