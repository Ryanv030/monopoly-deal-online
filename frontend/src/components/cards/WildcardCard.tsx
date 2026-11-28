import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import { Band, Coin, Footer } from './shared/parts';
import { rentLadder } from './shared/cardMeta';
import { PropertyColor } from '../../../../shared/types';
import type { PropertyWildcard } from '../../../../shared/types';
import { PROPERTY_RENT_VALUES } from '../../../../shared/cards';
import { SET_COLORS, colorDisplayNames, colorShortNames, setInkVar, setVar } from '../../utils/colors';
import { money } from '../../utils/edition';

interface WildcardCardProps {
  card: PropertyWildcard;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
  /** The colour the card is being used as on the table, if it is in a set. */
  activeColor?: PropertyColor;
}

// Same white face as a property, but the band splits into its colours.
export default function WildcardCard({ card, onClick, selected, size = 'full', activeColor }: WildcardCardProps) {
  const isAny = card.colors.length > 2 || card.colors.includes(PropertyColor.WILD);
  // On the table, the colour in use comes first and gets the wider half with a tick.
  // Both halves keep their true colour: a faded half read as a different set.
  const colors = !isAny && activeColor && card.colors[1] === activeColor ? [card.colors[1], card.colors[0]] : card.colors.slice(0, 2);
  const dimmed = (c: PropertyColor) => !!activeColor && c !== activeColor;
  const inUse = (c: PropertyColor) => !!activeColor && c === activeColor;
  const grow = (c: PropertyColor) => (inUse(c) ? 1.6 : 1);
  const tick = (c: PropertyColor) => (inUse(c) ? '✓ ' : '');
  const label = isAny
    ? `Wild property, any colour${activeColor ? `, used as ${colorDisplayNames[activeColor]}` : ''}`
    : `Wild property, ${colors.map(c => colorDisplayNames[c]).join(' or ')}`;
  const common = { onClick, selected, size, label };

  if (size === 'tiny') {
    return (
      <CardBase {...common} compact>
        <div className="h-[24px] flex shrink-0">
          {(isAny ? SET_COLORS : colors).map(c => (
            <div key={c} className="min-w-0 flex items-center justify-center" style={{ flex: isAny ? 1 : grow(c), background: setVar(c), color: setInkVar(c) }}>
              {!isAny && <span className="text-[7px] font-semibold truncate">{tick(c)}{colorShortNames[c]}</span>}
            </div>
          ))}
        </div>
        <div className="flex-1 flex flex-col items-center justify-center gap-0.5">
          <span className="text-[10px] font-bold leading-none">Wild</span>
          <span className="text-[8px] card-muted leading-none">
            {isAny ? (activeColor ? `as ${colorShortNames[activeColor]}` : 'any colour') : `${money(card.value)}`}
          </span>
        </div>
      </CardBase>
    );
  }

  if (isAny) {
    return (
      <CardBase {...common}>
        <div className="h-[56px] flex shrink-0">
          {SET_COLORS.map(c => (
            <div key={c} className="flex-1" style={{ background: setVar(c) }} />
          ))}
        </div>
        <div className="card-body-area gap-[6px]">
          <p className="card-title">Any colour</p>
          <p className="card-body">Joins any property set. Can’t be used as money.</p>
          {activeColor && (
            <span className="self-start rounded-[4px] px-[6px] py-[3px] card-label" style={{ background: setVar(activeColor), color: setInkVar(activeColor) }}>
              Used as {colorShortNames[activeColor]}
            </span>
          )}
        </div>
        <Footer>
          <span className="card-label card-muted">Property wild</span>
        </Footer>
        <Coin value={card.value} />
      </CardBase>
    );
  }

  return (
    <CardBase {...common}>
      <div className="h-[56px] flex shrink-0">
        {colors.map(c => (
          <div key={c} className="min-w-0 flex" style={{ flex: grow(c) }}>
            <Band color={c} label={`${tick(c)}${colorShortNames[c]}`} />
          </div>
        ))}
      </div>
      <div className="card-body-area gap-[6px]">
        <p className="card-title">Wild property</p>
        <p className="card-body">Counts as either colour. Flip it on your turn.</p>
        <div className="flex flex-col gap-[4px]">
          {colors.map(c => (
            <div key={c} className="flex items-center gap-[5px]">
              <span className="w-[7px] h-[7px] rounded-full shrink-0" style={{ background: setVar(c) }} />
              <span className="flex-1" />
              <span className="card-value card-muted" style={{ opacity: dimmed(c) ? 0.5 : 1 }}>{rentLadder(PROPERTY_RENT_VALUES[c])}</span>
            </div>
          ))}
        </div>
      </div>
      <Footer>
        <span className="card-label card-muted">Property wild</span>
      </Footer>
      <Coin value={card.value} />
    </CardBase>
  );
}
