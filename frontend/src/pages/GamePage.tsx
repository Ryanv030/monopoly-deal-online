import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { useGameStore } from '../store/gameStore';
import type { TurnPlay } from '../store/gameStore';
import Card from '../components/Card';
import CardBack from '../components/cards/CardBack';
import DropZone from '../components/DropZone';
import PlayCardModal from '../components/PlayCardModal';
import PaymentModal from '../components/PaymentModal';
import ActionResponseModal from '../components/ActionResponseModal';
import WildcardMoveModal from '../components/WildcardMoveModal';
import ConfirmPane from '../components/confirm/ConfirmPane';
import { confirmSkipped, nameList } from '../components/confirm/sceneData';
import type { Scene, TableCard } from '../components/confirm/sceneData';
import { OpenSetPanel, Seat } from '../components/table/Sets';
import { setCards } from '../components/table/setCards';
import type { SetLook } from '../components/table/setCards';
import ArcHand from '../components/table/ArcHand';
import MyTable from '../components/table/MyTable';
import { GameLog, ThisTurn } from '../components/table/Panes';
import type { PlayStatus } from '../components/table/Panes';
import { playModeFor } from '../utils/playChoice';
import { cardForAction, findOnTable, playLabel } from '../utils/playLabel';
import { canDropOnAction, canDropOnDiscard } from '../dnd/dropValidation';
import { colorDisplayNames, setVar } from '../utils/colors';
import { ActionType, CardType } from '../../../shared/types';
import type {
  ActionCard,
  AnyCard,
  PendingAction,
  PlayCardData,
  PropertySet,
  PropertyWildcard,
} from '../../../shared/types';

const DESIGN_W = 1440;
const DESIGN_H = 900;
const HAND_LIMIT = 7;

type PickMode = 'sly-deal' | 'force-deal' | 'deal-breaker';

/** A steal being picked on the table. Force Deal picks theirs, then mine. */
interface Pick {
  card: AnyCard;
  mode: PickMode;
  theirs?: { playerId: string; tc: TableCard; setId: string };
}

/** A confirm pane: asking, or already playing its scene. */
interface Confirming {
  scene: Scene;
  mode: 'ask' | 'play';
  card?: AnyCard;
  data?: Omit<PlayCardData, 'cardId'>;
  hideSkip?: boolean;
  backLabel?: string;
}

