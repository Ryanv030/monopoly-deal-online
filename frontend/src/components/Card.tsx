import { CardType } from '../../../shared/types';
import type { PropertyColor, AnyCard, MoneyCard as MoneyCardType, PropertyCard as PropertyCardType, ActionCard as ActionCardType, RentCard as RentCardType, PropertyWildcard } from '../../../shared/types';
import type { CardSize } from './cards/CardBase';
import MoneyCard from './cards/MoneyCard';
import PropertyCard from './cards/PropertyCard';
import ActionCard from './cards/ActionCard';
import RentCard from './cards/RentCard';
import WildcardCard from './cards/WildcardCard';
import { trackRenderCount } from '../utils/perfLogger';

interface CardProps {
  card: AnyCard;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
  /** @deprecated Use size prop instead */
  small?: boolean;
  /** For a wildcard in a set: the colour it is being used as. */
  activeColor?: PropertyColor;
}

export default function Card({ card, onClick, selected = false, size, small = false, activeColor }: CardProps) {
  trackRenderCount(`Card-${card.type}`);

  // Backward compat: if size not provided, derive from old `small` prop
  const resolvedSize: CardSize = size ?? (small ? 'small' : 'full');
  const commonProps = { onClick, selected, size: resolvedSize };

  switch (card.type) {
    case CardType.MONEY:
      return <MoneyCard card={card as MoneyCardType} {...commonProps} />;
    case CardType.PROPERTY:
      return <PropertyCard card={card as PropertyCardType} {...commonProps} />;
    case CardType.ACTION:
      return <ActionCard card={card as ActionCardType} {...commonProps} />;
    case CardType.RENT:
      return <RentCard card={card as RentCardType} {...commonProps} />;
    case CardType.PROPERTY_WILDCARD:
      return <WildcardCard card={card as PropertyWildcard} activeColor={activeColor} {...commonProps} />;
    default:
      return (
        <div className="w-24 h-32 bg-gray-500 rounded-lg flex items-center justify-center text-white">
          Unknown Card
        </div>
      );
  }
}
