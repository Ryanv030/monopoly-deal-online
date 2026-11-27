import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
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
import CardBack from '../components/cards/CardBack';
import DropZone from '../components/DropZone';
import PlayCardModal from '../components/PlayCardModal';
import { needsPlayChoice } from '../utils/playChoice';
import PaymentModal from '../components/PaymentModal';
import ActionResponseModal from '../components/ActionResponseModal';
import WildcardMoveModal from '../components/WildcardMoveModal';
import { canDropOnAction, canDropOnDiscard } from '../dnd/dropValidation';
import { ActionType, CardType } from '../../../shared/types';
import type {
  ActionCard,
  AnyCard,
  PlayCardData,
  PropertyColor,
  PropertySet,
  PropertyWildcard,
} from '../../../shared/types';
import { trackRenderCount, logScroll } from '../utils/perfLogger';
import { colorToBg } from '../utils/colors';

const LOG_LINES_SHOWN = 6;

export default function GamePage() {
  trackRenderCount('GamePage');

  const navigate = useNavigate();
  const {
    gameState,
    playerId,
    discarding,
    log,
    playCard,
    discardCard,
    resolvePayment,
    respondToAction,
    flipWildcard,
    skipPlayer,
    leaveGame,
  } = useGameStore();
  const [pendingPlayCard, setPendingPlayCard] = useState<AnyCard | null>(null);
  const [movingWildcard, setMovingWildcard] = useState<{ card: PropertyWildcard; color: PropertyColor } | null>(null);

  // Track scroll performance
  useEffect(() => {
    const handleScroll = () => logScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const gameOver = !!gameState?.winnerId;
  const isMyTurn = gameState?.currentPlayerId === playerId;
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyTurn && hasDrawnCards && !discarding && !gameOver && (gameState?.actionsLeft || 0) > 0;
  const handSize = gameState?.myHand?.length || 0;
  const mustDiscard = isMyTurn && discarding && handSize > 7;

  // Every way of playing a card (button, drag to a zone) comes through here,
  // so a card that needs a target or a color always asks for it first.
  const requestPlay = useCallback((card: AnyCard) => {
    if (!canPlay) return;
    if (needsPlayChoice(card)) {
      setPendingPlayCard(card);
    } else {
      playCard({ cardId: card.id });
    }
  }, [canPlay, playCard]);

  const handleDiscardDrop = useCallback((card: AnyCard) => {
    discardCard(card.id);
  }, [discardCard]);

  const handlePlayConfirm = useCallback((data: Omit<PlayCardData, 'cardId'>) => {
    if (!pendingPlayCard) return;
    playCard({ cardId: pendingPlayCard.id, ...data });
    setPendingPlayCard(null);
  }, [pendingPlayCard, playCard]);

  const handleWildcardClick = useCallback((card: PropertyWildcard, set: PropertySet) => {
    setMovingWildcard({ card, color: set.color });
  }, []);

  const handleLeave = useCallback(() => {
    leaveGame();
    navigate('/');
  }, [leaveGame, navigate]);

  if (!gameState) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-retro-cream font-display text-xl animate-pulse">Loading game...</div>
      </div>
    );
  }

  const currentPlayer = gameState.players.find(p => p.id === playerId);
  const opponents = gameState.players.filter(p => p.id !== playerId);
  const nameOf = (id: string) => gameState.players.find(p => p.id === id)?.name || 'Someone';
  const winner = gameState.players.find(p => p.id === gameState.winnerId);

  // Actions waiting on a player: mine show as a prompt, the rest as a notice
  const pendingActions = gameState.pendingActions || [];
  const myPrompt = gameOver ? undefined : pendingActions.find(a => a.awaitingPlayerId === playerId);
  const waitingOnOthers = pendingActions.filter(a => a.awaitingPlayerId !== playerId);
  const iHaveJustSayNo = gameState.myHand.some(
    c => c.type === CardType.ACTION && (c as ActionCard).actionType === ActionType.JUST_SAY_NO
  );
  const promptIsPayment = !!myPrompt && myPrompt.type === 'payment' && myPrompt.targetPlayerId === playerId;

  // Disconnected players the game is stuck on: it is their turn, or a payment
  // or steal is waiting for their answer
  const holdingUpGame = gameOver
    ? []
    : opponents.filter(p =>
        !p.connected &&
        (p.id === gameState.currentPlayerId || pendingActions.some(a => a.awaitingPlayerId === p.id))
      );

  const opponentCols: Record<number, string> = {
    1: 'lg:grid-cols-2',
    2: 'lg:grid-cols-2',
    3: 'lg:grid-cols-3',
    4: 'lg:grid-cols-2 xl:grid-cols-4',
  };
  const smallPile = 'w-24 h-[134px]';

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="min-h-screen px-3 sm:px-4">
        <div className="max-w-[1400px] mx-auto">
          {/* Always in view: whose turn, plays left, and anything holding up the game */}
          <div className="md:sticky top-0 z-40 -mx-3 sm:-mx-4 px-3 sm:px-4 pt-3 pb-3 bg-retro-mahogany-dark/90 backdrop-blur-sm shadow-[0_6px_16px_rgba(0,0,0,0.35)] mb-4">
            <GameInfo gameState={gameState} myPlayerId={playerId} lastEvent={log[log.length - 1]} />

            {holdingUpGame.map(absent => (
              <div
                key={absent.id}
                role="alert"
                className="mt-2 rounded-xl border-2 border-retro-gold-bright/70 bg-retro-walnut px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-panel"
              >
                <p className="text-retro-cream font-body text-[15px] leading-snug flex-1 min-w-[16rem]">
                  <span className="font-semibold text-retro-gold-text">{absent.name} is disconnected</span>
                  {absent.id === gameState.currentPlayerId
                    ? ' and it is their turn. '
                    : ' and the game is waiting for their answer. '}
                  <span className="text-retro-parchment/80">
                    {absent.id === gameState.currentPlayerId
                      ? 'Moving on ends their turn. Anything they owe is paid for them, money first.'
                      : 'Moving on answers for them: what they owe is paid, money first, and they do not get to say no.'}
                  </span>
                </p>
                <button onClick={() => skipPlayer(absent.id)} className="btn-retro btn-retro-gold px-4 py-2 shrink-0">
                  Move on without {absent.name}
                </button>
              </div>
            ))}

            {waitingOnOthers.length > 0 && !gameOver && (
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {waitingOnOthers.map(action => (
                  <span
                    key={action.actionId}
                    className="text-retro-gold-text bg-retro-walnut border border-retro-gold/40 px-3 py-1 rounded-full font-body text-sm flex items-center gap-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-retro-gold-bright animate-pulse" aria-hidden="true" />
                    Waiting for {nameOf(action.awaitingPlayerId)} to answer {nameOf(action.fromPlayerId)}'s {action.cardName}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Opponents Area */}
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${opponentCols[opponents.length] || 'lg:grid-cols-4'} gap-3 mb-4 items-start`}>
            {opponents.map(opponent => (
              <OpponentArea key={opponent.id} opponent={opponent} />
            ))}
          </div>

          {/* Game Center (Draw/Discard/Action piles) */}
          <div className="game-panel !p-3 mb-4">
            <div className="flex flex-wrap justify-center items-center gap-x-6 gap-y-3">
              {/* Draw Pile */}
              <div className="text-center">
                <CardBack size="small" />
                <p className="text-retro-cream mt-1.5 text-sm font-display tabular-nums">{gameState.drawPileCount} cards</p>
              </div>

              {/* Action Zone */}
              {canPlay && (
                <DropZone
                  onDrop={requestPlay}
                  canDrop={(card) => canDropOnAction(card)}
                  label="Play Action"
                  className="rounded-lg"
                >
                  <div className="text-center">
                    <div className={`${smallPile} bg-retro-walnut/30 rounded-lg border-2 border-dashed border-retro-gold/45 flex items-center justify-center px-2`}>
                      <div className="text-center">
                        <div className="text-2xl mb-1" aria-hidden="true">⚡</div>
                        <span className="text-retro-parchment/80 text-xs font-body leading-tight block">Drop Action Here</span>
                      </div>
                    </div>
                    <p className="text-retro-cream mt-1.5 text-sm font-display">Action Zone</p>
                  </div>
                </DropZone>
              )}

              {/* Discard Pile */}
              {mustDiscard ? (
                <DropZone
                  onDrop={handleDiscardDrop}
                  canDrop={(card) => canDropOnDiscard(card, handSize)}
                  label="Discard"
                  className="rounded-lg"
                >
                  <div className="text-center">
                    {gameState.discardPileTop ? (
                      <div className="ring-2 ring-retro-burgundy rounded-lg">
                        <Card card={gameState.discardPileTop} size="small" />
                      </div>
                    ) : (
                      <div className={`${smallPile} bg-retro-burgundy/20 rounded-lg border-2 border-dashed border-retro-burgundy flex items-center justify-center`}>
                        <span className="text-retro-cream text-xs font-body">Drop to Discard</span>
                      </div>
                    )}
                    <p className="text-retro-cream mt-1.5 text-sm font-display font-bold">Discard Here</p>
                  </div>
                </DropZone>
              ) : (
                gameState.discardPileTop ? (
                  <div className="text-center">
                    <Card card={gameState.discardPileTop} size="small" />
                    <p className="text-retro-cream mt-1.5 text-sm font-display">Discard</p>
                  </div>
                ) : (
                  <div className="text-center">
                    <div className={`${smallPile} bg-retro-walnut/30 rounded-lg border-2 border-dashed border-retro-gold-dark/40 flex items-center justify-center`}>
                      <span className="text-retro-parchment/65 text-xs font-body">Empty</span>
                    </div>
                    <p className="text-retro-parchment/75 mt-1.5 text-sm font-display">Discard</p>
                  </div>
                )
              )}

              {/* What just happened */}
              <div className="w-full sm:w-80 lg:w-96 self-stretch flex flex-col rounded-lg bg-retro-walnut/35 border border-retro-gold-dark/25 px-3 py-2">
                <p className="text-retro-parchment/75 font-display text-xs uppercase tracking-wider mb-1.5">
                  Game log
                </p>
                {log.length === 0 ? (
                  <p className="text-retro-parchment/60 text-sm italic font-body">Nothing yet</p>
                ) : (
                  <ul className="space-y-0.5">
                    {log.slice(-LOG_LINES_SHOWN).map((line, i, shown) => (
                      <li
                        key={`${log.length - shown.length + i}-${line}`}
                        className={`text-sm font-body leading-snug ${
                          i === shown.length - 1 ? 'text-retro-cream font-semibold' : 'text-retro-parchment/75'
                        }`}
                      >
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* My table: properties and bank side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,24rem)] gap-3 mb-4 items-stretch">
            <PlayerProperties
              properties={gameState.myProperties}
              isMyArea={true}
              onPlayCard={requestPlay}
              onWildcardClick={handleWildcardClick}
            />
            <PlayerBank bank={gameState.myBank} />
          </div>

          {/* My hand and controls, docked to the bottom of the screen */}
          <div className="md:sticky bottom-0 z-30 -mx-3 sm:-mx-4 px-3 sm:px-4 pt-2 pb-3 bg-gradient-to-t from-retro-mahogany-dark from-60% to-retro-mahogany-dark/0">
            <div className={`game-panel !p-3 grid grid-cols-1 md:grid-cols-[13rem_minmax(0,1fr)] gap-4 ${
              isMyTurn && !gameOver ? 'turn-glow' : ''
            }`}>
              <div className="flex flex-col gap-2 min-w-0">
                <h3 className="font-display text-retro-cream text-xl font-bold flex items-center gap-2 min-w-0">
                  <span className="truncate">{currentPlayer?.name}</span>
                  {isMyTurn && !gameOver && (
                    <span className="bg-retro-gold-bright text-retro-warm-black text-xs px-2 py-0.5 rounded-full font-display shrink-0">
                      Your Turn
                    </span>
                  )}
                </h3>
                <ActionButtons onPlay={requestPlay} />
              </div>
              <PlayerHand hand={gameState.myHand} />
            </div>
          </div>
        </div>
      </div>

      {/* Choosing a target, color or set for the card being played */}
      {pendingPlayCard && !myPrompt && !gameOver && (
        <PlayCardModal
          key={pendingPlayCard.id}
          card={pendingPlayCard}
          opponents={opponents}
          myProperties={gameState.myProperties}
          doubleRentActive={gameState.doubleRentActive}
          onConfirm={handlePlayConfirm}
          onCancel={() => setPendingPlayCard(null)}
        />
      )}

      {/* Moving a wildcard that is already on the table */}
      {movingWildcard && !myPrompt && !gameOver && (
        <WildcardMoveModal
          card={movingWildcard.card}
          currentColor={movingWildcard.color}
          myProperties={gameState.myProperties}
          onMove={(color) => {
            flipWildcard(movingWildcard.card.id, color);
            setMovingWildcard(null);
          }}
          onCancel={() => setMovingWildcard(null)}
        />
      )}

      {/* Something is waiting on me: a payment, a steal, or a Just Say No */}
      {myPrompt && promptIsPayment && (
        <PaymentModal
          key={myPrompt.actionId}
          payment={myPrompt}
          players={gameState.players}
          myBank={gameState.myBank}
          myProperties={gameState.myProperties}
          canJustSayNo={iHaveJustSayNo}
          onPay={(cardIds) => resolvePayment(myPrompt.actionId, cardIds)}
          onJustSayNo={() => respondToAction(myPrompt.actionId, 'just-say-no')}
        />
      )}

      {myPrompt && !promptIsPayment && playerId && (
        <ActionResponseModal
          key={`${myPrompt.actionId}-${myPrompt.justSayNoCount}`}
          action={myPrompt}
          players={gameState.players}
          myPlayerId={playerId}
          canJustSayNo={iHaveJustSayNo}
          onRespond={(response) => respondToAction(myPrompt.actionId, response)}
        />
      )}

      {/* Game over */}
      {gameOver && (
        <div className="modal-backdrop">
          <div role="dialog" aria-modal="true" className="game-panel modal-panel art-deco-corners max-w-md text-center">
            <div className="modal-body !py-8">
              <p className="modal-eyebrow mb-2">Game over</p>
              <h2 className="font-display text-4xl font-bold text-retro-gold-text mb-3">
                {gameState.winnerId === playerId ? 'You win!' : `${winner?.name || 'Someone'} wins!`}
              </h2>
              {winner && (
                <div className="flex justify-center gap-2 mb-3" aria-hidden="true">
                  {winner.propertySets.filter(s => s.isComplete).map(s => (
                    <span key={s.id} className={`w-8 h-11 rounded-md ring-2 ring-retro-gold-bright shadow-glow-gold ${colorToBg[s.color]}`} />
                  ))}
                </div>
              )}
              <p className="text-retro-parchment/85 font-body mb-6">3 complete property sets.</p>
              <button onClick={handleLeave} className="btn-retro btn-retro-gold px-6 py-3">
                Back to Start
              </button>
            </div>
          </div>
        </div>
      )}
    </DndProvider>
  );
}
