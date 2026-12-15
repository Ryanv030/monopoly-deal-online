import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TipLink from '../components/TipLink';
import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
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
import Taunts from '../components/table/Taunts';
import MobileTable from '../components/table/MobileTable';
import MyTable from '../components/table/MyTable';
import { GameLog, ThisTurn } from '../components/table/Panes';
import type { PlayStatus } from '../components/table/Panes';
import { scoreboard } from '../utils/scoreboard';
import { playModeFor } from '../utils/playChoice';
import { applyHandOrder, loadHandOrder, moveInHand, saveHandOrder } from '../utils/handOrder';
import {
  playJustSayNoSound,
  playPaymentDueSound,
  playStealSound,
  playTurnChime,
  setSoundOn,
  soundOn,
  unlockSound,
} from '../utils/sound';
import { ACTION_NAMES, cardForAction, findOnTable, playLabel } from '../utils/playLabel';
import { canDropOnAction, canDropOnDiscard } from '../dnd/dropValidation';
import { colorDisplayNames, setVar } from '../utils/colors';
import { ActionType, CardType } from '../../../shared/types';
import type {
  ActionCard,
  AnyCard,
  FinishedAction,
  PendingAction,
  PlayCardData,
  PropertySet,
  PropertyWildcard,
} from '../../../shared/types';
import { money } from '../utils/edition';

/** The scene for a steal or swap played on me, from my side of the table. */
function hitScene(f: FinishedAction, by: string): Scene {
  const moved = f.moved!;
  const action = cardForAction(f.type === 'sly-deal' ? 'Sly Deal' : f.type === 'force-deal' ? 'Forced Deal' : 'Deal Breaker');
  if (f.type === 'deal-breaker') {
    return { kind: 'db', action, cards: moved.taken, setColor: moved.setColor ?? moved.taken[0].activeColor ?? 'BROWN', fromName: 'you', against: by };
  }
  if (f.type === 'force-deal' && moved.given) {
    return { kind: 'fd', action, mine: moved.taken[0], theirs: moved.given, theirName: by, against: by };
  }
  const taken = moved.taken[0];
  const color = taken.activeColor ?? ('color' in taken.card ? (taken.card as { color: PropertySet['color'] }).color : 'BROWN');
  return { kind: 'sly', action, target: taken, fromName: 'you', setColor: color, against: by };
}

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

/**
 * What a confirm pane waits on before its scene plays: my card going out and
 * every answer to it coming back, or the answer to my Just Say No.
 */
type Watch =
  | { kind: 'play'; cardId: string; cardName: string; seen: string[] }
  | { kind: 'jsn'; actionId: string; count: number; asTarget: boolean; cardName: string; seen: string[] };

type WatchState =
  | { s: 'waiting'; title: string; body: string }
  | { s: 'go' }
  | { s: 'blocked'; by: string; what: string; after: string }
  | { s: 'close' };

/** A confirm pane: asking, or already playing its scene. */
interface Confirming {
  scene: Scene;
  mode: 'ask' | 'play';
  card?: AnyCard;
  data?: Omit<PlayCardData, 'cardId'>;
  hideSkip?: boolean;
  backLabel?: string;
  watch?: Watch;
  /** The play has gone to the server. */
  sent?: boolean;
}

/** Why Double The Rent can't be played right now, or the rent cards it could go with. */
type DoubleRentHelp = { reason: string } | { rents: AnyCard[] };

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

