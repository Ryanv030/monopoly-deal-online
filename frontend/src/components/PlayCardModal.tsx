import { useState } from 'react';
import Card from './Card';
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
import { PROPERTY_SET_SIZES, buildingCards, buildingRentBonus } from '../../../shared/cards';
import { colorDisplayNames, colorToBg } from '../utils/colors';
import { playModeFor } from '../utils/playChoice';
import type { PlayMode } from '../utils/playChoice';

interface PlayCardModalProps {
  card: AnyCard;
  opponents: Player[];
  myProperties: PropertySet[];
  doubleRentActive: boolean;
  onConfirm: (data: Omit<PlayCardData, 'cardId'>) => void;
  onCancel: () => void;
}

const ALL_COLORS = (Object.keys(colorDisplayNames) as PropertyColor[]).filter(c => c !== Colors.WILD);

const titles: Record<PlayMode, string> = {
  'wildcard': 'Play Wildcard',
  'rent': 'Collect Rent',
  'debt-collector': 'Debt Collector',
  'sly-deal': 'Sly Deal',
  'force-deal': 'Force Deal',
  'deal-breaker': 'Deal Breaker',
  'building': 'Build',
};

export default function PlayCardModal({
  card,
  opponents,
  myProperties,
  doubleRentActive,
  onConfirm,
  onCancel,
}: PlayCardModalProps) {
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [color, setColor] = useState<PropertyColor | null>(null);
  const [targetCardId, setTargetCardId] = useState<string | null>(null);
  const [myCardId, setMyCardId] = useState<string | null>(null);
  const [setId, setSetId] = useState<string | null>(null);

  const mode = playModeFor(card);
  if (!mode) return null;

  const isHotel = mode === 'building' && (card as ActionCard).actionType === ActionType.HOTEL;
  const isWildRent = mode === 'rent' && (card as RentCard).rentType === RentType.WILD;

  // Rent: the best rent I can charge for each color on the card
  const rentByColor = new Map<PropertyColor, number>();
  if (mode === 'rent') {
    const allowed = isWildRent ? ALL_COLORS : ((card as RentCard).colors || []);
    for (const set of myProperties) {
      if (!allowed.includes(set.color) || set.properties.length === 0) continue;
      rentByColor.set(set.color, Math.max(rentByColor.get(set.color) ?? 0, set.rentValue));
    }
  }

  const wildcardColors = mode === 'wildcard' ? (card as PropertyWildcard).colors : [];

  // Building: complete sets that can take this building
  const buildableSets = mode === 'building'
    ? myProperties.filter(s =>
        s.isComplete &&
        s.color !== Colors.RAILROAD &&
        s.color !== Colors.UTILITY &&
        (isHotel ? s.hasHouse && !s.hasHotel : !s.hasHouse))
    : [];

  const myTradeableSets = myProperties.filter(s => !s.isComplete && s.properties.length > 0);
  const stealableFrom = opponents
    .map(o => ({ opponent: o, sets: o.propertySets.filter(s => !s.isComplete && s.properties.length > 0) }))
    .filter(o => o.sets.length > 0);
  const breakableFrom = opponents
    .map(o => ({ opponent: o, sets: o.propertySets.filter(s => s.isComplete) }))
    .filter(o => o.sets.length > 0);

  let canConfirm = false;
  let nothingToDo: string | null = null;

  switch (mode) {
    case 'wildcard':
      canConfirm = !!color;
      break;
    case 'rent':
      canConfirm = !!color && (!isWildRent || !!targetPlayerId);
      if (rentByColor.size === 0) nothingToDo = "You don't own a property in any color this card can charge for.";
      break;
    case 'debt-collector':
      canConfirm = !!targetPlayerId;
      break;
    case 'sly-deal':
      canConfirm = !!targetPlayerId && !!targetCardId;
      if (stealableFrom.length === 0) nothingToDo = 'No one has a property you can take. Complete sets are safe.';
      break;
    case 'force-deal':
      canConfirm = !!targetPlayerId && !!targetCardId && !!myCardId;
      if (stealableFrom.length === 0) nothingToDo = 'No one has a property you can take. Complete sets are safe.';
      else if (myTradeableSets.length === 0) nothingToDo = 'You have no property outside a complete set to give in return.';
      break;
    case 'deal-breaker':
      canConfirm = !!targetPlayerId && !!setId;
      if (breakableFrom.length === 0) nothingToDo = 'No one has a complete set to take.';
      break;
    case 'building':
      canConfirm = !!setId;
      if (buildableSets.length === 0) {
        nothingToDo = isHotel
          ? 'A hotel needs a complete set that already has a house (not Railroad or Utility).'
          : 'A house needs a complete set without one (not Railroad or Utility).';
      }
      break;
  }

  const handleConfirm = () => {
    if (!canConfirm) return;
    switch (mode) {
      case 'wildcard':
        onConfirm({ propertyColor: color! });
        break;
      case 'rent':
        onConfirm({ rentColor: color!, targetPlayerId: targetPlayerId || undefined });
        break;
      case 'debt-collector':
        onConfirm({ targetPlayerId: targetPlayerId! });
        break;
      case 'sly-deal':
        onConfirm({ targetPlayerId: targetPlayerId!, targetCardId: targetCardId! });
        break;
      case 'force-deal':
        onConfirm({ targetPlayerId: targetPlayerId!, targetCardId: targetCardId!, myCardId: myCardId! });
        break;
      case 'deal-breaker':
        onConfirm({ targetPlayerId: targetPlayerId!, propertySetId: setId! });
        break;
      case 'building':
        onConfirm({ propertySetId: setId! });
        break;
    }
  };

  const optionClass = (active: boolean) =>
    `option-tile ${active ? 'option-tile-selected' : ''}`;

  const label = (text: string) => (
    <p className="modal-label">{text}</p>
  );

  const swatch = (c: PropertyColor) => (
    <span className={`w-3.5 h-3.5 rounded ring-1 ring-retro-cream/40 shrink-0 ${colorToBg[c]}`} />
  );

  const check = (active: boolean) => (
    <span
      className={`ml-auto w-5 h-5 rounded-full border-2 flex items-center justify-center text-[11px] font-bold shrink-0 ${
        active ? 'bg-retro-gold-bright border-retro-gold-bright text-retro-warm-black' : 'border-retro-parchment/35'
      }`}
      aria-hidden="true"
    >
      {active ? '✓' : ''}
    </span>
  );

  const playerPicker = (text: string) => (
    <div className="mb-5">
      {label(text)}
      <div className="grid sm:grid-cols-2 gap-2">
        {opponents.map(opponent => (
          <button
            key={opponent.id}
            onClick={() => setTargetPlayerId(opponent.id)}
            aria-pressed={targetPlayerId === opponent.id}
            className={`w-full text-left px-3 py-2.5 flex items-center gap-3 ${optionClass(targetPlayerId === opponent.id)}`}
          >
            <span className="min-w-0">
              <span className="block text-retro-cream font-display font-semibold text-base truncate">{opponent.name}</span>
              <span className="block text-retro-parchment/80 text-xs">
                Bank <span className="text-retro-money font-semibold">${opponent.bankValue}M</span>
                {' · '}Sets {opponent.propertySets.filter(s => s.isComplete).length}/3
              </span>
            </span>
            {check(targetPlayerId === opponent.id)}
          </button>
        ))}
      </div>
    </div>
  );

  const setHeading = (set: PropertySet) => (
    <div className="flex items-center gap-1.5 mb-1.5">
      {swatch(set.color)}
      <span className="text-retro-cream text-xs font-display font-semibold">
        {colorDisplayNames[set.color]} ({set.properties.length}/{set.maxSize})
      </span>
    </div>
  );

  const ownerHeading = (name: string) => (
    <p className="text-retro-gold-text font-display text-sm font-bold mb-1.5">{name}</p>
  );

  // Cards from sets that are not complete, grouped by set so wildcards show
  // their color. A house or hotel left on such a set can be taken too.
  const cardPicker = (
    sets: PropertySet[],
    selectedId: string | null,
    onPick: (cardId: string) => void
  ) => (
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {sets.map(set => (
        <div key={set.id}>
          {setHeading(set)}
          <div className="flex gap-1.5 pt-2">
            {[...set.properties, ...buildingCards(set)].map(tableCard => (
              <Card
                key={tableCard.id}
                card={tableCard}
                size="small"
                activeColor={tableCard.type === 'PROPERTY_WILDCARD' ? set.color : undefined}
                selected={selectedId === tableCard.id}
                onClick={() => onPick(tableCard.id)}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  const looseBuildingInPlay = [...stealableFrom.flatMap(o => o.sets), ...myTradeableSets]
    .some(s => s.hasHouse || s.hasHotel);

  // Plain-words names for the summary line
  const cardName = (cardId: string | null, sets: PropertySet[]) => {
    if (!cardId) return '';
    for (const set of sets) {
      for (const c of [...set.properties, ...buildingCards(set)]) {
        if (c.id !== cardId) continue;
        if ('name' in c) return c.name;
        if ('actionType' in c) return c.actionType === ActionType.HOTEL ? 'a hotel' : 'a house';
        return `a ${colorDisplayNames[set.color]} wildcard`;
      }
    }
    return 'a card';
  };
  const target = opponents.find(o => o.id === targetPlayerId);
  const chosenAmount = color ? (rentByColor.get(color) ?? 0) * (doubleRentActive ? 2 : 1) : 0;
  const chosenSet = myProperties.find(s => s.id === setId) || target?.propertySets.find(s => s.id === setId);

  let summary: string | null = null;
  if (canConfirm) {
    switch (mode) {
      case 'wildcard':
        summary = `It goes into your ${colorDisplayNames[color!]} set.`;
        break;
      case 'rent':
        summary = isWildRent
          ? `${target?.name} pays you $${chosenAmount}M.`
          : `Every other player pays you $${chosenAmount}M.`;
        break;
      case 'debt-collector':
        summary = `${target?.name} pays you $5M.`;
        break;
      case 'sly-deal':
        summary = `You take ${cardName(targetCardId, target?.propertySets || [])} from ${target?.name}.`;
        break;
      case 'force-deal':
        summary = `You give ${cardName(myCardId, myTradeableSets)} and take ${cardName(targetCardId, target?.propertySets || [])} from ${target?.name}.`;
        break;
      case 'deal-breaker':
        summary = `You take ${target?.name}'s complete ${chosenSet ? colorDisplayNames[chosenSet.color] : ''} set.`;
        break;
      case 'building':
        summary = `It goes on your ${chosenSet ? colorDisplayNames[chosenSet.color] : ''} set.`;
        break;
    }
  }

  const confirmLabels: Record<PlayMode, string> = {
    'wildcard': 'Play wildcard',
    'rent': 'Collect rent',
    'debt-collector': 'Collect $5M',
    'sly-deal': 'Take it',
    'force-deal': 'Swap',
    'deal-breaker': 'Take the set',
    'building': isHotel ? 'Build hotel' : 'Build house',
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-card-title"
        className="game-panel modal-panel max-w-3xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <p className="modal-eyebrow">Play a card</p>
          <h3 id="play-card-title" className="text-retro-cream font-display text-2xl font-bold">{titles[mode]}</h3>
        </div>

        <div className="modal-body">
          {nothingToDo ? (
            <p className="text-retro-parchment/90 text-[15px] font-body leading-relaxed">
              {nothingToDo}
              {card.value > 0 && mode !== 'wildcard' && ' You can still bank this card as money.'}
            </p>
          ) : (
            <>
              {mode === 'wildcard' && (
                <div className="mb-2">
                  {label('Play this wildcard as:')}
                  <div className="flex flex-wrap gap-2">
                    {wildcardColors.map(c => {
                      const have = myProperties
                        .filter(s => s.color === c && !s.isComplete)
                        .reduce((most, s) => Math.max(most, s.properties.length), 0);
                      return (
                        <button
                          key={c}
                          onClick={() => setColor(c)}
                          aria-pressed={color === c}
                          className={`px-3 py-2 text-sm font-bold flex items-center gap-2 min-w-[9rem] ${optionClass(color === c)}`}
                        >
                          {swatch(c)}
                          {colorDisplayNames[c]}
                          <span className="font-normal text-retro-parchment/75 tabular-nums">
                            {have}/{PROPERTY_SET_SIZES[c]}
                          </span>
                          {check(color === c)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {mode === 'rent' && (
                <div className="mb-5">
                  {label(doubleRentActive ? 'Charge rent for (doubled):' : 'Charge rent for:')}
                  <div className="flex flex-wrap gap-2">
                    {[...rentByColor.entries()].map(([c, amount]) => (
                      <button
                        key={c}
                        onClick={() => setColor(c)}
                        aria-pressed={color === c}
                        className={`px-3 py-2 text-sm font-bold flex items-center gap-2 min-w-[9rem] ${optionClass(color === c)}`}
                      >
                        {swatch(c)}
                        {colorDisplayNames[c]}
                        <span className="font-display text-retro-gold-text tabular-nums">
                          ${doubleRentActive ? amount * 2 : amount}M
                        </span>
                        {check(color === c)}
                      </button>
                    ))}
                  </div>
                  {!isWildRent && (
                    <p className="text-retro-parchment/80 text-sm font-body mt-2">Every other player pays.</p>
                  )}
                </div>
              )}

              {(mode === 'debt-collector' || (mode === 'rent' && isWildRent)) &&
                playerPicker(mode === 'rent' ? 'Who pays?' : 'Who pays you $5M?')}

              {(mode === 'sly-deal' || mode === 'force-deal') && (
                <div className="mb-5">
                  {label('Take:')}
                  <div className="space-y-4">
                    {stealableFrom.map(({ opponent, sets }) => (
                      <div key={opponent.id} className="rounded-lg bg-retro-walnut/30 border border-retro-gold-dark/25 p-3">
                        {ownerHeading(opponent.name)}
                        {cardPicker(
                          sets,
                          targetPlayerId === opponent.id ? targetCardId : null,
                          cardId => {
                            setTargetPlayerId(opponent.id);
                            setTargetCardId(cardId);
                          }
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'force-deal' && (
                <div className="mb-5">
                  {label('Give in return:')}
                  <div className="rounded-lg bg-retro-walnut/30 border border-retro-gold-dark/25 p-3">
                    {cardPicker(myTradeableSets, myCardId, setMyCardId)}
                  </div>
                </div>
              )}

              {(mode === 'sly-deal' || mode === 'force-deal') && looseBuildingInPlay && (
                <p className="text-retro-parchment/80 text-sm font-body mb-2">
                  A house or hotel taken on its own goes to the new owner's bank as money.
                </p>
              )}

              {mode === 'deal-breaker' && (
                <div className="mb-2">
                  {label('Take a complete set:')}
                  <div className="space-y-4">
                    {breakableFrom.map(({ opponent, sets }) => (
                      <div key={opponent.id}>
                        {ownerHeading(opponent.name)}
                        <div className="flex flex-wrap gap-3">
                          {sets.map(set => (
                            <button
                              key={set.id}
                              onClick={() => {
                                setTargetPlayerId(opponent.id);
                                setSetId(set.id);
                              }}
                              aria-pressed={setId === set.id}
                              className={`p-2.5 text-left ${optionClass(setId === set.id)}`}
                            >
                              <div className="flex items-start gap-2">
                                {setHeading(set)}
                                {check(setId === set.id)}
                              </div>
                              <div className="flex gap-1">
                                {set.properties.map(prop => (
                                  <Card key={prop.id} card={prop} size="tiny" activeColor={prop.type === 'PROPERTY_WILDCARD' ? set.color : undefined} />
                                ))}
                              </div>
                              <p className="text-retro-parchment/85 text-xs mt-1.5">
                                Rent <span className="text-retro-gold-text font-bold">${set.rentValue}M</span>
                                {(set.hasHouse || set.hasHotel) && (
                                  <> · With {[set.hasHouse && 'house', set.hasHotel && 'hotel'].filter(Boolean).join(' and ')}</>
                                )}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'building' && (
                <div className="mb-2">
                  {label(isHotel ? 'Add the hotel to:' : 'Add the house to:')}
                  <div className="flex flex-wrap gap-3">
                    {buildableSets.map(set => (
                      <button
                        key={set.id}
                        onClick={() => setSetId(set.id)}
                        aria-pressed={setId === set.id}
                        className={`px-3 py-2.5 text-left min-w-[11rem] ${optionClass(setId === set.id)}`}
                      >
                        <div className="flex items-start gap-2">
                          {setHeading(set)}
                          {check(setId === set.id)}
                        </div>
                        <p className="text-retro-parchment/85 text-sm">
                          Rent ${set.rentValue}M → ${
                            set.rentValue
                            - buildingRentBonus(set, set.isComplete)
                            + buildingRentBonus({ hasHouse: true, hasHotel: isHotel || set.hasHotel }, true)
                          }M
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <p className="text-retro-cream font-body text-[15px] mr-auto min-h-[1.5rem]">
            {summary ?? (nothingToDo ? '' : <span className="text-retro-parchment/65">Make your choice above.</span>)}
          </p>
          <button onClick={onCancel} className="btn-retro btn-retro-ghost px-4 py-2">
            Cancel
          </button>
          {!nothingToDo && (
            <button
              onClick={handleConfirm}
              disabled={!canConfirm}
              className="btn-retro btn-retro-gold px-5 py-2"
            >
              {confirmLabels[mode]}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
