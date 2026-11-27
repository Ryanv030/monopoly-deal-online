import type { PropertySet, PropertyWildcard } from '../../../shared/types';
import { CardType } from '../../../shared/types';
import Card from './Card';
import { colorDisplayNames, colorShortNames, colorToBg, colorToText } from '../utils/colors';

interface PropertySetComponentProps {
  propertySet: PropertySet;
  isMyArea: boolean;
  /** When set, wildcards in this set can be clicked (to move them to another color). */
  onWildcardClick?: (card: PropertyWildcard) => void;
}

/** One pip per card the set needs: filled for each card held. */
function ProgressPips({ set }: { set: PropertySet }) {
  const bg = colorToBg[set.color] || 'bg-gray-500';
  return (
    <span className="flex items-center gap-[3px]" aria-hidden="true">
      {Array.from({ length: set.maxSize }).map((_, i) => (
        <span
          key={i}
          className={`w-2 h-2 rounded-full ${
            i < set.properties.length ? `${bg} ring-1 ring-retro-cream/60` : 'border border-retro-parchment/45'
          }`}
        />
      ))}
    </span>
  );
}

export default function PropertySetComponent({ propertySet, isMyArea, onWildcardClick }: PropertySetComponentProps) {
  const displayName = colorDisplayNames[propertySet.color] || propertySet.color;
  const bgColor = colorToBg[propertySet.color] || 'bg-gray-500';
  const houseCounts = propertySet.isComplete;
  const hotelCounts = propertySet.isComplete && propertySet.hasHouse;

  if (!isMyArea) {
    // Opponents: a compact title-deed tile, readable even with four opponents
    const band = `${bgColor} ${colorToText[propertySet.color] || 'text-retro-cream'}`;
    return (
      <div
        className={`rounded-lg overflow-hidden bg-retro-parchment border-2 ${
          propertySet.isComplete
            ? 'border-retro-gold-bright shadow-glow-gold'
            : 'border-retro-warm-black/40'
        }`}
      >
        <div className={`${band} px-2 py-1 flex items-center justify-between gap-1 font-display text-[12px] font-bold`}>
          <span className="truncate">{displayName}</span>
          <span className="shrink-0 tabular-nums">
            {propertySet.isComplete && '★ '}{propertySet.properties.length}/{propertySet.maxSize}
          </span>
        </div>
        <ul className="px-2 pt-1 space-y-px text-[11px] leading-snug text-retro-warm-black">
          {propertySet.properties.map(prop => (
            <li key={prop.id} className="truncate flex items-center gap-1">
              {prop.type === CardType.PROPERTY_WILDCARD ? (
                <>
                  <span className="shrink-0 inline-flex w-2.5 h-2.5 rounded-sm overflow-hidden ring-1 ring-black/20">
                    {(prop as PropertyWildcard).colors.length > 2 ? (
                      <span className="rainbow-bar !h-full" />
                    ) : (
                      (prop as PropertyWildcard).colors.map(c => <span key={c} className={`flex-1 ${colorToBg[c]}`} />)
                    )}
                  </span>
                  <span className="italic truncate">
                    Wild{(prop as PropertyWildcard).colors.length > 2
                      ? ' (any)'
                      : ` (${(prop as PropertyWildcard).colors.map(c => colorShortNames[c]).join('/')})`}
                  </span>
                </>
              ) : (
                prop.name
              )}
            </li>
          ))}
        </ul>
        <div className="px-2 pt-0.5 pb-1.5 flex items-center justify-between gap-1 text-[11px]">
          <span className="font-bold text-retro-sepia">Rent ${propertySet.rentValue}M</span>
          <span className="flex gap-1 text-retro-warm-black">
            {propertySet.hasHouse && (
              <span className={houseCounts ? '' : 'opacity-50'} title={houseCounts ? 'House' : 'House (no rent)'}>🏠</span>
            )}
            {propertySet.hasHotel && (
              <span className={hotelCounts ? '' : 'opacity-50'} title={hotelCounts ? 'Hotel' : 'Hotel (no rent)'}>🏨</span>
            )}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={`
      p-3 rounded-xl border-2 transition-all
      ${propertySet.isComplete
        ? 'border-retro-gold-bright shadow-glow-gold bg-retro-gold/10'
        : 'border-retro-gold-dark/35 bg-retro-walnut/25'
      }
    `}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded ring-1 ring-retro-cream/40 ${bgColor}`} />
          <span className="text-retro-cream text-sm font-display font-semibold">
            {displayName}
          </span>
          <span className="text-retro-parchment/75 text-xs tabular-nums">
            ({propertySet.properties.length}/{propertySet.maxSize})
          </span>
          <ProgressPips set={propertySet} />
        </div>
        {propertySet.isComplete && (
          <span className="bg-retro-gold-bright text-retro-warm-black font-display text-[10px] font-bold tracking-wider px-1.5 py-0.5 rounded">
            ★ COMPLETE
          </span>
        )}
      </div>

      <div className="flex gap-1 mb-2">
        {propertySet.properties.map((prop) => (
          <Card
            key={prop.id}
            card={prop}
            size="small"
            activeColor={prop.type === CardType.PROPERTY_WILDCARD ? propertySet.color : undefined}
            onClick={
              onWildcardClick && prop.type === CardType.PROPERTY_WILDCARD
                ? () => onWildcardClick(prop as PropertyWildcard)
                : undefined
            }
          />
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-retro-parchment/80 text-xs font-medium">
          Rent <span className="text-retro-gold-text font-display font-bold text-sm">${propertySet.rentValue}M</span>
        </span>
        <div className="flex gap-1">
          {/* A building adds no rent while the set is incomplete, and a hotel needs a house */}
          {propertySet.hasHouse && (
            <span className={`bg-retro-forest text-retro-cream text-[11px] px-1.5 py-0.5 rounded flex items-center gap-1 border border-retro-cream/20 ${
              houseCounts ? '' : 'opacity-60'
            }`}>
              <span aria-hidden="true">🏠</span>House{!houseCounts && ' (no rent)'}
            </span>
          )}
          {propertySet.hasHotel && (
            <span className={`bg-retro-burgundy text-retro-cream text-[11px] px-1.5 py-0.5 rounded flex items-center gap-1 border border-retro-cream/20 ${
              hotelCounts ? '' : 'opacity-60'
            }`}>
              <span aria-hidden="true">🏨</span>Hotel{!hotelCounts && ' (no rent)'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
