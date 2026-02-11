import type { Player } from '../../../shared/types';
import PropertySetComponent from './PropertySet';
import { trackRenderCount } from '../utils/perfLogger';

interface OpponentAreaProps {
  opponent: Player;
}

export default function OpponentArea({ opponent }: OpponentAreaProps) {
  trackRenderCount(`OpponentArea-${opponent.name}`);
  const completeSets = opponent.propertySets.filter(s => s.isComplete).length;

  return (
    <div className={`game-panel ${opponent.isCurrentPlayer ? 'ring-2 ring-retro-gold/50 animate-turn-pulse' : ''}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className={`w-2.5 h-2.5 rounded-full ${
            opponent.connected ? 'bg-retro-forest shadow-glow-green' : 'bg-retro-warm-gray'
          }`} />
          <span className="font-display text-retro-cream font-semibold">{opponent.name}</span>
        </div>
        {opponent.isCurrentPlayer && (
          <span className="bg-retro-gold text-retro-warm-black text-xs px-2 py-1 rounded-full font-display font-bold animate-pulse">
            Playing
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-center mb-3">
        <div className="bg-retro-walnut/30 rounded-lg p-2">
          <div className="text-retro-parchment/60 font-display text-[10px] uppercase tracking-wide">Hand</div>
          <div className="text-retro-cream font-bold">{opponent.handCount}</div>
        </div>
        <div className="bg-retro-walnut/30 rounded-lg p-2">
          <div className="text-retro-parchment/60 font-display text-[10px] uppercase tracking-wide">Bank</div>
          <div className="text-retro-forest-light font-bold">${opponent.bankValue}M</div>
        </div>
        <div className="bg-retro-walnut/30 rounded-lg p-2">
          <div className="text-retro-parchment/60 font-display text-[10px] uppercase tracking-wide">Sets</div>
          <div className={`font-bold ${completeSets >= 3 ? 'text-retro-gold' : 'text-retro-cream'}`}>
            {completeSets}/3
          </div>
        </div>
      </div>

      {opponent.propertySets.length > 0 && (
        <div>
          <div className="text-retro-parchment/60 font-display text-xs mb-2 uppercase tracking-wide">Properties</div>
          <div className="space-y-2">
            {opponent.propertySets.map(set => (
              <PropertySetComponent
                key={set.id}
                propertySet={set}
                isMyArea={false}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
