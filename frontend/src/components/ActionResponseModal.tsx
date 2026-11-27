import type { ActionResponse, AnyCard, PendingAction, Player, PropertySet } from '../../../shared/types';
import { buildingCards } from '../../../shared/cards';
import Card from './Card';

interface ActionResponseModalProps {
  action: PendingAction;
  players: Player[];
  myPlayerId: string;
  canJustSayNo: boolean;
  onRespond: (response: ActionResponse) => void;
}

/** Finds a card on a player's table, with the set it sits in. */
function findOnTable(sets: PropertySet[] | undefined, cardId: string | undefined) {
  if (!sets || !cardId) return null;
  for (const set of sets) {
    const card = [...set.properties, ...buildingCards(set)].find(c => c.id === cardId);
    if (card) return { card: card as AnyCard, set };
  }
  return null;
}

/**
 * Shown to the player who has to answer an action: the target of a steal, or
 * the player whose action was just blocked by a Just Say No.
 */
export default function ActionResponseModal({
  action,
  players,
  myPlayerId,
  canJustSayNo,
  onRespond,
}: ActionResponseModalProps) {
  const nameOf = (id: string) => players.find(p => p.id === id)?.name || 'Someone';
  const iAmTarget = action.targetPlayerId === myPlayerId;

  const what = action.type === 'payment'
    ? `${action.cardName} for $${action.amount ?? 0}M`
    : action.cardName;

  // What is at stake, drawn as the real cards
  const mySets = players.find(p => p.id === myPlayerId)?.propertySets;
  const theirSets = players.find(p => p.id === action.fromPlayerId)?.propertySets;
  const lostSet = iAmTarget && action.type === 'deal-breaker' ? mySets?.find(s => s.id === action.setId) : undefined;
  const lostCard = iAmTarget && action.type !== 'deal-breaker' ? findOnTable(mySets, action.targetCardId) : null;
  const givenCard = iAmTarget && action.type === 'force-deal' ? findOnTable(theirSets, action.myCardId) : null;
  const atStake: { title: string; cards: AnyCard[]; set?: PropertySet }[] = [];
  if (lostSet) atStake.push({ title: 'You would lose', cards: [...lostSet.properties, ...buildingCards(lostSet)], set: lostSet });
  if (lostCard) atStake.push({ title: 'You would lose', cards: [lostCard.card], set: lostCard.set });
  if (givenCard) atStake.push({ title: 'You would get', cards: [givenCard.card], set: givenCard.set });

  return (
    <div className="modal-backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="response-title" className="game-panel modal-panel max-w-lg">
        <div className="modal-header">
          <p className="modal-eyebrow">{iAmTarget ? 'Your answer is needed' : 'Blocked'}</p>
          {iAmTarget ? (
            <h3 id="response-title" className="text-retro-cream font-display text-2xl font-bold">
              {nameOf(action.fromPlayerId)} played {action.cardName} on you
            </h3>
          ) : (
            <h3 id="response-title" className="text-retro-cream font-display text-2xl font-bold">
              {nameOf(action.targetPlayerId)} played Just Say No
            </h3>
          )}
        </div>

        <div className="modal-body">
          {iAmTarget ? (
            <p className="text-retro-parchment/90 text-[15px] font-body">
              {action.detail ? `They want ${action.detail}.` : 'Allow it, or block it with Just Say No.'}
            </p>
          ) : (
            <p className="text-retro-parchment/90 text-[15px] font-body">
              Your {what} is blocked.
              {canJustSayNo && ' You can play your own Just Say No to push it through.'}
            </p>
          )}

          {atStake.length > 0 && (
            <div className="flex flex-wrap gap-x-6 gap-y-3 mt-4">
              {atStake.map(group => (
                <div key={group.title}>
                  <p className="modal-label">{group.title}</p>
                  <div className="flex gap-1.5">
                    {group.cards.map(c => (
                      <Card
                        key={c.id}
                        card={c}
                        size="small"
                        activeColor={c.type === 'PROPERTY_WILDCARD' ? group.set?.color : undefined}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {iAmTarget && canJustSayNo && (
            <p className="text-retro-parchment/75 text-sm font-body mt-4">
              You hold a Just Say No. Playing it cancels this and does not use one of your plays.
            </p>
          )}
        </div>

        <div className="modal-footer justify-end">
          <button
            onClick={() => onRespond('accept')}
            className="btn-retro btn-retro-ghost px-4 py-2"
          >
            {iAmTarget ? 'Allow it' : 'Let it go'}
          </button>
          {canJustSayNo && (
            <button
              onClick={() => onRespond('just-say-no')}
              className="btn-retro btn-retro-primary px-5 py-2"
            >
              Just Say No
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
