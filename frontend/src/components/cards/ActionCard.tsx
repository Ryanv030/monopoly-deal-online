import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import ValueBadge from './shared/ValueBadge';
import CardEmblem from './shared/CardEmblem';
import { ActionType } from '../../../../shared/types';
import type { ActionCard as ActionCardType } from '../../../../shared/types';

// Action type to gradient, icon, and flavor text mapping
const actionStyles: Record<ActionType, { gradient: string; icon: string; flavor: string }> = {
  PASS_GO: {
    gradient: 'bg-gradient-pass-go',
    icon: '🎯',
    flavor: '"Time to collect!"',
  },
  SLY_DEAL: {
    gradient: 'bg-gradient-sly-deal',
    icon: '🦊',
    flavor: '"What\'s yours is mine."',
  },
  FORCE_DEAL: {
    gradient: 'bg-gradient-force-deal',
    icon: '🔄',
    flavor: '"Fair trade, right?"',
  },
  DEAL_BREAKER: {
    gradient: 'bg-gradient-deal-breaker',
    icon: '💥',
    flavor: '"Sorry, not sorry."',
  },
  JUST_SAY_NO: {
    gradient: 'bg-gradient-just-say-no',
    icon: '✋',
    flavor: '"Nope!"',
  },
  DEBT_COLLECTOR: {
    gradient: 'bg-gradient-debt-collector',
    icon: '💰',
    flavor: '"Pay up!"',
  },
  ITS_MY_BIRTHDAY: {
    gradient: 'bg-gradient-birthday',
    icon: '🎂',
    flavor: '"Make a wish!"',
  },
  DOUBLE_THE_RENT: {
    gradient: 'bg-gradient-double-rent',
    icon: '⚡',
    flavor: '"Double trouble!"',
  },
  HOUSE: {
    gradient: 'bg-gradient-house',
    icon: '🏠',
    flavor: '"Home sweet home."',
  },
  HOTEL: {
    gradient: 'bg-gradient-hotel',
    icon: '🏨',
    flavor: '"Living large!"',
  },
};

// Official card names from the Monopoly Deal ruleset
const actionNames: Record<ActionType, string> = {
  PASS_GO: 'Pass Go',
  SLY_DEAL: 'Sly Deal',
  FORCE_DEAL: 'Force Deal',
  DEAL_BREAKER: 'Deal Breaker',
  JUST_SAY_NO: 'Just Say No',
  DEBT_COLLECTOR: 'Debt Collector',
  ITS_MY_BIRTHDAY: "It's My Birthday",
  DOUBLE_THE_RENT: 'Double The Rent',
  HOUSE: 'House',
  HOTEL: 'Hotel',
};

interface ActionCardProps {
  card: ActionCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function ActionCard({ card, onClick, selected, size = 'full' }: ActionCardProps) {
  const style = actionStyles[card.actionType] || actionStyles.PASS_GO;
  const displayName = actionNames[card.actionType] || card.actionType;

  if (size === 'tiny') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={style.gradient}>
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <span className="text-lg">{style.icon}</span>
          <span className="text-[7px] font-bold text-center px-0.5 leading-tight">{displayName}</span>
        </div>
      </CardBase>
    );
  }

  if (size === 'small') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={style.gradient}>
        <div className="card-header-banner bg-black/30">
          <span className="text-[7px] tracking-widest">POWER CARD</span>
        </div>
        <ValueBadge value={card.value} position="top-left" />
        <ValueBadge value={card.value} position="bottom-right" />
        <div className="flex-1 flex flex-col items-center justify-center px-1">
          <CardEmblem icon={style.icon} size="sm" />
          <div className="text-retro-cream font-bold text-[10px] mt-1 text-center text-shadow leading-tight">
            {displayName}
          </div>
          <div className="text-retro-cream/90 text-[7px] text-center mt-0.5 px-0.5 leading-tight">
            {card.description}
          </div>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase onClick={onClick} selected={selected} size={size} className={style.gradient}>
      {/* POWER CARD header */}
      <div className="card-header-banner bg-black/30">
        <span className="text-[10px] tracking-widest">POWER CARD</span>
      </div>

      {/* Value badges */}
      <ValueBadge value={card.value} position="top-left" />
      <ValueBadge value={card.value} position="bottom-right" />

      {/* Central emblem with icon */}
      <div className="flex-1 flex flex-col items-center justify-center px-2">
        <CardEmblem icon={style.icon} size="lg" />

        {/* Action name */}
        <div className="text-retro-cream font-bold text-sm mt-1.5 text-center text-shadow leading-tight">
          {displayName}
        </div>

        {/* Description */}
        <div className="text-retro-cream/90 text-[9px] text-center mt-1 px-1 leading-tight">
          {card.description}
        </div>
      </div>

      {/* Flavor text */}
      <div className="flavor-text pb-2">
        {style.flavor}
      </div>
    </CardBase>
  );
}
