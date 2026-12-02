import { useState } from 'react';
import type { ActionResponse, AnyCard, PendingAction, Player, PropertySet } from '../../../shared/types';
import { buildingCards, PROPERTY_SET_SIZES } from '../../../shared/cards';
import { colorName } from '../../../shared/edition';
import Card from './Card';
import { getEdition, money } from '../utils/edition';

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

/** "Pink set (2 of 3)" */
function setSummary(set: PropertySet) {
  const size = PROPERTY_SET_SIZES[set.color] || set.maxSize;
  return `${colorName(set.color, getEdition())} set (${set.properties.length} of ${size})`;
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
    ? `${action.cardName} for ${money(action.amount ?? 0)}`
    : action.cardName;

  // What is at stake, drawn as the real cards
  const mySets = players.find(p => p.id === myPlayerId)?.propertySets;
  const theirSets = players.find(p => p.id === action.fromPlayerId)?.propertySets;
  const lostSet = iAmTarget && action.type === 'deal-breaker' ? mySets?.find(s => s.id === action.setId) : undefined;
  const lostCard = iAmTarget && action.type !== 'deal-breaker' ? findOnTable(mySets, action.targetCardId) : null;
  const givenCard = iAmTarget && action.type === 'force-deal' ? findOnTable(theirSets, action.myCardId) : null;
  const atStake: { title: string; cards: AnyCard[]; set?: PropertySet; takenId?: string }[] = [];
  if (lostSet) atStake.push({ title: 'You would lose', cards: [...lostSet.properties, ...buildingCards(lostSet)], set: lostSet });
  // The whole set the card is taken from, so the cost of losing it is clear
  if (lostCard) {
    atStake.push({
      title: `Your ${setSummary(lostCard.set)}`,
      cards: [...lostCard.set.properties, ...buildingCards(lostCard.set)],
      set: lostCard.set,
      takenId: lostCard.card.id,
    });
  }
  if (givenCard) atStake.push({ title: 'You would get', cards: [givenCard.card], set: givenCard.set });

  // Tucks the dialog away so the whole table can be checked before answering
  const [peeking, setPeeking] = useState(false);
  const title = iAmTarget
    ? `${nameOf(action.fromPlayerId)} played ${action.cardName} on you`
    : `${nameOf(action.targetPlayerId)} played Just Say No`;

  if (peeking) {
    return (
      <div role="status" className="ui-pane ui-peek-bar">
        <span>{title}</span>
        <button type="button" onClick={() => setPeeking(false)} className="ui-btn ui-btn-primary">
          Back to answer
        </button>
      </div>
    );
  }

  return (
    <div className="ui-backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="response-title" className="ui-dialog ui-pane max-w-lg">
        <p className="ui-eyebrow">{iAmTarget ? 'Your answer is needed' : 'Blocked'}</p>
        <h3 id="response-title">{title}</h3>
        {iAmTarget ? (
          <p>{action.detail ? `They want ${action.detail}.` : 'Allow it, or block it with Just Say No.'}</p>
        ) : (
          <p>
            Your {what} is blocked.
            {canJustSayNo && ' You can play your own Just Say No to push it through.'}
          </p>
        )}

        {atStake.length > 0 && (
          <div className="flex flex-wrap gap-x-6 gap-y-3 mt-1">
            {atStake.map(group => (
              <div key={group.title}>
                <p className="ui-label">{group.title}</p>
                <div className="flex gap-1.5">
                  {group.cards.map(c => (
                    <div
                      key={c.id}
                      className={group.takenId ? (c.id === group.takenId ? 'ui-taken' : 'ui-kept') : undefined}
                    >
                      <Card
                        card={c}
                        size="small"
                        activeColor={c.type === 'PROPERTY_WILDCARD' ? group.set?.color : undefined}
                      />
                      {c.id === group.takenId && <span className="ui-taken-tag">Taken</span>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {iAmTarget && canJustSayNo && (
          <p className="mt-4 text-[13px]">You hold a Just Say No. Playing it cancels this and does not use one of your plays.</p>
        )}

        <div className="ui-dialog-foot">
          <button type="button" onClick={() => setPeeking(true)} className="ui-btn ui-btn-secondary mr-auto">
            See the table
          </button>
          <button type="button" onClick={() => onRespond('accept')} className="ui-btn ui-btn-secondary">
            {iAmTarget ? 'Allow it' : 'Let it go'}
          </button>
          {canJustSayNo && (
            <button type="button" onClick={() => onRespond('just-say-no')} className="ui-btn ui-btn-danger">
              Just Say No
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
