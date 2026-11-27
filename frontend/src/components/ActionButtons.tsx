import { useGameStore } from '../store/gameStore';
import { ActionType, CardType } from '../../../shared/types';
import type { ActionCard, AnyCard } from '../../../shared/types';

interface ActionButtonsProps {
  /** Plays a card from the hand, asking for a target or color first if it needs one. */
  onPlay: (card: AnyCard) => void;
}

export default function ActionButtons({ onPlay }: ActionButtonsProps) {
  const {
    isMyTurn,
    canDrawCards,
    isDrawing,
    lastError,
    gameState,
    selectedCard,
    discarding,
    drawCards,
    playCard,
    endTurn,
    setDiscarding,
  } = useGameStore();

  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const actionsLeft = gameState?.actionsLeft || 0;
  const canPlayCards = isMyTurn && hasDrawnCards && actionsLeft > 0 && !discarding;
  const canEndTurn = isMyTurn && hasDrawnCards;
  const handSize = gameState?.myHand?.length || 0;
  const overLimit = handSize > 7;
  const gameOver = !!gameState?.winnerId;

  const isBankableAsAction = selectedCard && (
    (selectedCard.type === CardType.ACTION && selectedCard.value > 0) ||
    (selectedCard.type === CardType.RENT && selectedCard.value > 0)
  );
  // Just Say No is only ever played in answer to someone else's action
  const isJustSayNo = selectedCard?.type === CardType.ACTION &&
    (selectedCard as ActionCard).actionType === ActionType.JUST_SAY_NO;

  const handleBankCard = () => {
    if (!selectedCard) return;
    playCard({ cardId: selectedCard.id, playAsMoney: true });
  };

  const handleEndTurn = () => {
    if (overLimit) {
      // The hand limit applies at the end of the turn: pick the discards first
      setDiscarding(true);
    } else {
      endTurn();
    }
  };

  if (gameOver) {
    return null;
  }

  const noPlaysLeft = isMyTurn && hasDrawnCards && actionsLeft === 0;
  const currentName = gameState?.players.find(p => p.isCurrentPlayer)?.name;

  return (
    <div className="flex flex-wrap md:flex-col md:flex-nowrap gap-2 md:items-stretch items-center">
      {/* Error toast */}
      {lastError && (
        <div role="alert" className="w-full bg-retro-burgundy/70 border border-retro-burgundy text-retro-cream px-3 py-2 rounded-lg text-sm font-body">
          {lastError}
        </div>
      )}

      {/* Draw Cards button - shown when can draw or is drawing */}
      {(canDrawCards || isDrawing) && (
        <button
          onClick={drawCards}
          disabled={isDrawing || !canDrawCards}
          className="btn-retro btn-retro-gold px-5 py-3 text-lg"
        >
          {isDrawing ? 'Drawing...' : `Draw ${handSize === 0 ? 5 : 2} Cards`}
        </button>
      )}

      {canPlayCards && selectedCard && (
        <>
          {isJustSayNo ? (
            <span className="text-retro-parchment/85 text-sm font-body leading-snug">
              Just Say No is played when someone acts against you.
            </span>
          ) : (
            <button
              onClick={() => onPlay(selectedCard)}
              className="btn-retro btn-retro-gold px-5 py-2.5"
            >
              {isBankableAsAction ? 'Play as Action' : 'Play Card'}
            </button>
          )}
          {isBankableAsAction && (
            <button
              onClick={handleBankCard}
              className="btn-retro btn-retro-outline px-5 py-2.5"
            >
              Bank for ${selectedCard.value}M
            </button>
          )}
        </>
      )}

      {canPlayCards && !selectedCard && (
        <div className="text-retro-parchment/90 font-body text-sm leading-snug flex flex-wrap items-center gap-x-2 gap-y-1">
          Select a card to play
          <span className="bg-retro-gold/20 text-retro-gold-text px-2 py-0.5 rounded-full text-xs font-bold font-display">
            {actionsLeft} left
          </span>
          <span className="text-retro-parchment/65 text-xs w-full hidden md:block">or drag it onto your table</span>
        </div>
      )}

      {isMyTurn && hasDrawnCards && gameState?.doubleRentActive && (
        <div className="text-retro-gold-text bg-retro-gold/15 border border-retro-gold/40 px-3 py-2 rounded-lg font-body text-sm leading-snug">
          Double The Rent is in play. Your next rent card is doubled.
        </div>
      )}

      {canEndTurn && !discarding && (
        <button
          onClick={handleEndTurn}
          className={`btn-retro px-5 py-2.5 ${noPlaysLeft ? 'btn-retro-gold' : 'btn-retro-ghost'}`}
        >
          {overLimit ? `End Turn (discard ${handSize - 7})` : 'End Turn'}
        </button>
      )}

      {discarding && (
        <>
          <div className="text-retro-cream bg-retro-burgundy/70 border border-retro-burgundy px-3 py-2 rounded-lg font-body text-sm font-semibold leading-snug">
            Discard {handSize - 7} more card{handSize - 7 > 1 ? 's' : ''} to end your turn
          </div>
          {actionsLeft > 0 && (
            <button
              onClick={() => setDiscarding(false)}
              className="btn-retro btn-retro-ghost px-4 py-2"
            >
              Keep Playing
            </button>
          )}
        </>
      )}

      {isMyTurn && !hasDrawnCards && !canDrawCards && !isDrawing && (
        <div className="text-retro-gold-text bg-retro-gold/10 px-3 py-2 rounded-lg font-body text-sm">
          Waiting for game state update...
        </div>
      )}

      {!isMyTurn && (
        <div className="text-retro-parchment/85 font-body text-sm leading-snug">
          Waiting for <span className="text-retro-gold-text font-semibold">{currentName}</span>'s turn...
        </div>
      )}
    </div>
  );
}
