import { useState } from 'react';
import type { Player, AnyCard, PropertyColor } from '../../../shared/types';
import { CardType, ActionType, RentType } from '../../../shared/types';

interface TargetSelectionModalProps {
  card: AnyCard;
  opponents: Player[];
  onConfirm: (data: { targetPlayerId?: string; rentColor?: PropertyColor }) => void;
  onCancel: () => void;
}

const colorDisplayNames: Record<string, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Light Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  RAILROAD: 'Railroad',
  UTILITY: 'Utility',
};

export default function TargetSelectionModal({ card, opponents, onConfirm, onCancel }: TargetSelectionModalProps) {
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<PropertyColor | null>(null);

  const isRentCard = card.type === CardType.RENT;
  const isWildRent = isRentCard && (card as any).rentType === RentType.WILD;
  const rentColors = isRentCard ? (card as any).colors as PropertyColor[] | undefined : undefined;
  const needsTarget = isWildRent ||
    (card.type === CardType.ACTION && (
      (card as any).actionType === ActionType.SLY_DEAL ||
      (card as any).actionType === ActionType.FORCE_DEAL ||
      (card as any).actionType === ActionType.DEAL_BREAKER ||
      (card as any).actionType === ActionType.DEBT_COLLECTOR
    ));
  const needsColor = isRentCard;

  const canConfirm = (!needsTarget || selectedTarget) && (!needsColor || selectedColor);

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm({
      targetPlayerId: selectedTarget || undefined,
      rentColor: selectedColor || undefined,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onCancel}>
      <div className="game-panel max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-retro-cream font-display text-lg font-bold mb-4">
          {isRentCard ? 'Collect Rent' : 'Choose Target'}
        </h3>

        {/* Color selection for rent cards */}
        {needsColor && (
          <div className="mb-4">
            <p className="text-retro-parchment/70 text-sm font-body mb-2">Select rent color:</p>
            <div className="flex flex-wrap gap-2">
              {(isWildRent ? Object.keys(colorDisplayNames) : (rentColors || [])).map((color) => (
                <button
                  key={color}
                  onClick={() => setSelectedColor(color as PropertyColor)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${
                    selectedColor === color
                      ? 'ring-2 ring-retro-gold bg-retro-gold/20 text-retro-cream'
                      : 'bg-retro-walnut/30 text-retro-parchment/70 hover:bg-retro-walnut/50'
                  }`}
                >
                  {colorDisplayNames[color] || color}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Target player selection */}
        {needsTarget && (
          <div className="mb-4">
            <p className="text-retro-parchment/70 text-sm font-body mb-2">Select target player:</p>
            <div className="space-y-2">
              {opponents.map(opponent => (
                <button
                  key={opponent.id}
                  onClick={() => setSelectedTarget(opponent.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg transition-all ${
                    selectedTarget === opponent.id
                      ? 'ring-2 ring-retro-gold bg-retro-gold/20'
                      : 'bg-retro-walnut/30 hover:bg-retro-walnut/50'
                  }`}
                >
                  <span className="text-retro-cream font-display font-semibold">{opponent.name}</span>
                  <span className="text-retro-parchment/60 text-sm ml-2">
                    (Bank: ${opponent.bankValue}M, Sets: {opponent.propertySets.filter(s => s.isComplete).length}/3)
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="btn-retro px-4 py-2 bg-retro-walnut/50 text-retro-parchment/70">
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="btn-retro btn-retro-gold px-5 py-2"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
