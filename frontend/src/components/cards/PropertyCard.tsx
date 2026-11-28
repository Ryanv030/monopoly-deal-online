import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import { Band, Coin, Footer, Pips } from './shared/parts';
import type { PropertyCard as PropertyCardType } from '../../../../shared/types';
import { colorDisplayNames, setInkVar, setVar } from '../../utils/colors';
import { money } from '../../utils/edition';

interface PropertyCardProps {
  card: PropertyCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

// White face, full-width band in the set colour, rent ladder with set-size pips.
export default function PropertyCard({ card, onClick, selected, size = 'full' }: PropertyCardProps) {
  const setSize = card.rentValues.length;
  const common = { onClick, selected, size, label: `${card.name}, ${colorDisplayNames[card.color]} property` };

  if (size === 'tiny') {
    return (
      <CardBase {...common} compact>
        <div className="h-[30px] px-1 flex items-center justify-center shrink-0" style={{ background: setVar(card.color), color: setInkVar(card.color) }}>
          <span className="text-[8px] leading-[1.15] font-semibold text-center line-clamp-2">{card.name}</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-1">
          <span className="text-[14px] font-bold leading-none">{money(card.value)}</span>
          <Pips color={card.color} total={setSize} filled={setSize} size={4} />
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase {...common}>
      <Band color={card.color} label={colorDisplayNames[card.color]} />
      <div className="card-body-area gap-[6px]">
        <p className="card-title line-clamp-2">{card.name}</p>
        <div className="flex flex-col gap-[4px]">
          <span className="card-label card-muted">Rent</span>
          {card.rentValues.map((rent, i) => (
            <div key={i} className="flex items-center gap-[3px]">
              <Pips color={card.color} total={setSize} filled={i + 1} />
              <span className="flex-1" />
              <span className={`card-value ${i === setSize - 1 ? '' : 'card-muted'}`}>{money(rent)}</span>
            </div>
          ))}
        </div>
      </div>
      <Footer>
        <span className="card-label card-muted">Property · set of {setSize}</span>
      </Footer>
      <Coin value={card.value} />
    </CardBase>
  );
}
