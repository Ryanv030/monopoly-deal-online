import type { PropertyColor, PropertySet, PropertyWildcard } from '../../../shared/types';
import { PROPERTY_SET_SIZES } from '../../../shared/cards';
import { colorDisplayNames, colorToBg } from '../utils/colors';

interface WildcardMoveModalProps {
  card: PropertyWildcard;
  currentColor: PropertyColor;
  myProperties: PropertySet[];
  onMove: (color: PropertyColor) => void;
  onCancel: () => void;
}

/** Lets a player move a wildcard already on the table to another of its colors. */
export default function WildcardMoveModal({
  card,
  currentColor,
  myProperties,
  onMove,
  onCancel,
}: WildcardMoveModalProps) {
  const options = card.colors.filter(c => c !== currentColor);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-wild-title"
        className="game-panel modal-panel max-w-md"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <p className="modal-eyebrow">Free move</p>
          <h3 id="move-wild-title" className="text-retro-cream font-display text-2xl font-bold">Move Wildcard</h3>
        </div>
        <div className="modal-body">
          <p className="text-retro-parchment/90 text-[15px] font-body mb-3 flex items-center gap-2">
            <span className={`w-3.5 h-3.5 rounded ring-1 ring-retro-cream/40 ${colorToBg[currentColor]}`} />
            <span>It is {colorDisplayNames[currentColor]} now. Moving it does not use a play.</span>
          </p>
          <p className="modal-label">Move it to</p>
          <div className="flex flex-wrap gap-2">
            {options.map(c => {
              const have = myProperties
                .filter(s => s.color === c && !s.isComplete)
                .reduce((most, s) => Math.max(most, s.properties.length), 0);
              return (
                <button
                  key={c}
                  onClick={() => onMove(c)}
                  className="option-tile px-3 py-2 text-sm font-bold flex items-center gap-2 min-w-[9rem]"
                >
                  <span className={`w-3.5 h-3.5 rounded ring-1 ring-retro-cream/40 ${colorToBg[c]}`} />
                  {colorDisplayNames[c]}
                  <span className="font-normal text-retro-parchment/75 tabular-nums">{have}/{PROPERTY_SET_SIZES[c]}</span>
                  <span className="ml-auto text-retro-gold-text" aria-hidden="true">→</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="modal-footer justify-end">
          <button onClick={onCancel} className="btn-retro btn-retro-ghost px-4 py-2">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
