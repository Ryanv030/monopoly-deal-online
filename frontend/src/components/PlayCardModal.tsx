import { useState } from 'react';
import type {
  Player,
  AnyCard,
  ActionCard,
  PlayCardData,
  PropertyColor,
  PropertySet,
  PropertyWildcard,
  RentCard,
} from '../../../shared/types';
import { ActionType, RentType, PropertyColor as Colors } from '../../../shared/types';
import { PROPERTY_SET_SIZES, buildingRentBonus } from '../../../shared/cards';
import { colorDisplayNames, setVar } from '../utils/colors';
import { playModeFor } from '../utils/playChoice';
import { money, currency } from '../utils/edition';

interface PlayCardModalProps {
  card: AnyCard;
  opponents: Player[];
  myProperties: PropertySet[];
  doubleRentActive: boolean;
  /** A Double The Rent in my hand, which can go with a rent card. */
  doubleRentCard?: AnyCard | null;
  /** Plays left this turn: Double The Rent with a rent card needs 2. */
  playsLeft: number;
  /** Opened from the Double The Rent card, so doubling starts ticked. */
  startDoubled?: boolean;
  onConfirm: (data: Omit<PlayCardData, 'cardId'>) => void;
  onCancel: () => void;
  /** A confirm pane comes after this one, so the button says Next. */
  confirmFollows?: boolean;
}

const ALL_COLORS = (Object.keys(colorDisplayNames) as PropertyColor[]).filter(c => c !== Colors.WILD);

/**
 * The choice a card needs before it is played: a wildcard's colour, which
 * rent to charge and from whom, who pays a Debt Collector, which set takes a
 * building. Steals are picked on the table instead.
 */
