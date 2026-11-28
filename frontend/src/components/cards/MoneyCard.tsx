import type { CSSProperties } from 'react';
import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import type { MoneyCard as MoneyCardType } from '../../../../shared/types';
import { currency } from '../../utils/edition';

interface MoneyCardProps {
  card: MoneyCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

const moneyFace = {
  background: 'var(--card-money-face)',
  color: 'var(--card-money-ink)',
  '--card-edge': 'var(--card-money-line)',
} as CSSProperties;

// Brass banknote: double rule border, centred medal, amount in the corners.
export default function MoneyCard({ card, onClick, selected, size = 'full' }: MoneyCardProps) {
  const amount = `${card.value}M`;
  const common = { onClick, selected, size, label: `${currency()}${amount} money`, style: moneyFace };

  if (size === 'tiny') {
    return (
      <CardBase {...common} compact>
        <div className="flex-1 m-[4px] rounded-[4px] border border-[var(--card-money-line)] flex items-center justify-center">
          <span className="text-[9px] font-semibold">{currency()}</span>
          <span className="text-[18px] font-bold tracking-[-0.02em] leading-none">{amount}</span>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase {...common}>
      <div className="flex-1 flex flex-col p-[6px] min-h-0">
        <div className="flex-1 flex flex-col p-[3px] rounded-[8px] border border-[var(--card-money-line)] min-h-0">
          <div className="flex-1 flex flex-col justify-between px-[8px] py-[7px] rounded-[6px] border-[0.5px] border-[var(--card-money-line)]">
            <div className="flex items-center">
              <span className="card-value">{amount}</span>
              <span className="flex-1" />
              <span className="card-label">Money</span>
            </div>
            <div className="flex justify-center">
              <div className="w-[80px] h-[80px] rounded-full flex items-center justify-center gap-px bg-[var(--card-money-medal)] border-[1.5px] border-[var(--card-money-line)]">
                <span className="text-[10px] font-semibold">{currency()}</span>
                <span className="text-[28px] font-bold tracking-[-0.02em] leading-none">{amount}</span>
              </div>
            </div>
            <div className="flex items-center">
              <span className="card-label">Bank it</span>
              <span className="flex-1" />
              <span className="card-value">{amount}</span>
            </div>
          </div>
        </div>
      </div>
    </CardBase>
  );
}