/** The 1440 x 900 table, scaled to fit the window. */
function useStageScale() {
  const calc = () => Math.min(window.innerWidth / DESIGN_W, window.innerHeight / DESIGN_H);
  const [scale, setScale] = useState(calc);
  useEffect(() => {
    const onResize = () => setScale(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}

const isAction = (card: AnyCard, type: ActionType) =>
  card.type === CardType.ACTION && (card as ActionCard).actionType === type;

const tableCard = (card: AnyCard, set: PropertySet): TableCard => ({
  card,
  activeColor: card.type === CardType.PROPERTY_WILDCARD ? set.color : undefined,
});

export default function GamePage() {
  const navigate = useNavigate();
  const {
    gameState,
    playerId,
    roomCode,
    discarding,
    log,
    lastError,
    selectedCard,
    isDrawing,
    canDrawCards,
    turnPlays,
    playCard,
    discardCard,
    drawCards,
    endTurn,
    setDiscarding,
    selectCard,
    resolvePayment,
    respondToAction,
    flipWildcard,
    skipPlayer,
    leaveGame,
  } = useGameStore();
  const scale = useStageScale();

  const [choiceCard, setChoiceCard] = useState<AnyCard | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const [openSet, setOpenSet] = useState<{ ownerId: string; setId: string } | null>(null);
  const [movingWildcard, setMovingWildcard] = useState<{ card: PropertyWildcard; set: PropertySet } | null>(null);
  const [newSetIds, setNewSetIds] = useState<string[]>([]);
  // How each of my actions this turn ended, by the card that started it
  const [outcomes, setOutcomes] = useState<Record<string, { done: number; blocked: number }>>({});
  const lastActionCard = useRef<string | null>(null);
  const actionCard = useRef<Record<string, string>>({});
  const lastAwaiting = useRef<Record<string, string>>({});

  const me = playerId ?? '';
  const players = useMemo(() => gameState?.players ?? [], [gameState?.players]);
  const pending = useMemo(() => gameState?.pendingActions ?? [], [gameState?.pendingActions]);
  const nameOf = useCallback((id: string) => players.find(p => p.id === id)?.name || 'Someone', [players]);
  const gameOver = !!gameState?.winnerId;
  const isMyTurn = gameState?.currentPlayerId === me;
  const drawn = !!gameState?.cardsDrawnThisTurn;
  const actionsLeft = gameState?.actionsLeft ?? 0;
  const hand = useMemo(() => gameState?.myHand ?? [], [gameState?.myHand]);
  const mySets = useMemo(() => gameState?.myProperties ?? [], [gameState?.myProperties]);
  const opponents = players.filter(p => p.id !== me);

  // My own action still waiting on someone: the hand stays locked until it is answered
  const mineWaiting = pending.filter(a => a.fromPlayerId === me && a.awaitingPlayerId !== me);
  const myPrompt = gameOver ? undefined : pending.find(a => a.awaitingPlayerId === me);
  const handLocked = !!pick || !!confirming || pending.some(a => a.fromPlayerId === me);
  const canPlay = isMyTurn && drawn && !discarding && !gameOver && actionsLeft > 0 && !handLocked;
  const mustDiscard = isMyTurn && discarding && hand.length > HAND_LIMIT;
  const deciding = new Set(pending.map(a => a.awaitingPlayerId));
  const iHaveJustSayNo = hand.some(c => isAction(c, ActionType.JUST_SAY_NO));

  // --- following my actions to the end, for This turn and the NEW label ---
  useEffect(() => {
    const seen = actionCard.current;
    const awaiting = lastAwaiting.current;
    for (const a of pending) {
      if (a.fromPlayerId !== me) continue;
      if (!seen[a.actionId] && lastActionCard.current) seen[a.actionId] = lastActionCard.current;
      awaiting[a.actionId] = a.awaitingPlayerId;
    }
    for (const actionId of Object.keys(awaiting)) {
      if (pending.some(a => a.actionId === actionId)) continue;
      const cardId = seen[actionId];
      const blocked = awaiting[actionId] === me;
      delete awaiting[actionId];
      if (!cardId) continue;
      setOutcomes(o => {
        const cur = o[cardId] ?? { done: 0, blocked: 0 };
        return { ...o, [cardId]: blocked ? { ...cur, blocked: cur.blocked + 1 } : { ...cur, done: cur.done + 1 } };
      });
    }
  }, [pending, me]);

  // A steal that went through: mark the set it landed in
  const prevMine = useRef<PendingAction[]>([]);
  useEffect(() => {
    const gone = prevMine.current.filter(a => !pending.some(p => p.actionId === a.actionId));
    prevMine.current = pending.filter(a => a.fromPlayerId === me);
    const landed = gone
      .filter(a => a.type !== 'payment' && lastAwaiting.current[a.actionId] !== me)
      .map(a => mySets.find(s => s.id === a.setId || s.properties.some(c => c.id === a.targetCardId))?.id)
      .filter((id): id is string => !!id);
    if (landed.length === 0) return;
    setNewSetIds(ids => [...ids, ...landed]);
    const t = setTimeout(() => setNewSetIds(ids => ids.filter(id => !landed.includes(id))), 6000);
    return () => clearTimeout(t);
  }, [pending, mySets, me]);

  // A pick can't outlive the turn or the card
  useEffect(() => {
    if (pick && (!isMyTurn || !hand.some(c => c.id === pick.card.id))) setPick(null);
  }, [pick, isMyTurn, hand]);

  // Escape backs out of a pick; a click away closes an open set
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || confirming) return;
      if (openSet) setOpenSet(null);
      else setPick(null);
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.rt-openset, .rt-miniset, .rt-myset, .ui-backdrop')) setOpenSet(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [confirming, openSet]);

  // --- playing cards ---
  const send = useCallback((card: AnyCard, data: Omit<PlayCardData, 'cardId'> = {}) => {
    if (!gameState) return;
    if (card.type === CardType.ACTION || card.type === CardType.RENT) lastActionCard.current = data.playAsMoney ? null : card.id;
    const label = playLabel(card, data, { players: gameState.players, mySets: gameState.myProperties, doubleRent: gameState.doubleRentActive });
    playCard({ cardId: card.id, ...data }, label);
  }, [gameState, playCard]);

  /** Confirm, then play: or play at once with the scene, if the player turned the question off. */
  const confirmThenPlay = useCallback((card: AnyCard, data: Omit<PlayCardData, 'cardId'>, scene: Scene) => {
    if (confirmSkipped()) {
      send(card, data);
      setPick(null);
      setConfirming({ scene, mode: 'play' });
    } else {
      setConfirming({ scene, mode: 'ask', card, data });
    }
    setOpenSet(null);
  }, [send]);

  const otherNames = opponents.map(o => o.name);

  const requestPlay = useCallback((card: AnyCard) => {
    if (!canPlay) return;
    if (isAction(card, ActionType.JUST_SAY_NO)) return;
    const mode = playModeFor(card);
    selectCard(null);
    if (mode === 'sly-deal' || mode === 'force-deal' || mode === 'deal-breaker') {
      setPick({ card, mode });
      setOpenSet(null);
    } else if (mode) {
      setChoiceCard(card);
    } else if (isAction(card, ActionType.ITS_MY_BIRTHDAY)) {
      confirmThenPlay(card, {}, { kind: 'bday', action: card, payers: otherNames, amount: 2 });
    } else {
      send(card);
    }
  }, [canPlay, selectCard, confirmThenPlay, otherNames, send]);

  const bankCard = useCallback((card: AnyCard) => {
    if (!canPlay) return;
    send(card, card.type === CardType.MONEY ? {} : { playAsMoney: true });
  }, [canPlay, send]);

  // Rent, Debt Collector, wildcards and buildings: the choice pane comes first
  const handleChoice = (data: Omit<PlayCardData, 'cardId'>) => {
    const card = choiceCard;
    setChoiceCard(null);
    if (!card || !gameState) return;
    const mode = playModeFor(card);
    if (mode === 'rent' && data.rentColor) {
      const best = mySets.filter(s => s.color === data.rentColor).reduce((m, s) => Math.max(m, s.rentValue), 0);
      const doubled = gameState.doubleRentActive;
      confirmThenPlay(card, data, {
        kind: 'rent',
        action: card,
        payers: data.targetPlayerId ? [nameOf(data.targetPlayerId)] : otherNames,
        amount: best * (doubled ? 2 : 1),
        color: data.rentColor,
        doubled,
      });
    } else if (mode === 'debt-collector' && data.targetPlayerId) {
      confirmThenPlay(card, data, { kind: 'dc', action: card, toName: nameOf(data.targetPlayerId), amount: 5 });
    } else {
      send(card, data);
    }
  };

  // --- picking a steal on the table ---
  const pickTheirs = (ownerId: string, set: PropertySet, card: AnyCard) => {
    if (!pick) return;
    const tc = tableCard(card, set);
    if (pick.mode === 'sly-deal') {
      confirmThenPlay(pick.card, { targetPlayerId: ownerId, targetCardId: card.id },
        { kind: 'sly', action: pick.card, target: tc, fromName: nameOf(ownerId), setColor: set.color });
    } else if (pick.mode === 'force-deal') {
      setPick({ ...pick, theirs: { playerId: ownerId, tc, setId: set.id } });
      setOpenSet(null);
    }
  };

  const pickMine = (set: PropertySet, card: AnyCard) => {
    if (!pick?.theirs) return;
    confirmThenPlay(pick.card, { targetPlayerId: pick.theirs.playerId, targetCardId: pick.theirs.tc.card.id, myCardId: card.id },
      { kind: 'fd', action: pick.card, mine: tableCard(card, set), theirs: pick.theirs.tc, theirName: nameOf(pick.theirs.playerId) });
  };

  const takeSet = (ownerId: string, set: PropertySet) => {
    if (!pick) return;
    confirmThenPlay(pick.card, { targetPlayerId: ownerId, propertySetId: set.id },
      { kind: 'db', action: pick.card, cards: setCards(set).map(c => tableCard(c, set)), setColor: set.color, fromName: nameOf(ownerId) });
  };

  const pickingTheirs = !!pick && !(pick.mode === 'force-deal' && pick.theirs);
  const pickingMine = pick?.mode === 'force-deal' && !!pick.theirs;
  const stealable = (s: PropertySet) => !s.isComplete && setCards(s).length > 0;

  // What a set looks like on an opponent's seat right now
  const atStake = (s: PropertySet) =>
    pending.some(a => (a.type === 'deal-breaker' && a.setId === s.id) ||
      (a.targetCardId && setCards(s).some(c => c.id === a.targetCardId)));
  const theirLook = (s: PropertySet): SetLook => {
    if (pickingTheirs && pick) {
      if (pick.mode === 'deal-breaker') return s.isComplete ? 'target' : 'dimmed';
      return stealable(s) ? 'target' : 'dimmed';
    }
    if (pickingMine) return 'dimmed';
    return atStake(s) ? 'at-stake' : 'normal';
  };
  const theirTag = (s: PropertySet) =>
    pickingTheirs && pick?.mode !== 'deal-breaker' && s.isComplete ? 'Full set' : s.isComplete ? 'Full' : null;
  const myLook = (s: PropertySet): SetLook => {
    if (pickingMine) return stealable(s) ? 'target' : 'dimmed';
    if (newSetIds.includes(s.id)) return 'new';
    return atStake(s) ? 'at-stake' : 'normal';
  };

  const toggleSet = (ownerId: string, setId: string) => {
    setOpenSet(o => (o?.ownerId === ownerId && o.setId === setId ? null : { ownerId, setId }));
  };

  const theirPanel = (ownerId: string) => {
    if (!openSet || openSet.ownerId !== ownerId) return null;
    const set = players.find(p => p.id === ownerId)?.propertySets.find(s => s.id === openSet.setId);
    if (!set) return null;
    const close = () => setOpenSet(null);
    if (pickingTheirs && pick?.mode === 'deal-breaker' && set.isComplete) {
      return (
        <OpenSetPanel
          set={set}
          onClose={close}
          footer={<>
            <span>Takes the whole set, houses and hotels too.</span>
            <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={() => takeSet(ownerId, set)}>Take this set</button>
          </>}
        />
      );
    }
    if (pickingTheirs && pick && pick.mode !== 'deal-breaker' && stealable(set)) {
      return (
        <OpenSetPanel
          set={set}
          onClose={close}
          pickable={() => true}
          onPick={card => pickTheirs(ownerId, set, card)}
          footer={<span>Click the card to take.</span>}
        />
      );
    }
    return <OpenSetPanel set={set} onClose={close} />;
  };

  const myPanel = (set: PropertySet) => {
    const close = () => setOpenSet(null);
    if (pickingMine && stealable(set)) {
      return (
        <OpenSetPanel set={set} below={false} onClose={close} pickable={() => true} onPick={card => pickMine(set, card)}
          footer={<span>Click the card to give in return.</span>} />
      );
    }
    const canMove = isMyTurn && !handLocked && !gameOver;
    const wild = (c: AnyCard) => c.type === CardType.PROPERTY_WILDCARD && (c as PropertyWildcard).colors.length > 1;
    return (
      <OpenSetPanel
        set={set}
        below={false}
        onClose={close}
        pickable={canMove ? wild : undefined}
        onPick={card => { setMovingWildcard({ card: card as PropertyWildcard, set }); close(); }}
        footer={canMove && set.properties.some(wild) ? <span>Click a wildcard to move it. It doesn't use a play.</span> : undefined}
      />
    );
  };

  // --- answering someone else ---
  const myJustSayNo = hand.find(c => isAction(c, ActionType.JUST_SAY_NO));
  const sayNo = (action: PendingAction) => {
    respondToAction(action.actionId, 'just-say-no');
    if (!myJustSayNo) return;
    const iAmTarget = action.targetPlayerId === me;
    const other = nameOf(iAmTarget ? action.fromPlayerId : action.targetPlayerId);
    const lost = iAmTarget ? findOnTable(mySets, action.targetCardId) : null;
    const after = !iAmTarget
      ? `Your ${action.cardName} goes ahead unless ${other} has another Just Say No.`
      : action.type === 'payment'
        ? `You don't pay. ${other} has a moment to answer with their own Just Say No.`
        : `${lost && lost.card.type === CardType.PROPERTY ? lost.card.name : action.type === 'deal-breaker' ? 'Your set' : 'Your card'} stays with you. ${other} has a moment to answer with their own Just Say No.`;
    setConfirming({
      mode: 'play',
      hideSkip: true,
      scene: {
        kind: 'jsn',
        action: myJustSayNo,
        incoming: cardForAction(iAmTarget ? action.cardName : 'Just Say No'),
        fromName: other,
        title: `Say no to ${action.cardName}?`,
        body: '',
        after,
      },
    });
  };

  const handleLeave = () => {
    leaveGame();
    navigate('/');
  };

  const handClick = (card: AnyCard) => {
    if (mustDiscard) discardCard(card.id);
    else selectCard(card.id === selectedCard?.id ? null : card);
  };

  // --- This turn ---
  const plays: TurnPlay[] = isMyTurn && turnPlays.turn === gameState?.turnNumber ? turnPlays.plays : [];
  const statusOf = (play: TurnPlay): PlayStatus => {
    // The effect that links an action to its card runs after this render, so a new action falls back to the last card sent
    const cardOf = (a: PendingAction) => actionCard.current[a.actionId] ?? (a.fromPlayerId === me ? lastActionCard.current : null);
    const live = pending.filter(a => cardOf(a) === play.cardId);
    const others = live.filter(a => a.awaitingPlayerId !== me).map(a => nameOf(a.awaitingPlayerId));
    if (others.length) return { kind: 'waiting', name: others.length > 1 ? `${others.length}` : others[0] };
    if (live.length) return { kind: 'blocked' };
    const o = outcomes[play.cardId];
    return o && o.blocked > 0 && o.done === 0 ? { kind: 'blocked' } : { kind: 'done' };
  };

  if (!gameState) {
    return (
      <div className="rt-viewport grid place-items-center">
        <p className="text-[var(--emerald-dark-11)] text-lg animate-pulse">Loading the table…</p>
      </div>
    );
  }

  const winner = players.find(p => p.id === gameState.winnerId);
  const current = players.find(p => p.id === gameState.currentPlayerId);
  const promptIsPayment = !!myPrompt && myPrompt.type === 'payment' && myPrompt.targetPlayerId === me;
  const holdingUpGame = gameOver
    ? []
    : opponents.filter(p => !p.connected && (p.id === gameState.currentPlayerId || pending.some(a => a.awaitingPlayerId === p.id)));
  const othersWaiting = pending.filter(a => a.fromPlayerId !== me && a.awaitingPlayerId !== me);

  // --- the centre pill: whose turn, a step in progress, or a wait ---
  const pips = (left: number) => (
    <span className="rt-pips" aria-hidden="true">
      {[0, 1, 2].map(i => <i key={i} className={i < left ? 'on' : ''} />)}
    </span>
  );
  const stepPill = (title: string, sub: string, action?: ReactNode, dot = false) => (
    <div className="rt-step ui-pane" role="status">
      {dot && <span className="rt-dot" aria-hidden="true" />}
      <div className="min-w-0"><strong>{title}</strong><span>{sub}</span></div>
      {action}
    </div>
  );
  let pill: ReactNode = null;
  if (gameOver) {
    pill = null;
  } else if (pick) {
    const name = pick.mode === 'sly-deal' ? 'Sly Deal' : pick.mode === 'force-deal' ? 'Forced Deal' : 'Deal Breaker';
    const cancel = <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => { setPick(null); setOpenSet(null); }}>Cancel</button>;
    const anyStealable = opponents.some(o => o.propertySets.some(stealable));
    const anyFull = opponents.some(o => o.propertySets.some(s => s.isComplete));
    if (pick.mode === 'deal-breaker') {
      pill = anyFull
        ? stepPill('Deal Breaker · pick a full set to take', 'Click a full set to open it.', cancel)
        : stepPill('Deal Breaker · nothing to take', 'No one has a full set yet. You can bank the card instead.', cancel);
    } else if (!anyStealable) {
      pill = stepPill(`${name} · nothing to take`, 'No one has a property outside a full set. You can bank the card instead.', cancel);
    } else if (pick.mode === 'force-deal' && !mySets.some(stealable)) {
      pill = stepPill('Forced Deal · nothing to give', 'You need a property outside a full set to swap.', cancel);
    } else if (pickingMine && pick.theirs) {
      pill = stepPill(`Forced Deal · now pick one of yours`, `You take ${pick.theirs.tc.card.type === CardType.PROPERTY ? pick.theirs.tc.card.name : 'their card'}. Click one of your sets to pick what they get.`, cancel);
    } else {
      pill = stepPill(`${name} · pick a property ${pick.mode === 'sly-deal' ? 'to steal' : 'to take'}`, 'Full sets are safe. Click a set to open it.', cancel);
    }
  } else if (mineWaiting.length > 0) {
    const names = nameList([...new Set(mineWaiting.map(a => nameOf(a.awaitingPlayerId)))]);
    const pay = mineWaiting.every(a => a.type === 'payment' && a.justSayNoCount === 0);
    pill = stepPill(
      pay ? `Waiting for ${names} to pay` : `Waiting for ${names} to answer`,
      pay ? 'They pick how to pay, or play Just Say No. Your hand unlocks when they do.' : 'They can accept, or play Just Say No. Your hand unlocks when they do.',
      undefined,
      true,
    );
  } else if (mustDiscard) {
    const n = hand.length - HAND_LIMIT;
    pill = stepPill(`Discard ${n} more card${n > 1 ? 's' : ''}`, 'Click cards in your hand. Your turn ends when you are down to 7.');
  } else if (isMyTurn) {
    pill = (
      <div className="rt-pill ui-pane" role="status">
        <span className="ui-badge">Your turn</span>
        <span className="rt-pill-text">{drawn ? `${actionsLeft} play${actionsLeft === 1 ? '' : 's'} left` : 'Draw to start'}</span>
        {drawn && pips(actionsLeft)}
      </div>
    );
  } else if (current) {
    pill = (
      <div className="rt-pill ui-pane" role="status">
        <span className="ui-badge">{current.name}'s turn</span>
        <span className="rt-pill-text">{drawn ? `${actionsLeft} play${actionsLeft === 1 ? '' : 's'} left` : 'Drawing'}</span>
        {drawn && pips(actionsLeft)}
      </div>
    );
  }

  // --- controls, bottom right ---
  const selectedIsJsn = !!selectedCard && isAction(selectedCard, ActionType.JUST_SAY_NO);
  const bankable = !!selectedCard && selectedCard.type !== CardType.MONEY &&
    (selectedCard.type === CardType.ACTION || selectedCard.type === CardType.RENT) && selectedCard.value > 0;
  const overLimit = hand.length > HAND_LIMIT;
  const controls = gameOver ? null : (
    <div className="rt-controls">
      {isMyTurn && (canDrawCards || isDrawing) && (
        <button type="button" className="ui-btn ui-btn-felt" onClick={drawCards} disabled={isDrawing || !canDrawCards}>
          {isDrawing ? 'Drawing…' : `Draw ${hand.length === 0 ? 5 : 2} cards`}
        </button>
      )}
      {canPlay && !selectedIsJsn && (
        <button
          type="button"
          className="ui-btn ui-btn-felt"
          disabled={!selectedCard}
          title={selectedCard ? undefined : 'Pick a card in your hand, or drag it onto the table'}
          onClick={() => selectedCard && requestPlay(selectedCard)}
        >
          {bankable ? 'Play as action' : 'Play card'}
        </button>
      )}
      {canPlay && (bankable || selectedCard?.type === CardType.MONEY) && selectedCard && (
        <button type="button" className="ui-btn ui-btn-dark" onClick={() => bankCard(selectedCard)}>
          Bank ${selectedCard.value}M
        </button>
      )}
      {isMyTurn && drawn && discarding && actionsLeft > 0 && (
        <button type="button" className="ui-btn ui-btn-dark" onClick={() => setDiscarding(false)}>Keep playing</button>
      )}
      {isMyTurn && drawn && !discarding && (
        <button
          type="button"
          className="ui-btn ui-btn-dark"
          disabled={handLocked}
          title={handLocked ? 'Finish your action first' : undefined}
          onClick={() => (overLimit ? setDiscarding(true) : endTurn())}
        >
          {overLimit ? `End turn · discard ${hand.length - HAND_LIMIT}` : 'End turn'}
        </button>
      )}
    </div>
  );

  // The card in the centre slot: the one being played, while it is picked and confirmed
  const slotCard = confirming?.card ?? pick?.card ?? null;

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="rt-viewport">
        <div className="rt-stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` } as CSSProperties}>
          <div className="rt-top" aria-hidden="true" />

          <header className="rt-brand">
            <b>Deal</b>
            {roomCode && <span className="rt-room">Room {roomCode}</span>}
          </header>

          {lastError && <div className="rt-toast" role="alert">{lastError}</div>}

          {holdingUpGame.length > 0 && (
            <div className="rt-alerts">
              {holdingUpGame.map(absent => (
                <div key={absent.id} role="alert" className="rt-alert ui-pane">
                  <p>
                    <b>{absent.name} is disconnected</b>
                    {absent.id === gameState.currentPlayerId
                      ? ' and it is their turn. Moving on ends their turn. Anything they owe is paid for them, money first.'
                      : ' and the game is waiting for their answer. Moving on answers for them: what they owe is paid, money first, and they do not get to say no.'}
                  </p>
                  <button type="button" onClick={() => skipPlayer(absent.id)} className="ui-btn ui-btn-primary ui-btn-sm">
                    Move on without {absent.name}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rt-seats">
            {opponents.map(o => (
              <Seat
                key={o.id}
                player={o}
                isTurn={o.id === gameState.currentPlayerId}
                deciding={deciding.has(o.id)}
                openSetId={openSet?.ownerId === o.id ? openSet.setId : null}
                lookOf={theirLook}
                tagOf={theirTag}
                onToggleSet={setId => toggleSet(o.id, setId)}
                panel={theirPanel(o.id)}
              />
            ))}
          </div>

          <div className="rt-centre">
            <div className="rt-piles">
              <div className="rt-pile">
                <CardBack size="small" />
                <span className="rt-pile-count" aria-label={`${gameState.drawPileCount} cards left to draw`}>{gameState.drawPileCount}</span>
              </div>
              {canPlay ? (
                <DropZone onDrop={requestPlay} canDrop={canDropOnAction} label="Play it">
                  <div className="rt-slot">Play here</div>
                </DropZone>
              ) : slotCard ? (
                <Card card={slotCard} size="small" />
              ) : (
                <div className="rt-slot" aria-hidden="true" />
              )}
              {mustDiscard ? (
                <DropZone onDrop={c => discardCard(c.id)} canDrop={c => canDropOnDiscard(c, hand.length)} label="Discard">
                  {gameState.discardPileTop
                    ? <Card card={gameState.discardPileTop} size="small" />
                    : <div className="rt-slot is-discard">Discard</div>}
                </DropZone>
              ) : gameState.discardPileTop ? (
                <Card card={gameState.discardPileTop} size="small" />
              ) : (
                <div className="rt-slot">Discard</div>
              )}
            </div>
            {pill}
            {othersWaiting.length > 0 && !gameOver && (
              <p className="rt-others">
                {othersWaiting.map(a => `Waiting for ${nameOf(a.awaitingPlayerId)} to answer ${nameOf(a.fromPlayerId)}'s ${a.cardName}`).join(' · ')}
              </p>
            )}
            {isMyTurn && drawn && gameState.doubleRentActive && !pick && (
              <p className="rt-others">Double The Rent is in play. Your next rent card is doubled.</p>
            )}
          </div>

          <MyTable
            sets={mySets}
            bank={gameState.myBank}
            canPlay={canPlay}
            onPlay={requestPlay}
            onBank={bankCard}
            openSetId={openSet?.ownerId === me ? openSet.setId : null}
            onToggleSet={setId => toggleSet(me, setId)}
            lookOf={myLook}
            panelFor={myPanel}
          />

          <ArcHand
            hand={hand}
            selectedId={canPlay ? selectedCard?.id ?? null : null}
            draggable={canPlay}
            locked={handLocked}
            clickable={isMyTurn && !gameOver}
            discarding={mustDiscard}
            onCardClick={handClick}
          />

          <GameLog log={log} />
          {isMyTurn && drawn && !gameOver && <ThisTurn plays={plays} statusOf={statusOf} />}
          {controls}
        </div>
      </div>

      {choiceCard && !myPrompt && !gameOver && (
        <PlayCardModal
          key={choiceCard.id}
          card={choiceCard}
          opponents={opponents}
          myProperties={mySets}
          doubleRentActive={gameState.doubleRentActive}
          confirmFollows={!confirmSkipped()}
          onConfirm={handleChoice}
          onCancel={() => setChoiceCard(null)}
        />
      )}

      {movingWildcard && !myPrompt && !gameOver && (
        <WildcardMoveModal
          card={movingWildcard.card}
          currentColor={movingWildcard.set.color}
          myProperties={mySets}
          onMove={color => {
            flipWildcard(movingWildcard.card.id, color);
            setMovingWildcard(null);
          }}
          onCancel={() => setMovingWildcard(null)}
        />
      )}

      {myPrompt && promptIsPayment && !confirming && (
        <PaymentModal
          key={myPrompt.actionId}
          payment={myPrompt}
          players={players}
          myBank={gameState.myBank}
          myProperties={mySets}
          canJustSayNo={iHaveJustSayNo}
          onPay={cardIds => resolvePayment(myPrompt.actionId, cardIds)}
          onJustSayNo={() => sayNo(myPrompt)}
        />
      )}

      {myPrompt && !promptIsPayment && !confirming && (
        <ActionResponseModal
          key={`${myPrompt.actionId}-${myPrompt.justSayNoCount}`}
          action={myPrompt}
          players={players}
          myPlayerId={me}
          canJustSayNo={iHaveJustSayNo}
          onRespond={response => (response === 'just-say-no' ? sayNo(myPrompt) : respondToAction(myPrompt.actionId, response))}
        />
      )}

      {confirming && (
        <ConfirmPane
          key={confirming.scene.kind + (confirming.card?.id ?? '')}
          scene={confirming.scene}
          playsLeft={actionsLeft}
          mode={confirming.mode}
          hideSkip={confirming.hideSkip}
          onConfirm={() => {
            if (confirming.card) send(confirming.card, confirming.data);
            setPick(null);
          }}
          onBack={() => setConfirming(null)}
          onDone={() => setConfirming(null)}
        />
      )}

      {gameOver && (
        <div className="ui-backdrop">
          <div role="dialog" aria-modal="true" aria-labelledby="game-over-title" className="ui-dialog ui-pane max-w-md text-center">
            <p className="ui-eyebrow">Game over</p>
            <h3 id="game-over-title" className="!text-3xl !leading-tight">
              {gameState.winnerId === me ? 'You win!' : `${winner?.name || 'Someone'} wins!`}
            </h3>
            {winner && (
              <div className="flex justify-center gap-2 my-3" aria-hidden="true">
                {winner.propertySets.filter(s => s.isComplete).map(s => (
                  <span key={s.id} className="w-8 h-11 rounded-md" style={{ background: setVar(s.color) }} title={colorDisplayNames[s.color]} />
                ))}
              </div>
            )}
            <p>3 full property sets.</p>
            <div className="ui-dialog-foot !justify-center">
              <button type="button" onClick={handleLeave} className="ui-btn ui-btn-primary">Back to start</button>
            </div>
          </div>
        </div>
      )}
    </DndProvider>
  );
}
