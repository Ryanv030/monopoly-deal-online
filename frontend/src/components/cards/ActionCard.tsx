import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import { Coin, Footer } from './shared/parts';
import ActionArt from './shared/ActionArt';
import { ACTION_ROLE } from './shared/cardMeta';
import type { ActionType } from '../../../../shared/types';
import type { ActionCard as ActionCardType } from '../../../../shared/types';
import { money } from '../../utils/edition';

// Names and short rules text, as on the Figma Card/Action variants.
// A function, so the money in the rules follows the game's edition
const actionCopy = (): Record<ActionType, [string, string]> => ({
  PASS_GO: ['Pass Go', 'Draw 2 extra cards.'],
  SLY_DEAL: ['Sly Deal', 'Steal a property from another player. Not from a full set.'],
  FORCE_DEAL: ['Forced Deal', 'Swap a property with another player. Not from full sets.'],
  DEAL_BREAKER: ['Deal Breaker', 'Steal a complete property set from another player.'],
  JUST_SAY_NO: ['Just Say No', 'Cancel any action played against you.'],
  DEBT_COLLECTOR: ['Debt Collector', `Pick one player. They pay you ${money(5)}.`],
  ITS_MY_BIRTHDAY: ["It's My Birthday", `Every player pays you ${money(2)}.`],
  DOUBLE_THE_RENT: ['Double the Rent', 'Play with a rent card to double what they pay.'],
  HOUSE: ['House', `Add to a full set. Its rent goes up ${money(3)}.`],
  HOTEL: ['Hotel', `Add to a full set with a house. Rent up ${money(4)}.`],
});

interface ActionCardProps {
  card: ActionCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

// White face with an inset art window. Each action has its own picture,
// coloured by what it does: draw, steal, charge, defend or build.
export default function ActionCard({ card, onClick, selected, size = 'full' }: ActionCardProps) {
  const [name, rules] = actionCopy()[card.actionType] ?? [card.actionType, card.description];
  const role = ACTION_ROLE[card.actionType] ?? 'draw';
  const common = { onClick, selected, size, label: `${name} action card` };

  if (size === 'tiny') {
    return (
      <CardBase {...common} compact>
        <div className="px-[3px] pt-[3px] shrink-0">
          <div className="rounded-[4px] overflow-hidden leading-[0]">
            <ActionArt type={card.actionType} width={58} />
          </div>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-0.5">
          <span className="text-[8px] font-bold leading-[1.1] text-center line-clamp-2">{name}</span>
          <span className="text-[7px] card-muted leading-none mt-0.5">{money(card.value)}</span>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase {...common}>
      <div className="px-[6px] pt-[6px] shrink-0">
        <div className="rounded-[8px] overflow-hidden leading-[0]">
          <ActionArt type={card.actionType} />
        </div>
      </div>
      <div className="flex-1 min-h-0 flex flex-col gap-[3px] pt-[9px] pb-[2px] px-[10px]">
        <p className="card-action-title">{name}</p>
        <p className="card-body">{rules}</p>
      </div>
      <Footer>
        <span className="w-[6px] h-[6px] rounded-full shrink-0" style={{ background: `var(--action-${role}-9)` }} />
        <span className="card-label" style={{ color: `var(--action-${role}-11)` }}>
          Action · {role}
        </span>
      </Footer>
      <Coin value={card.value} />
    </CardBase>
  );
}
