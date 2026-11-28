import type { ReactNode } from 'react';
import type { AnyCard, PropertySet } from '../../../../shared/types';
import Card from '../Card';
import DropZone from '../DropZone';
import { canDropOnBank, canDropOnProperties } from '../../dnd/dropValidation';
import { SetStack } from './Sets';
import type { SetLook } from './setCards';
import { money } from '../../utils/edition';

interface MyTableProps {
  sets: PropertySet[];
  bank: AnyCard[];
  /** Cards can be dropped here to play them. */
  canPlay: boolean;
  onPlay: (card: AnyCard) => void;
  onBank: (card: AnyCard) => void;
  openSetId: string | null;
  onToggleSet: (setId: string) => void;
  lookOf: (set: PropertySet) => SetLook;
  panelFor: (set: PropertySet) => ReactNode;
}

/** My sets and my bank, on the felt in front of the hand. */
export default function MyTable({ sets, bank, canPlay, onPlay, onBank, openSetId, onToggleSet, lookOf, panelFor }: MyTableProps) {
  const shown = sets.filter(s => s.properties.length > 0 || s.hasHouse || s.hasHotel);
  // Six or more sets would run into the log and This turn panes
  const size = shown.length > 5 ? 'tiny' : 'small';
  const step = size === 'tiny' ? 17 : 24;
  const bankTotal = bank.reduce((sum, c) => sum + c.value, 0);
  const fanStep = bank.length > 1 ? Math.min(24, 120 / (bank.length - 1)) : 0;

  const sets_ = (
    <div className="rt-mysets">
      {shown.length === 0 && <div className="rt-empty">Your properties go here</div>}
      {shown.map(set => (
        <div key={set.id} className="relative">
          <SetStack
            set={set}
            size={size}
            step={step}
            className="rt-myset"
            look={lookOf(set)}
            open={openSetId === set.id}
            onClick={() => onToggleSet(set.id)}
          />
          {openSetId === set.id && panelFor(set)}
        </div>
      ))}
    </div>
  );

  const bank_ = (
    <div className="rt-bank">
      <div className="rt-bank-head">
        <span className="ui-eyebrow">Bank</span>
        <b>{money(bankTotal)}</b>
      </div>
      <div className="rt-bank-fan" style={{ width: 64 + fanStep * Math.max(0, bank.length - 1) }}>
        {bank.length === 0 && <div className="rt-empty" style={{ width: 120, height: 89 }}>Money goes here</div>}
        {bank.map((c, i) => (
          <div key={c.id} style={{ left: i * fanStep, zIndex: i }}>
            <Card card={c} size="tiny" />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="rt-mine">
      {canPlay ? (
        <DropZone onDrop={onPlay} canDrop={canDropOnProperties} label="Play property">{sets_}</DropZone>
      ) : sets_}
      {canPlay ? (
        <DropZone onDrop={onBank} canDrop={canDropOnBank} label="Bank it">{bank_}</DropZone>
      ) : bank_}
    </div>
  );
}
