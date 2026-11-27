import { useState, useMemo } from 'react';
import Card from './Card';
import type { AnyCard, PendingAction, Player, PropertySet } from '../../../shared/types';
import { CardType } from '../../../shared/types';
import { buildingCards } from '../../../shared/cards';
import { colorDisplayNames, colorToBg } from '../utils/colors';

interface PaymentModalProps {
  payment: PendingAction;
  players: Player[];
  myBank: AnyCard[];
  myProperties: PropertySet[];
  canJustSayNo: boolean;
  onPay: (cardIds: string[]) => void;
  onJustSayNo: () => void;
}

export default function PaymentModal({
  payment,
  players,
  myBank,
  myProperties,
  canJustSayNo,
  onPay,
  onJustSayNo,
}: PaymentModalProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  const amount = payment.amount ?? 0;
  const creditor = players.find(p => p.id === payment.fromPlayerId);
  const creditorName = creditor?.name || 'Unknown';

  // Collect all payable cards: the bank, property cards that aren't $0
  // wildcards, and any houses and hotels on the table
  const payableCards = useMemo(() => {
    const cards: { card: AnyCard; source: 'bank' | 'property' | 'building' }[] = [];

    for (const card of myBank) {
      cards.push({ card, source: 'bank' });
    }

    for (const set of myProperties) {
      for (const prop of set.properties) {
        // Skip $0 wildcards — can't use for payment per rules
        if (prop.type === CardType.PROPERTY_WILDCARD && prop.value === 0) continue;
        cards.push({ card: prop, source: 'property' });
      }
      for (const building of buildingCards(set)) {
        cards.push({ card: building, source: 'building' });
      }
    }

    return cards;
  }, [myBank, myProperties]);

  const payableTotal = useMemo(
    () => payableCards.reduce((sum, { card }) => sum + card.value, 0),
    [payableCards]
  );

  const selectedTotal = useMemo(() => {
    return payableCards
      .filter(({ card }) => selectedCardIds.includes(card.id))
      .reduce((sum, { card }) => sum + card.value, 0);
  }, [selectedCardIds, payableCards]);

  const hasNoAssets = payableCards.length === 0;
  // If everything on the table is worth no more than the debt, it all goes
  const mustPayEverything = !hasNoAssets && payableTotal <= amount;
  const canPay = selectedTotal >= amount;

  const toggleCard = (cardId: string) => {
    setSelectedCardIds(prev =>
      prev.includes(cardId)
        ? prev.filter(id => id !== cardId)
        : [...prev, cardId]
    );
  };

  const progress = amount > 0 ? Math.min(1, selectedTotal / amount) : 1;
  // A wildcard on the table shows the colour it is being used as
  const wildColor = (card: AnyCard) => card.type === CardType.PROPERTY_WILDCARD
    ? myProperties.find(s => s.properties.some(p => p.id === card.id))?.color
    : undefined;
  const pickable = (card: AnyCard) => (
    <Card
      key={card.id}
      card={card}
      size="tiny"
      activeColor={wildColor(card)}
      selected={selectedCardIds.includes(card.id)}
      onClick={() => toggleCard(card.id)}
    />
  );
  const section = (title: string, children: React.ReactNode, note?: string) => (
    <div className="mb-4">
      <p className="modal-label">{title}</p>
      {note && <p className="text-retro-parchment/75 text-xs font-body -mt-1 mb-2">{note}</p>}
      {children}
    </div>
  );
  // Property cards grouped by the set they sit in, so breaking a complete set is visible
  const propertyGroups = myProperties
    .map(set => ({
      set,
      cards: set.properties.filter(p => !(p.type === CardType.PROPERTY_WILDCARD && p.value === 0)),
    }))
    .filter(g => g.cards.length > 0);

  return (
    <div className="modal-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-title"
        className="game-panel modal-panel max-w-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <p className="modal-eyebrow">
            {payment.cardName}
            {payment.rentColor && ` (${colorDisplayNames[payment.rentColor]})`}
          </p>
          <h3 id="payment-title" className="text-retro-cream font-display text-2xl font-bold">
            You owe ${amount}M to {creditorName}
          </h3>
          {!hasNoAssets && !mustPayEverything && (
            <div className="mt-3">
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <span className="text-retro-parchment/85 text-sm font-body">Selected:</span>
                <span className={`font-display font-bold text-lg tabular-nums ${
                  canPay ? 'text-retro-money' : 'text-retro-gold-text'
                }`}>
                  ${selectedTotal}M / ${amount}M
                </span>
              </div>
              <div className="h-2 rounded-full bg-retro-walnut/80 overflow-hidden" aria-hidden="true">
                <div
                  className={`h-full rounded-full transition-all ${canPay ? 'bg-retro-money' : 'bg-retro-gold-bright'}`}
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              {selectedTotal > amount && (
                <p className="text-retro-gold-text text-xs font-body mt-1.5">
                  No change given - overpayment goes to {creditorName}.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="modal-body">
          {hasNoAssets ? (
            <p className="text-retro-parchment/90 text-[15px] font-body">
              You have nothing on the table to pay with, so you owe nothing.
            </p>
          ) : mustPayEverything ? (
            <div>
              <p className="text-retro-parchment/90 text-[15px] font-body mb-3">
                Everything you have on the table is worth ${payableTotal}M, so all of it goes to {creditorName}.
              </p>
              <div className="flex flex-wrap gap-2">
                {payableCards.map(({ card }) => (
                  <Card key={card.id} card={card} size="tiny" activeColor={wildColor(card)} />
                ))}
              </div>
            </div>
          ) : (
            <>
              <p className="text-retro-parchment/80 text-sm font-body mb-3">
                Pick cards from your table worth at least ${amount}M.
              </p>

              {/* Bank cards */}
              {myBank.length > 0 && section('Bank:', (
                <div className="flex flex-wrap gap-2 pt-2">
                  {myBank.map(pickable)}
                </div>
              ))}

              {/* Property cards */}
              {payableCards.some(({ source }) => source === 'property') && section('Properties:', (
                <div className="flex flex-wrap gap-x-4 gap-y-3">
                  {propertyGroups.map(({ set, cards }) => (
                    <div key={set.id}>
                      <div className="flex items-center gap-1.5 mb-1 text-xs">
                        <span className={`w-3 h-3 rounded ring-1 ring-retro-cream/40 ${colorToBg[set.color]}`} />
                        <span className="text-retro-cream font-display font-semibold">{colorDisplayNames[set.color]}</span>
                        {set.isComplete && (
                          <span className="text-retro-warm-black bg-retro-gold-bright px-1 rounded text-[10px] font-bold">COMPLETE</span>
                        )}
                      </div>
                      <div className="flex gap-1.5 pt-2">
                        {cards.map(pickable)}
                      </div>
                    </div>
                  ))}
                </div>
              ), 'Giving away a card from a complete set breaks the set.')}

              {/* Houses and hotels */}
              {payableCards.some(({ source }) => source === 'building') && section('Houses and hotels:', (
                <div className="flex flex-wrap gap-2 pt-2">
                  {payableCards
                    .filter(({ source }) => source === 'building')
                    .map(({ card }) => pickable(card))}
                </div>
              ))}
            </>
          )}
        </div>

        {/* Action buttons */}
        <div className="modal-footer">
          {canJustSayNo && !hasNoAssets && (
            <button onClick={onJustSayNo} className="btn-retro btn-retro-primary px-4 py-2 mr-auto">
              Just Say No
            </button>
          )}
          <span className="ml-auto" />
          {hasNoAssets ? (
            <button onClick={() => onPay([])} className="btn-retro btn-retro-gold px-5 py-2">
              OK
            </button>
          ) : mustPayEverything ? (
            <button
              onClick={() => onPay(payableCards.map(({ card }) => card.id))}
              className="btn-retro btn-retro-gold px-5 py-2"
            >
              Pay ${payableTotal}M
            </button>
          ) : (
            <button
              onClick={() => onPay(selectedCardIds)}
              disabled={!canPay}
              className="btn-retro btn-retro-gold px-5 py-2"
            >
              Pay ${selectedTotal}M
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
