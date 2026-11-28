import type { PropertyColor, PropertySet, PropertyWildcard } from '../../../shared/types';
import { PROPERTY_SET_SIZES } from '../../../shared/cards';
import { colorDisplayNames, setVar } from '../utils/colors';

interface WildcardMoveModalProps {
  card: PropertyWildcard;
  currentColor: PropertyColor;
  myProperties: PropertySet[];
  onMove: (color: PropertyColor) => void;
  onCancel: () => void;
}

/** Lets a player move a wildcard already on the table to another of its colours. */
export default function WildcardMoveModal({
  card,
  currentColor,
  myProperties,
  onMove,
  onCancel,
}: WildcardMoveModalProps) {
  const options = card.colors.filter(c => c !== currentColor);

  return (
    <div className="ui-backdrop" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-wild-title"
        className="ui-dialog ui-pane max-w-md"
        onClick={e => e.stopPropagation()}
      >
        <p className="ui-eyebrow">Free move</p>
        <h3 id="move-wild-title">Move this wildcard</h3>
        <p className="flex items-center gap-2">
          <span className="ui-swatch" style={{ background: setVar(currentColor) }} />
          It is {colorDisplayNames[currentColor]} now. Moving it does not use a play.
        </p>
        <p className="ui-label">Move it to</p>
        <div className="flex flex-wrap gap-2">
          {options.map(c => {
            const have = myProperties
              .filter(s => s.color === c && !s.isComplete)
              .reduce((most, s) => Math.max(most, s.properties.length), 0);
            return (
              <button key={c} type="button" onClick={() => onMove(c)} className="ui-choice min-w-[9rem]">
                <span className="ui-swatch" style={{ background: setVar(c) }} />
                {colorDisplayNames[c]}
                <span className="ml-auto font-normal tabular-nums text-[var(--felt-light-11)]">{have}/{PROPERTY_SET_SIZES[c]}</span>
              </button>
            );
          })}
        </div>
        <div className="ui-dialog-foot">
          <button type="button" onClick={onCancel} className="ui-btn ui-btn-secondary">Cancel</button>
        </div>
      </div>
    </div>
  );
}
