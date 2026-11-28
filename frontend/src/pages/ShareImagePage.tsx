import type { CSSProperties } from 'react';
import Card from '../components/Card';
import { HAND } from '../utils/sampleHand';

/**
 * Dev-only page (/dev/share-image?v=home|rules|invite): the 1200×630 picture
 * shown when a link to the site is shared. Screenshot it to make the files in
 * public/ (see README, "Share images").
 */
const VARIANTS = {
  home: { eyebrow: 'Free · 2 to 5 players · No sign-up', title: ['Monopoly Deal,', 'online with friends.'] },
  rules: { eyebrow: 'Rules', title: ['How to play', 'Monopoly Deal.'] },
  invite: { eyebrow: 'You’re invited', title: ['Pull up a chair.', 'Your game’s waiting.'] },
} as const;

export default function ShareImagePage() {
  const asked = new URLSearchParams(window.location.search).get('v');
  const v = VARIANTS[(asked && asked in VARIANTS ? asked : 'home') as keyof typeof VARIANTS];

  return (
    <div className="si">
      <div className="si-table" />
      <div className="si-hand">
        {HAND.map(({ card, activeColor }, i) => (
          <div key={card.id} className="si-card" style={{ '--i': i - (HAND.length - 1) / 2 } as CSSProperties}>
            <Card card={card} activeColor={activeColor} />
          </div>
        ))}
      </div>
      <div className="si-copy">
        <div className="si-brand">
          <span className="lp-mark" aria-hidden="true">D</span>
          Monopoly Deal <span>Online</span>
        </div>
        <span className="lp-pill">{v.eyebrow}</span>
        <h1>{v.title[0]}<br />{v.title[1]}</h1>
        <p className="si-url">mdeal.online</p>
      </div>
    </div>
  );
}
