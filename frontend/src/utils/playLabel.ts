import { ActionType, CardType, RentType } from '../../../shared/types';
import type { ActionCard, AnyCard, PlayCardData, Player, PropertyColor, PropertySet } from '../../../shared/types';
import { buildingCards } from '../../../shared/cards';
import { colorDisplayNames } from './colors';
import { money } from '../utils/edition';

/** Names as printed on the cards. */
export const ACTION_NAMES: Record<ActionType, string> = {
  PASS_GO: 'Pass Go',
  SLY_DEAL: 'Sly Deal',
  FORCE_DEAL: 'Forced Deal',
  DEAL_BREAKER: 'Deal Breaker',
  JUST_SAY_NO: 'Just Say No',
  DEBT_COLLECTOR: 'Debt Collector',
  ITS_MY_BIRTHDAY: "It's My Birthday",
  DOUBLE_THE_RENT: 'Double The Rent',
  HOUSE: 'House',
  HOTEL: 'Hotel',
};

const lower = (c: PropertyColor) => colorDisplayNames[c].toLowerCase();

/** The card with this id on someone's table, and the set it sits in. */
export function findOnTable(sets: PropertySet[], cardId: string | undefined) {
  if (!cardId) return null;
  for (const set of sets) {
    const card = [...set.properties, ...buildingCards(set)].find(c => c.id === cardId);
    if (card) return { card: card as AnyCard, set };
  }
  return null;
}

function cardName(found: ReturnType<typeof findOnTable>) {
  if (!found) return 'a card';
  const { card, set } = found;
  if (card.type === CardType.PROPERTY) return card.name;
  if (card.type === CardType.PROPERTY_WILDCARD) return `${colorDisplayNames[set.color]} wildcard`;
  if (card.type === CardType.ACTION) return (card as ActionCard).actionType === ActionType.HOTEL ? 'a hotel' : 'a house';
  return 'a card';
}

/** Words for one play in the This turn panel, worked out when it is sent. */
export function playLabel(
  card: AnyCard,
  data: Omit<PlayCardData, 'cardId'>,
  ctx: { players: Player[]; mySets: PropertySet[]; doubleRent: boolean },
): { title: string; sub: string } {
  const nameOf = (id?: string) => ctx.players.find(p => p.id === id)?.name ?? 'someone';
  const theirSets = ctx.players.find(p => p.id === data.targetPlayerId)?.propertySets ?? [];

  if (data.playAsMoney) {
    const name = card.type === CardType.ACTION ? ACTION_NAMES[(card as ActionCard).actionType] : 'Rent';
    return { title: `${name} as ${money(card.value)}`, sub: 'to your bank' };
  }
  switch (card.type) {
    case CardType.MONEY:
      return { title: `${money(card.value)}`, sub: 'to your bank' };
    case CardType.PROPERTY:
      return { title: card.name, sub: `to your ${lower(card.color)} set` };
    case CardType.PROPERTY_WILDCARD:
      return { title: 'Wildcard', sub: data.propertyColor ? `to your ${lower(data.propertyColor)} set` : 'to your table' };
    case CardType.RENT: {
      const color = data.rentColor;
      const best = ctx.mySets.filter(s => s.color === color).reduce((m, s) => Math.max(m, s.rentValue), 0);
      const amount = best * (ctx.doubleRent ? 2 : 1);
      const who = card.rentType === RentType.WILD && data.targetPlayerId ? nameOf(data.targetPlayerId) : 'everyone';
      return { title: `Rent · ${color ? lower(color) : ''}`, sub: `${money(amount)} from ${who}` };
    }
    case CardType.ACTION:
      switch (card.actionType) {
        case ActionType.SLY_DEAL:
          return { title: `Sly Deal → ${cardName(findOnTable(theirSets, data.targetCardId))}`, sub: `from ${nameOf(data.targetPlayerId)}` };
        case ActionType.FORCE_DEAL:
          return {
            title: `Forced Deal → ${cardName(findOnTable(theirSets, data.targetCardId))}`,
            sub: `for your ${cardName(findOnTable(ctx.mySets, data.myCardId))} · ${nameOf(data.targetPlayerId)}`,
          };
        case ActionType.DEAL_BREAKER: {
          const set = theirSets.find(s => s.id === data.propertySetId);
          return { title: `Deal Breaker → ${set ? lower(set.color) : 'full'} set`, sub: `from ${nameOf(data.targetPlayerId)}` };
        }
        case ActionType.DEBT_COLLECTOR:
          return { title: 'Debt Collector', sub: `${money(5)} from ${nameOf(data.targetPlayerId)}` };
        case ActionType.ITS_MY_BIRTHDAY:
          return { title: "It's My Birthday", sub: `${money(2)} from everyone` };
        case ActionType.PASS_GO:
          return { title: 'Pass Go', sub: 'drew 2 cards' };
        case ActionType.DOUBLE_THE_RENT:
          return { title: 'Double The Rent', sub: 'your next rent is doubled' };
        case ActionType.HOUSE:
        case ActionType.HOTEL: {
          const set = ctx.mySets.find(s => s.id === data.propertySetId);
          return { title: ACTION_NAMES[card.actionType], sub: set ? `on your ${lower(set.color)} set` : 'on a full set' };
        }
        default:
          return { title: ACTION_NAMES[card.actionType], sub: '' };
      }
  }
}

/** A stand-in for the card behind a pending action, for the Just Say No scene. */
export function cardForAction(cardName: string): AnyCard {
  const byName = Object.entries(ACTION_NAMES).find(([, n]) => n === cardName || (cardName === 'Force Deal' && n === 'Forced Deal'));
  if (byName) {
    return { id: 'incoming', type: CardType.ACTION, value: 0, actionType: byName[0] as ActionType, description: '' };
  }
  return { id: 'incoming', type: CardType.RENT, value: 1, rentType: RentType.WILD };
}
