import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import { Coin, ColourRing, Footer } from './shared/parts';
import { RentType } from '../../../../shared/types';
import type { RentCard as RentCardType } from '../../../../shared/types';
import { SET_COLORS, colorDisplayNames } from '../../utils/colors';
import { money } from '../../utils/edition';

interface RentCardProps {
  card: RentCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

// White face with a big ring split into the set colours it charges.
export default function RentCard({ card, onClick, selected, size = 'full' }: RentCardProps) {
  const isAny = card.rentType === RentType.WILD || !card.colors?.length;
  const colors = isAny ? SET_COLORS : card.colors!;
  const title = isAny
    ? 'Any colour'
    : `${colorDisplayNames[colors[0]]} or ${colorDisplayNames[colors[1]].toLowerCase()}`;
  const common = { onClick, selected, size, label: `Rent card, ${title.toLowerCase()}` };

  if (size === 'tiny') {
    return (
      <CardBase {...common} compact>
        <div className="flex-1 flex flex-col items-center justify-center gap-1">
          <ColourRing colors={colors} size={38} stroke={7}>
            <span className="text-[8px] font-bold">Rent</span>
          </ColourRing>
          <span className="text-[8px] card-muted leading-none">{money(card.value)}</span>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase {...common}>
      <div className="flex-1 min-h-0 flex flex-col items-center gap-[8px] pt-[26px] pb-[4px] px-[12px] text-center">
        <ColourRing colors={colors}>
          <span className="card-action-title">Rent</span>
        </ColourRing>
        <p className="card-title">{title}</p>
        <p className="card-body">
          {isAny ? 'One player pays rent on any one of your sets.' : 'Every player pays rent on one of these sets.'}
        </p>
      </div>
      <Footer>
        <span className="card-label card-muted">{isAny ? 'Rent · one player' : 'Rent · all players'}</span>
      </Footer>
      <Coin value={card.value} />
    </CardBase>
  );
}
