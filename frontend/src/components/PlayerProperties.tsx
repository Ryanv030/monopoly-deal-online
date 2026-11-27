import type { PropertySet, PropertyWildcard, AnyCard } from '../../../shared/types';
import { CardType } from '../../../shared/types';
import { useGameStore } from '../store/gameStore';
import PropertySetComponent from './PropertySet';
import DropZone from './DropZone';
import { canDropOnProperties } from '../dnd/dropValidation';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerPropertiesProps {
  properties: PropertySet[];
  isMyArea: boolean;
  /** Plays a card dropped here, asking for a color first if it is a wildcard. */
  onPlayCard?: (card: AnyCard) => void;
  /** Called when the player clicks one of their own wildcards on the table. */
  onWildcardClick?: (card: PropertyWildcard, set: PropertySet) => void;
}

export default function PlayerProperties({
  properties,
  isMyArea,
  onPlayCard,
  onWildcardClick,
}: PlayerPropertiesProps) {
  trackRenderCount('PlayerProperties');
  const { isMyTurn, gameState, discarding } = useGameStore();
  const completeSets = properties.filter(s => s.isComplete).length;
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyArea && isMyTurn && hasDrawnCards && !discarding && (gameState?.actionsLeft || 0) > 0;
  const canMoveWildcards = isMyArea && isMyTurn && !gameState?.winnerId && !!onWildcardClick;
  const hasWildcard = properties.some(s =>
    s.properties.some(p => p.type === CardType.PROPERTY_WILDCARD)
  );

  const handleDrop = (card: AnyCard) => {
    if (!canPlay) return;
    onPlayCard?.(card);
  };

  const content = (
    <div className="bg-retro-walnut/30 rounded-xl p-4 border border-retro-gold-dark/30 h-full">
      <h3 className="text-retro-cream font-display font-semibold mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        Properties
        <span className={`text-sm px-2 py-0.5 rounded-full font-bold ${
          completeSets >= 2
            ? 'bg-retro-gold-bright text-retro-warm-black'
            : 'bg-retro-walnut/60 text-retro-parchment/85'
        }`}>
          {completeSets}/3 complete
        </span>
        {canMoveWildcards && hasWildcard && (
          <span className="text-retro-parchment/75 text-xs font-body font-normal">
            Click a wildcard to move it to its other color
          </span>
        )}
      </h3>
      <div className="flex flex-wrap gap-3">
        {properties.map(set => (
          <PropertySetComponent
            key={set.id}
            propertySet={set}
            isMyArea={isMyArea}
            onWildcardClick={canMoveWildcards ? (card) => onWildcardClick?.(card, set) : undefined}
          />
        ))}
      </div>
      {properties.length === 0 && (
        <p className="text-retro-parchment/65 text-sm italic font-body">No properties yet. Drag a property card here to start a set.</p>
      )}
    </div>
  );

  if (!isMyArea) return content;

  return (
    <DropZone
      onDrop={handleDrop}
      canDrop={(card) => canPlay && canDropOnProperties(card)}
      label="Play Property"
      className="rounded-xl h-full"
    >
      {content}
    </DropZone>
  );
}
