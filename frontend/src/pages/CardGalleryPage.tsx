import Card from '../components/Card';
import CardBack from '../components/cards/CardBack';
import type { CardSize } from '../components/cards/CardBase';
import { createDeck } from '../../../shared/cards';
import type { AnyCard } from '../../../shared/types';

/**
 * Dev-only page (/dev/cards): one of every distinct card, at every size, on a
 * light and a dark table. Used to check the cards against the Figma file.
 */
function distinctCards(): AnyCard[] {
  const seen = new Set<string>();
  return createDeck().filter(card => {
    const key = JSON.stringify({ ...card, id: undefined });
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const SIZES: CardSize[] = ['full', 'small', 'tiny'];

function Table({ theme }: { theme: 'light' | 'dark' }) {
  const cards = distinctCards();
  return (
    <section data-theme={theme} className="p-6 bg-table-bg" style={{ color: 'var(--neutral-12)' }}>
      <h2 className="text-lg font-semibold mb-4" style={{ fontFamily: 'Inter, sans-serif' }}>
        {theme === 'light' ? 'Light' : 'Dark'}
      </h2>
      {SIZES.map(size => (
        <div key={size} className="mb-6">
          <h3 className="text-xs uppercase tracking-wider mb-2" style={{ fontFamily: 'Inter, sans-serif', color: 'var(--neutral-11)' }}>
            {size}
          </h3>
          <div className="flex flex-wrap gap-3">
            {cards.map(card => (
              <Card key={card.id} card={card} size={size} />
            ))}
            <CardBack size={size} />
          </div>
        </div>
      ))}
    </section>
  );
}

export default function CardGalleryPage() {
  return (
    <div>
      <Table theme="light" />
      <Table theme="dark" />
    </div>
  );
}
