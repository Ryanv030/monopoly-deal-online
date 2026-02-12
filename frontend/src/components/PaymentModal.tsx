import { useState, useMemo } from 'react';
import Card from './Card';
import type { AnyCard, PaymentActionRequest, Player } from '../../../shared/types';
import { CardType } from '../../../shared/types';

interface PaymentModalProps {
  payment: PaymentActionRequest;
  players: Player[];
  myBank: AnyCard[];
  myProperties: import('../../../shared/types').PropertySet[];
  onPay: (cardIds: string[]) => void;
}

export default function PaymentModal({ payment, players, myBank, myProperties, onPay }: PaymentModalProps) {
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);

  const creditor = players.find(p => p.id === payment.fromPlayerId);
  const creditorName = creditor?.name || 'Unknown';

  // Collect all payable cards (bank + property cards that aren't $0 wildcards)
  const payableCards = useMemo(() => {
    const cards: { card: AnyCard; source: 'bank' | 'property' }[] = [];

    for (const card of myBank) {
      cards.push({ card, source: 'bank' });
    }

    for (const set of myProperties) {
      for (const prop of set.properties) {
        // Skip $0 wildcards — can't use for payment per rules
        if (prop.type === CardType.PROPERTY_WILDCARD && prop.value === 0) continue;
        cards.push({ card: prop, source: 'property' });
      }
    }

    return cards;
  }, [myBank, myProperties]);

  const selectedTotal = useMemo(() => {
    return payableCards
      .filter(({ card }) => selectedCardIds.includes(card.id))
      .reduce((sum, { card }) => sum + card.value, 0);
  }, [selectedCardIds, payableCards]);

  const hasNoAssets = payableCards.length === 0;
  const canPay = selectedTotal >= payment.amount || hasNoAssets;

  const toggleCard = (cardId: string) => {
    setSelectedCardIds(prev =>
      prev.includes(cardId)
        ? prev.filter(id => id !== cardId)
        : [...prev, cardId]
    );
  };

  const handlePay = () => {
    onPay(selectedCardIds);
  };

  const handleBankruptcy = () => {
    onPay([]);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="game-panel max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h3 className="text-retro-cream font-display text-lg font-bold mb-1">
          You owe ${payment.amount}M to {creditorName}
        </h3>
        {payment.rentColor && (
          <p className="text-retro-parchment/60 text-sm font-body mb-3">
            {payment.rentColor} rent
          </p>
        )}

        {hasNoAssets ? (
          <div className="mb-4">
            <p className="text-retro-parchment/70 text-sm font-body">
              You have no assets on the table. You owe nothing.
            </p>
          </div>
        ) : (
          <>
            {/* Selected total */}
            <div className="mb-4 flex items-center gap-3">
              <span className="text-retro-parchment/70 text-sm font-body">Selected:</span>
              <span className={`font-display font-bold text-lg ${
                selectedTotal >= payment.amount ? 'text-retro-green' : 'text-retro-burgundy'
              }`}>
                ${selectedTotal}M / ${payment.amount}M
              </span>
            </div>

            {selectedTotal > payment.amount && (
              <p className="text-retro-burgundy/80 text-xs font-body mb-3">
                No change given - overpayment goes to creditor.
              </p>
            )}

            {/* Bank cards */}
            {myBank.length > 0 && (
              <div className="mb-4">
                <p className="text-retro-parchment/70 text-sm font-body mb-2">Bank:</p>
                <div className="flex flex-wrap gap-2">
                  {myBank.map(card => (
                    <div
                      key={card.id}
                      onClick={() => toggleCard(card.id)}
                      className="cursor-pointer"
                    >
                      <Card
                        card={card}
                        size="tiny"
                        selected={selectedCardIds.includes(card.id)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Property cards */}
            {myProperties.some(s => s.properties.some(p => !(p.type === CardType.PROPERTY_WILDCARD && p.value === 0))) && (
              <div className="mb-4">
                <p className="text-retro-parchment/70 text-sm font-body mb-2">Properties:</p>
                <div className="flex flex-wrap gap-2">
                  {myProperties.flatMap(set =>
                    set.properties
                      .filter(p => !(p.type === CardType.PROPERTY_WILDCARD && p.value === 0))
                      .map(prop => (
                        <div
                          key={prop.id}
                          onClick={() => toggleCard(prop.id)}
                          className="cursor-pointer"
                        >
                          <Card
                            card={prop}
                            size="tiny"
                            selected={selectedCardIds.includes(prop.id)}
                          />
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 justify-end">
          {!hasNoAssets && payableCards.length > 0 && (
            <button
              onClick={handleBankruptcy}
              className="btn-retro px-4 py-2 bg-retro-walnut/50 text-retro-parchment/70"
            >
              I Can't Pay
            </button>
          )}
          <button
            onClick={hasNoAssets ? handleBankruptcy : handlePay}
            disabled={!canPay}
            className="btn-retro btn-retro-gold px-5 py-2"
          >
            {hasNoAssets ? 'OK' : `Pay $${selectedTotal}M`}
          </button>
        </div>
      </div>
    </div>
  );
}
