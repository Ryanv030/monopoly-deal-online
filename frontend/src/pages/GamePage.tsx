import { useEffect, useState, useCallback } from 'react';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { useGameStore } from '../store/gameStore';
import PlayerHand from '../components/PlayerHand';
import PlayerBank from '../components/PlayerBank';
import PlayerProperties from '../components/PlayerProperties';
import OpponentArea from '../components/OpponentArea';
import GameInfo from '../components/GameInfo';
import ActionButtons from '../components/ActionButtons';
import Card from '../components/Card';
import DropZone from '../components/DropZone';
import TargetSelectionModal from '../components/TargetSelectionModal';
import PaymentModal from '../components/PaymentModal';
import { canDropOnAction, canDropOnDiscard } from '../dnd/dropValidation';
import { CardType, ActionType } from '../../../shared/types';
import type { AnyCard, PropertyColor } from '../../../shared/types';
import { trackRenderCount, logScroll } from '../utils/perfLogger';

export default function GamePage() {
  trackRenderCount('GamePage');

  const { gameState, playerId, playCard, discardCard, pendingPayment, resolvePayment } = useGameStore();
  const [pendingActionCard, setPendingActionCard] = useState<AnyCard | null>(null);

  // Track scroll performance
  useEffect(() => {
    const handleScroll = () => logScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isMyTurn = gameState?.currentPlayerId === playerId;
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyTurn && hasDrawnCards && (gameState?.actionsLeft || 0) > 0;
  const handSize = gameState?.myHand?.length || 0;
  const mustDiscard = isMyTurn && hasDrawnCards && handSize > 7;

  const needsTargetSelection = useCallback((card: AnyCard): boolean => {
    if (card.type === CardType.RENT) return true;
    if (card.type === CardType.ACTION) {
      const actionType = (card as any).actionType;
      return [
        ActionType.SLY_DEAL,
        ActionType.FORCE_DEAL,
        ActionType.DEAL_BREAKER,
        ActionType.DEBT_COLLECTOR,
      ].includes(actionType);
    }
    return false;
  }, []);

  const handleActionDrop = useCallback((card: AnyCard) => {
    if (!canPlay) return;
    if (needsTargetSelection(card)) {
      setPendingActionCard(card);
    } else {
      playCard({ cardId: card.id });
    }
  }, [canPlay, needsTargetSelection, playCard]);

  const handleDiscardDrop = useCallback((card: AnyCard) => {
    discardCard(card.id);
  }, [discardCard]);

  const handleTargetConfirm = useCallback((data: { targetPlayerId?: string; rentColor?: PropertyColor }) => {
    if (!pendingActionCard) return;
    playCard({
      cardId: pendingActionCard.id,
      targetPlayerId: data.targetPlayerId,
      rentColor: data.rentColor,
    });
    setPendingActionCard(null);
  }, [pendingActionCard, playCard]);

  if (!gameState) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-retro-cream font-display text-xl animate-pulse">Loading game...</div>
      </div>
    );
  }

  const currentPlayer = gameState.players.find(p => p.id === playerId);
  const opponents = gameState.players.filter(p => p.id !== playerId);

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="min-h-screen p-4">
        <div className="max-w-7xl mx-auto">
          {/* Game Info Bar */}
          <GameInfo gameState={gameState} />

          {/* Opponents Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            {opponents.map(opponent => (
              <OpponentArea key={opponent.id} opponent={opponent} />
            ))}
          </div>

          {/* Game Center (Draw/Discard/Action piles) */}
          <div className="game-panel mb-6">
            <div className="flex justify-center items-center gap-8">
              {/* Draw Pile */}
              <div className="text-center">
                <div className="w-36 h-[201px] bg-gradient-to-br from-retro-navy to-retro-navy/80 rounded-lg shadow-xl border-2 border-retro-gold-dark/50 flex items-center justify-center relative overflow-hidden">
                  {/* Card back pattern */}
                  <div className="absolute inset-3 border-2 border-retro-gold/20 rounded" />
                  <div className="w-20 h-28 border-2 border-retro-gold/30 rounded bg-retro-navy/80 flex items-center justify-center">
                    <span className="text-retro-gold font-display text-4xl font-bold">M</span>
                  </div>
                </div>
                <p className="text-retro-cream mt-2 text-sm font-display">{gameState.drawPileCount} cards</p>
              </div>

              {/* Action Zone */}
              {canPlay && (
                <DropZone
                  onDrop={handleActionDrop}
                  canDrop={(card) => canDropOnAction(card)}
                  label="Play Action"
                >
                  <div className="text-center">
                    <div className="w-36 h-[201px] bg-retro-walnut/20 rounded-lg border-2 border-dashed border-retro-gold-dark/30 flex items-center justify-center">
                      <div className="text-center">
                        <div className="text-3xl mb-2">⚡</div>
                        <span className="text-retro-warm-gray text-xs font-body">Drop Action Here</span>
                      </div>
                    </div>
                    <p className="text-retro-cream mt-2 text-sm font-display">Action Zone</p>
                  </div>
                </DropZone>
              )}

              {/* Discard Pile */}
              {mustDiscard ? (
                <DropZone
                  onDrop={handleDiscardDrop}
                  canDrop={(card) => canDropOnDiscard(card, handSize)}
                  label="Discard"
                >
                  <div className="text-center">
                    {gameState.discardPileTop ? (
                      <>
                        <Card card={gameState.discardPileTop} size="full" />
                        <p className="text-retro-burgundy mt-2 text-sm font-display font-bold">Discard Here</p>
                      </>
                    ) : (
                      <>
                        <div className="w-36 h-[201px] bg-retro-burgundy/10 rounded-lg border-2 border-dashed border-retro-burgundy/40 flex items-center justify-center">
                          <span className="text-retro-burgundy text-xs font-body">Drop to Discard</span>
                        </div>
                        <p className="text-retro-burgundy mt-2 text-sm font-display font-bold">Discard Here</p>
                      </>
                    )}
                  </div>
                </DropZone>
              ) : (
                gameState.discardPileTop ? (
                  <div className="text-center">
                    <Card card={gameState.discardPileTop} size="full" />
                    <p className="text-retro-cream mt-2 text-sm font-display">Discard</p>
                  </div>
                ) : (
                  <div className="text-center">
                    <div className="w-36 h-[201px] bg-retro-walnut/30 rounded-lg border-2 border-dashed border-retro-gold-dark/30 flex items-center justify-center">
                      <span className="text-retro-warm-gray text-xs font-body">Empty</span>
                    </div>
                    <p className="text-retro-warm-gray mt-2 text-sm font-display">Discard</p>
                  </div>
                )
              )}
            </div>
          </div>

          {/* My Area */}
          <div className={`game-panel ${isMyTurn ? 'game-panel-player ring-2 ring-retro-gold/50 animate-turn-pulse' : ''}`}>
            <div className="mb-4">
              <h3 className="font-display text-retro-cream text-xl font-bold mb-2 flex items-center gap-2">
                {currentPlayer?.name}
                {isMyTurn && (
                  <span className="bg-retro-gold text-retro-warm-black text-xs px-2 py-1 rounded-full font-display animate-pulse">
                    Your Turn
                  </span>
                )}
              </h3>

              {/* Action Buttons */}
              <ActionButtons />
            </div>

            {/* My Properties */}
            <div className="mb-4">
              <PlayerProperties properties={gameState.myProperties} isMyArea={true} />
            </div>

            {/* My Bank */}
            <div className="mb-4">
              <PlayerBank bank={gameState.myBank} />
            </div>

            {/* My Hand */}
            <div>
              <PlayerHand hand={gameState.myHand} />
            </div>
          </div>
        </div>
      </div>

      {/* Target Selection Modal */}
      {pendingActionCard && (
        <TargetSelectionModal
          card={pendingActionCard}
          opponents={opponents}
          onConfirm={handleTargetConfirm}
          onCancel={() => setPendingActionCard(null)}
        />
      )}

      {/* Payment Modal */}
      {pendingPayment && gameState && (
        <PaymentModal
          payment={pendingPayment}
          players={gameState.players}
          myBank={gameState.myBank}
          myProperties={gameState.myProperties}
          onPay={(cardIds) => resolvePayment(pendingPayment.actionId, cardIds)}
        />
      )}
    </DndProvider>
  );
}
