import type { PropertySet, AnyCard } from '../../../shared/types';
import { useGameStore } from '../store/gameStore';
import PropertySetComponent from './PropertySet';
import DropZone from './DropZone';
import { canDropOnProperties } from '../dnd/dropValidation';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerPropertiesProps {
  properties: PropertySet[];
  isMyArea: boolean;
}

export default function PlayerProperties({ properties, isMyArea }: PlayerPropertiesProps) {
  trackRenderCount('PlayerProperties');
  const { playCard, isMyTurn, gameState } = useGameStore();
  const completeSets = properties.filter(s => s.isComplete).length;
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyArea && isMyTurn && hasDrawnCards && (gameState?.actionsLeft || 0) > 0;

  const handleDrop = (card: AnyCard) => {
    if (!canPlay) return;
    playCard({ cardId: card.id });
  };

  const content = (
    <div className="bg-retro-walnut/30 rounded-xl p-4 border border-retro-gold-dark/20">
      <h3 className="text-retro-cream font-display font-semibold mb-3 flex items-center gap-2">
        Properties
        <span className={`text-sm px-2 py-0.5 rounded-full font-bold ${
          completeSets >= 3
            ? 'bg-retro-gold/20 text-retro-gold'
            : 'bg-retro-walnut/50 text-retro-parchment/60'
        }`}>
          {completeSets}/3 complete
        </span>
      </h3>
      <div className="flex flex-wrap gap-3">
        {properties.map(set => (
          <PropertySetComponent
            key={set.id}
            propertySet={set}
            isMyArea={isMyArea}
          />
        ))}
      </div>
      {properties.length === 0 && (
        <p className="text-retro-parchment/50 text-sm italic font-body">No properties yet</p>
      )}
    </div>
  );

  if (!isMyArea) return content;

  return (
    <DropZone
      onDrop={handleDrop}
      canDrop={(card) => canPlay && canDropOnProperties(card)}
      label="Play Property"
    >
      {content}
    </DropZone>
  );
}