export default function PlayCardModal({
  card,
  opponents,
  myProperties,
  doubleRentActive,
  doubleRentCard,
  playsLeft,
  startDoubled = false,
  onConfirm,
  onCancel,
  confirmFollows = true,
}: PlayCardModalProps) {
  const canDouble = !!doubleRentCard && playsLeft >= 2 && !doubleRentActive;
  const [double, setDouble] = useState(startDoubled && canDouble);
  const doubled = doubleRentActive || (canDouble && double);
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [color, setColor] = useState<PropertyColor | null>(null);
  const [setId, setSetId] = useState<string | null>(null);

  const mode = playModeFor(card);
  if (mode !== 'wildcard' && mode !== 'rent' && mode !== 'debt-collector' && mode !== 'building') return null;

  const isHotel = mode === 'building' && (card as ActionCard).actionType === ActionType.HOTEL;
  const isWildRent = mode === 'rent' && (card as RentCard).rentType === RentType.WILD;

  // Rent: the best rent I can charge for each colour on the card
  const rentByColor = new Map<PropertyColor, number>();
  if (mode === 'rent') {
    const allowed = isWildRent ? ALL_COLORS : ((card as RentCard).colors || []);
    for (const set of myProperties) {
      if (!allowed.includes(set.color) || set.properties.length === 0) continue;
      rentByColor.set(set.color, Math.max(rentByColor.get(set.color) ?? 0, set.rentValue));
    }
  }

  const buildableSets = mode === 'building'
    ? myProperties.filter(s =>
        s.isComplete &&
        s.color !== Colors.RAILROAD &&
        s.color !== Colors.UTILITY &&
        (isHotel ? s.hasHouse && !s.hasHotel : !s.hasHouse))
    : [];

  let canConfirm = false;
  let nothingToDo: string | null = null;
  switch (mode) {
    case 'wildcard':
      canConfirm = !!color;
      break;
    case 'rent':
      canConfirm = !!color && (!isWildRent || !!targetPlayerId);
      if (rentByColor.size === 0) nothingToDo = "You don't own a property in any colour this card can charge for.";
      break;
    case 'debt-collector':
      canConfirm = !!targetPlayerId;
      break;
    case 'building':
      canConfirm = !!setId;
      if (buildableSets.length === 0) {
        nothingToDo = isHotel
          ? `A hotel needs a full set that already has a house (not ${colorDisplayNames.RAILROAD} or Utility).`
          : `A house needs a full set without one (not ${colorDisplayNames.RAILROAD} or Utility).`;
      }
      break;
  }

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (mode === 'wildcard') onConfirm({ propertyColor: color! });
    else if (mode === 'rent') {
      onConfirm({
        rentColor: color!,
        targetPlayerId: targetPlayerId || undefined,
        doubleRentCardId: canDouble && double ? doubleRentCard!.id : undefined,
      });
    }
    else if (mode === 'debt-collector') onConfirm({ targetPlayerId: targetPlayerId! });
    else onConfirm({ propertySetId: setId! });
  };

  const swatch = (c: PropertyColor) => <span className="ui-swatch" style={{ background: setVar(c) }} />;

  const playerPicker = (text: string) => (
    <>
      <p className="ui-label">{text}</p>
      <div className="grid sm:grid-cols-2 gap-2">
        {opponents.map(o => (
          <button key={o.id} type="button" className="ui-choice" aria-pressed={targetPlayerId === o.id} onClick={() => setTargetPlayerId(o.id)}>
            <span className="rt-avatar" aria-hidden="true">{o.name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0">
              <span className="block truncate">{o.name}</span>
              <span className="block text-xs font-normal text-[var(--felt-light-11)]">
                Bank {money(o.bankValue)} · {o.propertySets.filter(s => s.isComplete).length} full sets
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );

  const titles = {
    wildcard: ['Play a wildcard', 'Which colour is it?'],
    rent: ['Collect rent', isWildRent ? 'Pick a colour and who pays.' : 'Every other player pays.'],
    'debt-collector': ['Debt Collector', `One player pays you ${money(5)}.`],
    building: [isHotel ? 'Build a hotel' : 'Build a house', 'Pick the set it goes on.'],
  }[mode];

  const buttonLabel = {
    wildcard: 'Play wildcard',
    rent: confirmFollows ? 'Next' : 'Charge rent',
    'debt-collector': confirmFollows ? 'Next' : `Collect ${money(5)}`,
    building: isHotel ? 'Build hotel' : 'Build house',
  }[mode];

  return (
    <div className="ui-backdrop" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-card-title"
        className="ui-dialog ui-pane max-w-xl"
        onClick={e => e.stopPropagation()}
      >
        <p className="ui-eyebrow">Play a card</p>
        <h3 id="play-card-title">{titles[0]}</h3>
        {nothingToDo ? (
          <p>
            {nothingToDo}
            {card.value > 0 && mode !== 'wildcard' && ' You can still bank this card as money.'}
          </p>
        ) : (
          <>
            <p>{titles[1]}</p>

            {mode === 'wildcard' && (
              <div className="flex flex-wrap gap-2 mt-3">
                {(card as PropertyWildcard).colors.map(c => {
                  const have = myProperties
                    .filter(s => s.color === c && !s.isComplete)
                    .reduce((most, s) => Math.max(most, s.properties.length), 0);
                  return (
                    <button key={c} type="button" className="ui-choice min-w-[9rem]" aria-pressed={color === c} onClick={() => setColor(c)}>
                      {swatch(c)}
                      {colorDisplayNames[c]}
                      <span className="ml-auto font-normal tabular-nums text-[var(--felt-light-11)]">{have}/{PROPERTY_SET_SIZES[c]}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {mode === 'rent' && (
              <>
                <p className="ui-label">{doubled ? 'Charge rent for (doubled)' : 'Charge rent for'}</p>
                <div className="flex flex-wrap gap-2">
                  {[...rentByColor.entries()].map(([c, amount]) => (
                    <button key={c} type="button" className="ui-choice min-w-[9rem]" aria-pressed={color === c} onClick={() => setColor(c)}>
                      {swatch(c)}
                      {colorDisplayNames[c]}
                      <span className="ml-auto tabular-nums">{money(doubled ? amount * 2 : amount)}</span>
                    </button>
                  ))}
                </div>
                {isWildRent && playerPicker('Who pays?')}
                {canDouble && (
                  <label className="ui-choice ui-double mt-3" data-on={double}>
                    <input type="checkbox" checked={double} onChange={e => setDouble(e.target.checked)} />
                    <span className="min-w-0">
                      <span className="block">Double it with Double The Rent</span>
                      <span className="block text-xs font-normal text-[var(--felt-light-11)]">
                        Plays your Double The Rent card with this one. Uses 2 of your {playsLeft} plays.
                      </span>
                    </span>
                  </label>
                )}
                {doubleRentCard && !canDouble && !doubleRentActive && (
                  <p className="text-xs text-[var(--felt-light-11)] mt-3">
                    You have Double The Rent, but it needs 2 plays left to go with this card. You have 1.
                  </p>
                )}
                {doubleRentActive && (
                  <p className="text-xs text-[var(--felt-light-11)] mt-3">Double The Rent is already in play, so this rent is doubled.</p>
                )}
              </>
            )}

            {mode === 'debt-collector' && playerPicker(`Who pays you ${money(5)}?`)}

            {mode === 'building' && (
              <div className="flex flex-wrap gap-2 mt-3">
                {buildableSets.map(set => (
                  <button key={set.id} type="button" className="ui-choice min-w-[11rem]" aria-pressed={setId === set.id} onClick={() => setSetId(set.id)}>
                    {swatch(set.color)}
                    <span>
                      <span className="block">{colorDisplayNames[set.color]}</span>
                      <span className="block text-xs font-normal text-[var(--felt-light-11)]">
                        Rent {money(set.rentValue)} → {currency()}{
                          set.rentValue
                          - buildingRentBonus(set, set.isComplete)
                          + buildingRentBonus({ hasHouse: true, hasHotel: isHotel || set.hasHotel }, true)
                        }M
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <div className="ui-dialog-foot">
          <button type="button" onClick={onCancel} className="ui-btn ui-btn-secondary">Cancel</button>
          {!nothingToDo && (
            <button type="button" onClick={handleConfirm} disabled={!canConfirm} className="ui-btn ui-btn-primary">
              {buttonLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