const actionName = (card: AnyCard) =>
  card.type === CardType.ACTION ? ACTION_NAMES[(card as ActionCard).actionType] : 'Rent';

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
    playAgain,
    clearError,
  } = useGameStore();
  const scale = useStageScale();
  const [compactQuery] = useState(() => window.matchMedia('(max-width: 960px), (max-height: 540px) and (pointer: coarse)'));
  const [compact, setCompact] = useState(compactQuery.matches);
  useEffect(() => {
    const update = () => setCompact(compactQuery.matches);
    compactQuery.addEventListener('change', update);
    return () => compactQuery.removeEventListener('change', update);
  }, [compactQuery]);
  const [showGroup, setShowGroup] = useState(false);
  const refreshAuthUser = useAuthStore(s => s.refreshUser);

  const [choiceCard, setChoiceCard] = useState<AnyCard | null>(null);
  // The rent pane was opened from Double The Rent, so doubling starts ticked
  const [startDoubled, setStartDoubled] = useState(false);
  const [doubleHelp, setDoubleHelp] = useState<DoubleRentHelp | null>(null);
  const [handOrder, setHandOrder] = useState<string[]>(() => loadHandOrder(roomCode));
  const tauntDialog = useRef<HTMLDialogElement>(null);
  const [sound, setSound] = useState(soundOn);
  const [pick, setPick] = useState<Pick | null>(null);
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  // Keep the result timer running across rotation and incoming table updates.
  const closeConfirmation = useCallback(() => setConfirming(null), []);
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
  const shownHand = useMemo(() => applyHandOrder(hand, handOrder), [hand, handOrder]);
  const finished = useMemo<FinishedAction[]>(() => gameState?.finishedActions ?? [], [gameState?.finishedActions]);
  const moveHandCard = useCallback((cardId: string, toCardId: string) => {
    const ids = moveInHand(shownHand, cardId, toCardId);
    setHandOrder(ids);
    saveHandOrder(roomCode, ids);
  }, [shownHand, roomCode]);
  const mySets = useMemo(() => gameState?.myProperties ?? [], [gameState?.myProperties]);
  const opponents = players.filter(p => p.id !== me);

  // My own action still waiting on someone: the hand stays locked until it is answered
  const mineWaiting = pending.filter(a => a.fromPlayerId === me && a.awaitingPlayerId !== me);
  const myPrompt = gameOver ? undefined : pending.find(a => a.awaitingPlayerId === me);
  const awaitingResponse = pending.some(a => a.fromPlayerId === me);
  const handLocked = !!pick || !!confirming || awaitingResponse;
  const playAllowed = isMyTurn && drawn && !discarding && !gameOver && actionsLeft > 0 && !myPrompt && !awaitingResponse;
  const canPlay = playAllowed && !pick && !confirming;
  // Once all 3 plays are used, a player holding more than 7 cards must discard to finish their turn
  const autoDiscarding = isMyTurn && drawn && actionsLeft === 0 && !handLocked && !gameOver && hand.length > HAND_LIMIT;
  const mustDiscard = isMyTurn && (discarding || autoDiscarding) && hand.length > HAND_LIMIT;
  const deciding = new Set(pending.map(a => a.awaitingPlayerId));
  const iHaveJustSayNo = hand.some(c => isAction(c, ActionType.JUST_SAY_NO));

  // Tracks when an action/steal sound finishes so the turn chime doesn't talk over it
  const soundBusyUntil = useRef(0);
  const markSound = useCallback((ms: number) => {
    if (ms > 0) soundBusyUntil.current = Math.max(soundBusyUntil.current, Date.now() + ms + 120);
  }, []);

  // --- a steal or swap that went through against me: show what moved ---
  // Without this the cards just change on the table when I held no Just Say No.
  const seenFinished = useRef<Set<string> | null>(null);
  const counterPromptedActions = useRef<Set<string>>(new Set());
  const [hits, setHits] = useState<Scene[]>([]);
  useEffect(() => {
    if (!gameState) return;
    if (!seenFinished.current) {
      // What had already happened when the page opened is old news
      seenFinished.current = new Set(finished.map(f => f.actionId));
      return;
    }
    const seen = seenFinished.current;
    const fresh = finished.filter(f => !seen.has(f.actionId));
    fresh.forEach(f => seen.add(f.actionId));
    if (fresh.length === 0) return;

    // Distinct sound effects for Sly Deal, Forced Deal, Deal Breaker, and Just Say No
    let effectPlayed = false;
    for (const f of fresh) {
      if (effectPlayed) break;
      if (f.outcome === 'done' && (f.type === 'sly-deal' || f.type === 'force-deal' || f.type === 'deal-breaker')) {
        markSound(playStealSound(f.type));
        effectPlayed = true;
      } else if (f.outcome === 'blocked') {
        const iLetItGo = f.fromPlayerId === me && counterPromptedActions.current.has(f.actionId);
        if (!iLetItGo) {
          markSound(playJustSayNoSound());
          effectPlayed = true;
        }
      }
    }
    fresh.forEach(f => counterPromptedActions.current.delete(f.actionId));

    const mine = fresh.filter(f => f.outcome === 'done' && f.targetPlayerId === me && f.moved && f.moved.taken.length > 0);
    if (mine.length === 0) return;
    setHits(h => [...h, ...mine.map(f => hitScene(f, nameOf(f.fromPlayerId)))]);
    // The card I got in a Forced Deal is marked where it landed
    const landed = mine
      .map(f => f.moved?.given && mySets.find(s => s.properties.some(c => c.id === f.moved!.given!.card.id))?.id)
      .filter((id): id is string => !!id);
    if (landed.length) {
      setNewSetIds(ids => [...ids, ...landed]);
      setTimeout(() => setNewSetIds(ids => ids.filter(id => !landed.includes(id))), 8000);
    }
  }, [gameState, finished, me, mySets, nameOf, markSound]);

  // Sound effect whenever an action lands on me (payment, steal, or Just Say No)
  const seenPrompts = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!gameState || gameOver) return;
    const promptKey = (a: PendingAction) => `${a.actionId}:${a.justSayNoCount}`;
    const awaitingMe = pending.filter(a => a.awaitingPlayerId === me);
    if (!seenPrompts.current) {
      seenPrompts.current = new Set(awaitingMe.map(promptKey));
      return;
    }
    const seen = seenPrompts.current;
    const freshPrompts = awaitingMe.filter(a => !seen.has(promptKey(a)));
    freshPrompts.forEach(a => {
      seen.add(promptKey(a));
      if (a.fromPlayerId === me && a.justSayNoCount > 0) {
        counterPromptedActions.current.add(a.actionId);
      }
    });
    const first = freshPrompts[0];
    if (!first) return;
    if (first.justSayNoCount > 0) {
      markSound(playJustSayNoSound());
    } else if (first.type === 'sly-deal' || first.type === 'force-deal' || first.type === 'deal-breaker') {
      markSound(playStealSound(first.type));
    } else {
      markSound(playPaymentDueSound(first.cardName));
    }
  }, [gameState, gameOver, pending, me, markSound]);

  // One at a time, and never over a question I have to answer
  useEffect(() => {
    if (hits.length === 0 || confirming || myPrompt) return;
    setConfirming({ scene: hits[0], mode: 'play', hideSkip: true });
    setHits(h => h.slice(1));
  }, [hits, confirming, myPrompt]);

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

  // A chime and the tab title when the turn comes round to me. Not on a
  // refresh, only when it changes while the page is open.
  const wasMyTurn = useRef<boolean | null>(null);
  const turnChimeTimer = useRef<number | null>(null);
  const myTurnNow = !!gameState && gameState.currentPlayerId === me && !gameState.winnerId;
  useEffect(() => {
    if (!myTurnNow && turnChimeTimer.current !== null) {
      window.clearTimeout(turnChimeTimer.current);
      turnChimeTimer.current = null;
    }
    if (wasMyTurn.current === false && myTurnNow) {
      const delay = Math.max(0, soundBusyUntil.current - Date.now());
      if (delay > 0) {
        turnChimeTimer.current = window.setTimeout(() => {
          turnChimeTimer.current = null;
          playTurnChime();
        }, delay);
      } else {
        playTurnChime();
      }
    }
    if (gameState) wasMyTurn.current = myTurnNow;
  }, [myTurnNow, gameState]);
  useEffect(() => {
    document.title = myPrompt
      ? 'Action needed · Deal'
      : myTurnNow
        ? 'Your turn · Deal'
        : 'Monopoly Deal Online';
  }, [myPrompt, myTurnNow]);
  useEffect(() => () => {
    if (turnChimeTimer.current !== null) window.clearTimeout(turnChimeTimer.current);
    document.title = 'Monopoly Deal Online';
  }, []);

  // A late server update can invalidate a choice made while the previous play was in flight.
  // Leave sent plays alone so their result or response can still be shown.
  useEffect(() => {
    const valid = (card: AnyCard) => playAllowed && hand.some(c => c.id === card.id);
    if (pick && !valid(pick.card)) setPick(null);
    if (choiceCard && !valid(choiceCard)) setChoiceCard(null);
    if (confirming?.mode === 'ask' && !confirming.sent && confirming.card && !valid(confirming.card)) {
      setConfirming(null);
    }
  }, [playAllowed, hand, pick, choiceCard, confirming]);

  // A new decision should start with the table unobstructed.
  useEffect(() => {
    tauntDialog.current?.close();
    setOpenSet(null);
    setMovingWildcard(null);
    setDoubleHelp(null);
  }, [isMyTurn, gameOver, myPrompt?.actionId]);

  // Escape backs out of a pick; a click away closes an open set
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || confirming) return;
      if (openSet) setOpenSet(null);
      else setPick(null);
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest('.rt-openset, .mt-set, .rt-miniset, .rt-myset, .ui-backdrop')) setOpenSet(null);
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
    const doubleRent = gameState.doubleRentActive || !!data.doubleRentCardId;
    const label = playLabel(card, data, { players: gameState.players, mySets: gameState.myProperties, doubleRent });
    const doubleCard = data.doubleRentCardId ? gameState.myHand.find(c => c.id === data.doubleRentCardId) : undefined;
    const extra = doubleCard ? { cardId: doubleCard.id, card: doubleCard, title: 'Double The Rent', sub: 'with your rent card' } : undefined;
    clearError();
    playCard({ cardId: card.id, ...data }, { ...label, extra });
  }, [gameState, playCard, clearError]);

  const finishedIds = () => finished.map(f => f.actionId);

  /** Confirm, then play: or play at once with the scene, if the player turned the question off. */
  const confirmThenPlay = (card: AnyCard, data: Omit<PlayCardData, 'cardId'>, scene: Scene) => {
    const watch: Watch = { kind: 'play', cardId: card.id, cardName: actionName(card), seen: finishedIds() };
    if (confirmSkipped()) {
      send(card, data);
      setPick(null);
      setConfirming({ scene, mode: 'play', watch, sent: true });
    } else {
      setConfirming({ scene, mode: 'ask', card, data, watch });
    }
    setOpenSet(null);
  };

  const otherNames = opponents.map(o => o.name);

  const requestPlay = (card: AnyCard) => {
    if (!canPlay) return;
    if (isAction(card, ActionType.JUST_SAY_NO)) return;
    const mode = playModeFor(card);
    selectCard(null);
    if (isAction(card, ActionType.DOUBLE_THE_RENT)) {
      // Double The Rent always goes out with a rent card, in one go
      const rents = hand.filter(c => c.type === CardType.RENT);
      if (rents.length === 0) {
        setDoubleHelp({ reason: `Double The Rent doubles a rent card, and you have no rent card in your hand. You can bank it as ${money(1)} instead.` });
      } else if (actionsLeft < 2) {
        setDoubleHelp({ reason: `Double The Rent and a rent card are played together and use 2 plays. You have 1 play left. You can bank it as ${money(1)} instead.` });
      } else if (rents.length === 1) {
        setStartDoubled(true);
        setChoiceCard(rents[0]);
      } else {
        setDoubleHelp({ rents });
      }
    } else if (mode === 'sly-deal' || mode === 'force-deal' || mode === 'deal-breaker') {
      setPick({ card, mode });
      setOpenSet(null);
    } else if (mode) {
      setStartDoubled(false);
      setChoiceCard(card);
    } else if (isAction(card, ActionType.ITS_MY_BIRTHDAY)) {
      confirmThenPlay(card, {}, { kind: 'bday', action: card, payers: otherNames, amount: 2 });
    } else {
      send(card);
    }
  };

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
      const doubled = gameState.doubleRentActive || !!data.doubleRentCardId;
      confirmThenPlay(card, data, {
        kind: 'rent',
        action: card,
        payers: data.targetPlayerId ? [nameOf(data.targetPlayerId)] : otherNames,
        amount: best * (doubled ? 2 : 1),
        color: data.rentColor,
        doubled,
        plays: data.doubleRentCardId ? 2 : 1,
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
          footer={<span>Choose the card to take.</span>}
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
          footer={<span>Choose the card to give in return.</span>} />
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
        footer={canMove && set.properties.some(wild) ? <span>Choose a wildcard to move it. It doesn't use a play.</span> : undefined}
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
      ? `Your ${action.cardName} goes ahead.`
      : action.type === 'payment'
        ? `You don't pay ${other}.`
        : `${lost && lost.card.type === CardType.PROPERTY ? lost.card.name : action.type === 'deal-breaker' ? 'Your set' : 'Your card'} stays with you.`;
    setConfirming({
      mode: 'play',
      hideSkip: true,
      sent: true,
      watch: { kind: 'jsn', actionId: action.actionId, count: action.justSayNoCount, asTarget: iAmTarget, cardName: action.cardName, seen: finishedIds() },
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

  // --- holding a scene until what it shows has really happened ---
  const watchState = ((): WatchState | null => {
    const w = confirming?.watch;
    if (!w) return null;
    const fresh = finished.filter(f => !w.seen.includes(f.actionId));
    if (w.kind === 'play') {
      if (hand.some(c => c.id === w.cardId)) return { s: 'waiting', title: 'Sending…', body: '' };
      const linked = pending.filter(a => a.cardId === w.cardId);
      // They said no and I can answer: the Just Say No prompt takes over
      if (linked.some(a => a.awaitingPlayerId === me)) return { s: 'close' };
      if (linked.length > 0) {
        const names = nameList([...new Set(linked.map(a => nameOf(a.awaitingPlayerId)))]);
        const pay = linked.every(a => a.type === 'payment' && a.justSayNoCount === 0);
        return {
          s: 'waiting',
          title: pay ? `Waiting for ${names} to pay` : `Waiting for ${names} to answer`,
          body: pay
            ? 'They pick how to pay, or play Just Say No. This plays out once they do.'
            : 'They can let it happen, or play Just Say No. This plays out once they answer.',
        };
      }
      const ended = fresh.filter(f => f.cardId === w.cardId);
      if (ended.length > 0 && ended.every(f => f.outcome === 'blocked')) {
        const by = nameList([...new Set(ended.map(f => nameOf(f.targetPlayerId)))]);
        return { s: 'blocked', by, what: w.cardName, after: `${by} said no. Your ${w.cardName} is cancelled, and it still used the play.` };
      }
      return { s: 'go' };
    }
    const action = pending.find(a => a.actionId === w.actionId);
    if (action) {
      if (action.justSayNoCount === w.count) return { s: 'waiting', title: 'Sending…', body: '' };
      if (action.awaitingPlayerId === me) return { s: 'close' };
      const who = nameOf(action.awaitingPlayerId);
      const mustPay = !w.asTarget && action.type === 'payment' && action.awaitingPlayerId === action.targetPlayerId;
      return {
        s: 'waiting',
        title: `Waiting for ${who}`,
        body: mustPay
          ? `${who} pays, or answers with another Just Say No.`
          : `${who} can let your Just Say No stand, or answer with one of their own.`,
      };
    }
    const ended = fresh.find(f => f.actionId === w.actionId);
    if (!ended) return { s: 'go' };
    const stood = w.asTarget ? ended.outcome === 'blocked' : ended.outcome === 'done';
    if (stood) return { s: 'go' };
    const by = nameOf(w.asTarget ? ended.fromPlayerId : ended.targetPlayerId);
    return {
      s: 'blocked',
      by,
      what: 'Just Say No',
      after: w.asTarget
        ? `${by} answered with a Just Say No of their own, so ${w.cardName} goes ahead.`
        : `${by} answered with another Just Say No, so your ${w.cardName} is cancelled.`,
    };
  })();

  useEffect(() => {
    if (!watchState || !confirming?.sent) return;
    if (watchState.s === 'close') {
      setConfirming(null);
    } else if (watchState.s === 'blocked') {
      const myCard = confirming.card ?? confirming.scene.action;
      setConfirming({
        mode: 'play',
        hideSkip: true,
        scene: {
          kind: 'jsn',
          action: cardForAction('Just Say No'),
          incoming: myCard,
          fromName: 'you',
          title: '',
          body: '',
          after: watchState.after,
          blocked: true,
        },
      });
    }
  }, [watchState, confirming]);

  // The server turned the play down: nothing to wait for
  useEffect(() => {
    if (lastError && confirming?.watch && confirming.sent) setConfirming(null);
  }, [lastError, confirming]);

  // A new game in the same room: forget the last one's turn; on win, refresh signed-in stats
  const winnerId = gameState?.winnerId ?? null;
  useEffect(() => {
    if (winnerId) {
      void refreshAuthUser();
      return;
    }
    setOutcomes({});
    setConfirming(null);
    setPick(null);
  }, [winnerId, refreshAuthUser]);

  if (!gameState) {
    return (
      <div className="rt-viewport grid place-items-center">
        <p className="text-[var(--emerald-dark-11)] text-lg animate-pulse">Loading the table…</p>
      </div>
    );
  }

  const winner = players.find(p => p.id === gameState.winnerId);
  const { accounts, group } = scoreboard(players, gameState.wins);
  const score = showGroup && group ? group : accounts ?? group;
  const myRecord = players.find(p => p.id === me);
  // A new game starts once everyone at the table has asked for one
  const readyIds = gameState.playAgainReady ?? [];
  const iWantAgain = readyIds.includes(me);
  const notReady = players.filter(p => !readyIds.includes(p.id));
  const othersReady = players.filter(p => p.id !== me && readyIds.includes(p.id));
  const names = (list: { name: string }[]) =>
    list.length <= 1 ? list[0]?.name ?? '' : `${list.slice(0, -1).map(p => p.name).join(', ')} and ${list[list.length - 1].name}`;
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
        ? stepPill('Deal Breaker · pick a full set to take', 'Choose a complete set.', cancel)
        : stepPill('Deal Breaker · nothing to take', 'No one has a full set yet. You can bank the card instead.', cancel);
    } else if (!anyStealable) {
      pill = stepPill(`${name} · nothing to take`, 'No one has a property outside a full set. You can bank the card instead.', cancel);
    } else if (pick.mode === 'force-deal' && !mySets.some(stealable)) {
      pill = stepPill('Forced Deal · nothing to give', 'You need a property outside a full set to swap.', cancel);
    } else if (pickingMine && pick.theirs) {
      pill = stepPill(`Forced Deal · now pick one of yours`, `You take ${pick.theirs.tc.card.type === CardType.PROPERTY ? pick.theirs.tc.card.name : 'their card'}. Open one of your sets to pick what they get.`, cancel);
    } else {
      pill = stepPill(`${name} · pick a property ${pick.mode === 'sly-deal' ? 'to steal' : 'to take'}`, 'Full sets are safe. Choose a set to open it.', cancel);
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
    pill = stepPill(`Discard ${n} more card${n > 1 ? 's' : ''}`, compact ? 'Select a card, then tap Discard.' : 'Click cards in your hand. Your turn ends when you are down to 7.');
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
      {canPlay && !selectedIsJsn && !(compact && selectedCard?.type === CardType.MONEY) && (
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
          Bank {money(selectedCard.value)}
        </button>
      )}
      {compact && mustDiscard && (
        <button type="button" className="ui-btn ui-btn-danger" disabled={!selectedCard}
          onClick={() => { if (selectedCard) { discardCard(selectedCard.id); selectCard(null); } }}>
          Discard
        </button>
      )}
      {isMyTurn && drawn && discarding && actionsLeft > 0 && (
        <button type="button" className="ui-btn ui-btn-dark" onClick={() => setDiscarding(false)}>Keep playing</button>
      )}
      {isMyTurn && drawn && !discarding && !autoDiscarding && !(compact && handLocked) && (
        <button
          type="button"
          className="ui-btn ui-btn-dark rt-end-turn"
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

  const scoreboardView = score && (
    <aside className="rt-score" aria-label="Games won">
      {accounts && group ? (
        <div className="rt-score-switch" role="group" aria-label="Show wins">
          <button type="button" aria-pressed={!showGroup} onClick={() => setShowGroup(false)}>Account wins</button>
          <button type="button" aria-pressed={showGroup} onClick={() => setShowGroup(true)}>Group wins</button>
        </div>
      ) : (
        <span className="rt-score-title">{accounts ? 'Account wins' : 'Group wins'}</span>
      )}
      {score.map(s => (
        <span key={s.id} className="rt-room rt-score-chip" title={`${s.name} · ${s.value}${typeof s.value === 'number' ? ' wins' : ''}`}>
          <span className="rt-score-name">{s.name}</span>
          <b>{s.value}</b>
        </span>
      ))}
    </aside>
  );
  const status = (
    <>
      {pill}
      {othersWaiting.length > 0 && !gameOver && (
        <p className="rt-others">
          {othersWaiting.map(a => `Waiting for ${nameOf(a.awaitingPlayerId)} to answer ${nameOf(a.fromPlayerId)}'s ${a.cardName}`).join(' · ')}
        </p>
      )}
      {isMyTurn && drawn && gameState.doubleRentActive && !pick && (
        <p className="rt-others">Double The Rent is in play. Your next rent card is doubled.</p>
      )}
    </>
  );
  const lines = gameState.log?.length ? gameState.log : log;
  const history = (
    <>
      <GameLog log={lines} names={players.map(p => p.name)} scale={scale} embedded={compact} />
      {isMyTurn && drawn && !gameOver && <ThisTurn plays={plays} statusOf={statusOf} />}
    </>
  );
  const openedMine = compact && openSet?.ownerId === me && mySets.find(s => s.id === openSet.setId);

  return (
    <DndProvider backend={HTML5Backend}>
      <Taunts dialog={tauntDialog} />
      <div className="rt-viewport">
        <div className={compact ? "mt-stage" : "rt-stage"} style={compact ? undefined : { transform: `translate(-50%, -50%) scale(${scale})` } as CSSProperties}>
          {!compact && <div className="rt-top" aria-hidden="true" />}

          <header className="rt-brand">
            <b>Deal</b>
            {roomCode && <span className="rt-room">Room {roomCode}</span>}
            <button
              type="button"
              className="rt-room rt-sound"
              aria-pressed={sound}
              title={sound ? 'Sounds play on your turn and when actions target you' : 'Sound effects are off'}
              onClick={() => {
                const next = !sound;
                setSoundOn(next);
                setSound(next);
                if (next) unlockSound();
              }}
            >
              {sound ? 'Sound on' : 'Sound off'}
            </button>
            <a href={`/how-to-play?cards=${gameState.edition ?? 'US'}`} target="_blank" rel="noreferrer" className="rt-room rt-rules">Rules</a>
            {!gameOver && (
              <button type="button" className="rt-room rt-taunt-button" aria-haspopup="dialog"
                onClick={() => tauntDialog.current?.showModal()}>Taunts</button>
            )}
          </header>

          {!compact && scoreboardView}

          {lastError &&<div className="rt-toast" role="alert">{lastError}</div>}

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

          {compact ? (
            <MobileTable
              game={gameState} me={me} promptId={myPrompt?.actionId} hand={shownHand}
              active={canPlay || mustDiscard ? selectedCard : null}
              canSelect={canPlay || mustDiscard}
              onSelect={card => selectCard(card.id === selectedCard?.id ? null : card)}
              onMove={moveHandCard}
              onOpen={toggleSet}
              lookOf={(set, mine) => mine ? myLook(set) : theirLook(set)}
              panel={openedMine ? myPanel(openedMine) : openSet && theirPanel(openSet.ownerId)}
              closePanel={() => setOpenSet(null)}
              score={scoreboardView} status={status} history={history} latest={lines.at(-1)} controls={controls}
              picking={pickingMine ? 'mine' : pickingTheirs ? 'theirs' : null}
            />
          ) : (
            <>
              <div className="rt-seats">
                {opponents.map(o => (
                  <Seat
                    key={o.id}
                    width={Math.floor(1160 / Math.max(1, opponents.length)) - 24}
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
                {status}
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
                hand={shownHand}
                selectedId={canPlay ? selectedCard?.id ?? null : null}
                locked={handLocked}
                clickable={isMyTurn && !gameOver}
                discarding={mustDiscard}
                onCardClick={handClick}
                onMove={moveHandCard}
              />

              {history}
              {controls}
            </>
          )}
        </div>
      </div>

      {choiceCard && !myPrompt && !gameOver && (
        <PlayCardModal
          key={choiceCard.id}
          card={choiceCard}
          opponents={opponents}
          myProperties={mySets}
          doubleRentActive={gameState.doubleRentActive}
          doubleRentCard={choiceCard.type === CardType.RENT ? hand.find(c => isAction(c, ActionType.DOUBLE_THE_RENT)) : null}
          playsLeft={actionsLeft}
          startDoubled={startDoubled}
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
          key={confirming.scene.kind + (confirming.card?.id ?? '') + (confirming.watch ? '' : '-done')}
          scene={confirming.scene}
          playsLeft={actionsLeft}
          mode={confirming.mode}
          hideSkip={confirming.hideSkip}
          ready={!watchState || watchState.s === 'go'}
          waiting={watchState?.s === 'waiting' ? { title: watchState.title, body: watchState.body } : undefined}
          onConfirm={() => {
            if (confirming.card) send(confirming.card, confirming.data);
            setConfirming(c => (c ? { ...c, sent: true } : c));
            setPick(null);
          }}
          onBack={closeConfirmation}
          onDone={closeConfirmation}
        />
      )}

      {doubleHelp && !myPrompt && !gameOver && (
        <div className="ui-backdrop" onClick={() => setDoubleHelp(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="double-title" className="ui-dialog ui-pane max-w-xl" onClick={e => e.stopPropagation()}>
            <p className="ui-eyebrow">Double The Rent</p>
            {'reason' in doubleHelp ? (
              <>
                <h3 id="double-title">Not right now</h3>
                <p>{doubleHelp.reason}</p>
              </>
            ) : (
              <>
                <h3 id="double-title">Which rent card does it go with?</h3>
                <p>Both cards are played together and use 2 of your {actionsLeft} plays. The rent is doubled.</p>
                <div className="flex flex-wrap gap-3 mt-3">
                  {doubleHelp.rents.map(r => (
                    <Card
                      key={r.id}
                      card={r}
                      size="small"
                      onClick={() => {
                        setDoubleHelp(null);
                        setStartDoubled(true);
                        setChoiceCard(r);
                      }}
                    />
                  ))}
                </div>
              </>
            )}
            <div className="ui-dialog-foot">
              <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setDoubleHelp(null)}>
                {'reason' in doubleHelp ? 'OK' : 'Cancel'}
              </button>
            </div>
          </div>
        </div>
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
            {accounts && (
              <p className="rt-score-line">
                <span>Account wins</span>
                {accounts.map(s => <span key={s.id}>{s.name} <b>{s.value}</b></span>)}
              </p>
            )}
            {group && (
              <p className="rt-score-line">
                <span>Group wins</span>
                {group.map(s => <span key={s.id}>{s.name} <b>{s.value}</b></span>)}
              </p>
            )}
            {myRecord?.gamesPlayed !== undefined && (
              <p className="text-xs text-[var(--felt-light-10)] mt-1">
                Your record: {myRecord.gamesWon} win{myRecord.gamesWon === 1 ? '' : 's'} in {myRecord.gamesPlayed} game{myRecord.gamesPlayed === 1 ? '' : 's'}
              </p>
            )}
            <p className="text-sm">
              {iWantAgain
                ? `Waiting for ${names(notReady)} to agree to a new game.`
                : othersReady.length > 0
                  ? `${names(othersReady)} ${othersReady.length === 1 ? 'wants' : 'want'} to play again.`
                  : 'Everyone at the table has to agree before a new game is dealt.'}
            </p>
            <div className="ui-dialog-foot !justify-center">
              <button type="button" className="ui-btn ui-btn-secondary" aria-haspopup="dialog"
                onClick={() => tauntDialog.current?.showModal()}>Taunts</button>
              <button type="button" onClick={handleLeave} className="ui-btn ui-btn-secondary">Leave table</button>
              <button type="button" onClick={playAgain} disabled={iWantAgain} className="ui-btn ui-btn-primary">
                {iWantAgain ? 'Waiting…' : 'Play again'}
              </button>
            </div>
            <p className="rt-tip">Enjoyed the game? <TipLink>Buy me a coffee</TipLink></p>
          </div>
        </div>
      )}
    </DndProvider>
  );
}
