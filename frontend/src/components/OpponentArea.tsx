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
    <div className={`game-panel !p-3 self-start ${opponent.isCurrentPlayer ? 'turn-glow' : ''} ${
      opponent.connected ? '' : 'opacity-80'
    }`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              opponent.connected ? 'bg-retro-money shadow-glow-green' : 'bg-retro-warm-gray ring-1 ring-retro-parchment/40'
            }`}
            title={opponent.connected ? 'Connected' : 'Disconnected'}
          />
          <span className="font-display text-retro-cream font-semibold text-lg truncate">{opponent.name}</span>
          {!opponent.connected && (
            <span className="text-retro-parchment/85 text-[11px] font-body bg-retro-warm-gray/50 px-1.5 py-0.5 rounded shrink-0">
              Disconnected
            </span>
          )}
        </div>
        {opponent.isCurrentPlayer && (
          <span className="bg-retro-gold-bright text-retro-warm-black text-xs px-2 py-0.5 rounded-full font-display font-bold shrink-0">
            Playing
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5 text-center mb-3">
        <div className="bg-retro-walnut/45 rounded-md px-1 py-1.5">
          <div className="text-retro-parchment/75 font-display text-[10px] uppercase tracking-wide">Hand</div>
          <div className="text-retro-cream font-bold tabular-nums">{opponent.handCount}</div>
        </div>
        <div className="bg-retro-walnut/45 rounded-md px-1 py-1.5">
          <div className="text-retro-parchment/75 font-display text-[10px] uppercase tracking-wide">Bank</div>
          <div className="text-retro-money font-bold tabular-nums">${opponent.bankValue}M</div>
        </div>
        <div className={`rounded-md px-1 py-1.5 ${completeSets >= 2 ? 'bg-retro-gold/20 ring-1 ring-retro-gold/60' : 'bg-retro-walnut/45'}`}>
          <div className="text-retro-parchment/75 font-display text-[10px] uppercase tracking-wide">Sets</div>
          <div className={`font-bold tabular-nums ${completeSets >= 2 ? 'text-retro-gold-text' : 'text-retro-cream'}`}>
            {completeSets}/3
          </div>
        </div>
      </div>

      {opponent.propertySets.length > 0 ? (
        <div className="grid grid-cols-2 gap-2">
          {opponent.propertySets.map(set => (
            <PropertySetComponent
              key={set.id}
              propertySet={set}
              isMyArea={false}
            />
          ))}
        </div>
      ) : (
        <p className="text-retro-parchment/60 text-sm italic font-body text-center py-2">No properties yet</p>
      )}
    </div>
  );
}
