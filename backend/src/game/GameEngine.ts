import { PrismaClient } from '@prisma/client';
import {
  AnyCard,
  PlayCardData,
  PropertySet,
  CardType,
  ActionType,
  PropertyCard,
  PropertyWildcard,
  PropertyColor,
  RentCard,
  RentType,
  PendingAction,
  PendingActionType,
  ActionCard,
  ActionResponse,
  FinishedAction,
  MovedCard,
  MovedCards,
} from '../../../shared/types';
import {
  PROPERTY_SET_SIZES,
  PROPERTY_RENT_VALUES,
  shuffleDeck,
  buildingCards,
  buildingRentBonus,
} from '../../../shared/cards';
import { colorName, moneyText } from '../../../shared/edition';
import type { Edition } from '../../../shared/edition';
import { nameKey, tableKey } from './tally';

type TableCard = PropertyCard | PropertyWildcard;

const ACTION_NAMES: Record<string, string> = {
  PASS_GO: 'Pass Go',
  SLY_DEAL: 'Sly Deal',
  FORCE_DEAL: 'Force Deal',
  DEAL_BREAKER: 'Deal Breaker',
  JUST_SAY_NO: 'Just Say No',
  DEBT_COLLECTOR: 'Debt Collector',
  ITS_MY_BIRTHDAY: "It's My Birthday",
  DOUBLE_THE_RENT: 'Double The Rent',
  HOUSE: 'House',
  HOTEL: 'Hotel',
};

const MAX_HAND_SIZE = 7;

/** What is kept in the database so a server restart does not lose it. */
interface SavedPendingState {
  pendingActions: PendingAction[];
  doubleRentActive: boolean;
  log?: string[];
}

/** How many log lines a game keeps. */
const LOG_HISTORY = 300;
/** How many finished actions a game remembers. */
const FINISHED_KEPT = 30;

/** A card on the table that is not protected by a complete set. */
interface LooseCard {
  set: PropertySet;
  card: TableCard | ActionCard;
  isBuilding: boolean;
}

/** A card a player could pay with, and how much they would mind losing it. */
interface PayableCard {
  card: AnyCard;
  cost: number;
}

export class GameEngine {
  private gameId: string;
  private prisma: PrismaClient;
  private pendingActions: Map<string, PendingAction> = new Map();
  private doubleRentActive = false;
  private logBuffer: string[] = [];
  private history: string[] = [];
  private finished: FinishedAction[] = [];
  /** Steals and swaps carried out, kept until the action is finished */
  private moved: Map<string, MovedCards> = new Map();
  // The card being played, so the actions it starts can name it
  private playingCardId: string | null = null;
  private playerNames: Map<string, string> | null = null;
  private actionCounter = 0;
  // The pending state as last written to the database
  private savedState = JSON.stringify({ pendingActions: [], doubleRentActive: false });

  private edition: Edition;

  constructor(gameId: string, prisma: PrismaClient, edition: Edition = 'US') {
    this.gameId = gameId;
    this.prisma = prisma;
    this.edition = edition;
  }

  /** "$3M", or "3M" with UK cards */
  private money(amount: number | string) {
    return moneyText(amount, this.edition);
  }

  /** "Railroad", or "Station" with UK cards */
  private colour(color: string) {
    return colorName(color, this.edition);
  }

  // --------------------------------------------------------------------------
  // Pending actions, log
  // --------------------------------------------------------------------------

  storePendingAction(actionId: string, action: PendingAction) {
    if (this.playingCardId && !action.cardId) action.cardId = this.playingCardId;
    this.pendingActions.set(actionId, action);
  }

  /** Removes a pending action and remembers how it ended. */
  private finish(action: PendingAction, outcome: FinishedAction['outcome']) {
    this.pendingActions.delete(action.actionId);
    this.finished.push({
      actionId: action.actionId,
      cardId: action.cardId,
      fromPlayerId: action.fromPlayerId,
      targetPlayerId: action.targetPlayerId,
      outcome,
      type: action.type,
      moved: outcome === 'done' ? this.moved.get(action.actionId) : undefined,
    });
    this.moved.delete(action.actionId);
    if (this.finished.length > FINISHED_KEPT) this.finished.splice(0, this.finished.length - FINISHED_KEPT);
  }

  getFinishedActions(): FinishedAction[] {
    return [...this.finished];
  }

  getPendingAction(actionId: string) {
    return this.pendingActions.get(actionId);
  }

  clearPendingAction(actionId: string) {
    this.pendingActions.delete(actionId);
  }

  getPendingActions(): PendingAction[] {
    return [...this.pendingActions.values()];
  }

  getPendingActionsForPlayer(playerId: string) {
    return this.getPendingActions().filter(a => a.awaitingPlayerId === playerId);
  }

  isDoubleRentActive() {
    return this.doubleRentActive;
  }

  /** Returns the log lines written since the last call, and clears them. */
  drainLog(): string[] {
    const lines = this.logBuffer;
    this.logBuffer = [];
    return lines;
  }

  private log(line: string) {
    this.logBuffer.push(line);
    this.history.push(line);
    if (this.history.length > LOG_HISTORY) this.history.splice(0, this.history.length - LOG_HISTORY);
  }

  /** The game so far, oldest line first. */
  getLog(): string[] {
    return [...this.history];
  }

  /** Marks the start of a player's turn in the log. */
  async announceTurn(playerId: string) {
    this.log(`— ${await this.nameOf(playerId)}'s turn —`);
    await this.persist();
  }

  /**
   * Loads the pending actions and the Double The Rent flag saved by an earlier
   * run of the server. Called once when the engine is made for a game that is
   * already in progress.
   */
  async restore() {
    const row = await this.prisma.gameState.findUnique({ where: { gameId: this.gameId } });
    const saved = (row as { pendingState?: unknown } | null)?.pendingState as
      | SavedPendingState
      | null
      | undefined;
    if (!saved) return;

    this.pendingActions = new Map((saved.pendingActions || []).map(a => [a.actionId, a]));
    this.doubleRentActive = !!saved.doubleRentActive;
    this.history = saved.log || [];
    this.savedState = this.serializeState();
  }

  private serializeState() {
    const state: SavedPendingState = {
      pendingActions: this.getPendingActions(),
      doubleRentActive: this.doubleRentActive,
      log: this.history,
    };
    return JSON.stringify(state);
  }

  /** Writes the pending state to the database if it changed since the last write. */
  private async persist() {
    const current = this.serializeState();
    if (current === this.savedState) return;

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { pendingState: JSON.parse(current) },
    });
    this.savedState = current;
  }

  /**
   * An action finishes before the next one starts: while something this
   * player played is still waiting on an answer (a payment, a steal, a Just
   * Say No), they cannot play again or end their turn.
   */
  private async assertNothingWaitingOn(playerId: string) {
    const waiting = this.getPendingActions().find(a => a.fromPlayerId === playerId);
    if (!waiting) return;
    throw new Error(
      `Wait for ${await this.nameOf(waiting.awaitingPlayerId)} to answer your ${waiting.cardName} first`
    );
  }

  private async nameOf(playerId: string): Promise<string> {
    if (!this.playerNames) {
      try {
        const players = await this.prisma.player.findMany({
          where: { gameId: this.gameId },
        });
        if (Array.isArray(players)) {
          this.playerNames = new Map(players.map(p => [p.id, p.name]));
        }
      } catch {
        // Names are only used for the log, so a failure here must not stop play
      }
    }
    return this.playerNames?.get(playerId) ?? 'A player';
  }

  private nextActionId(prefix: string) {
    this.actionCounter += 1;
    return `${prefix}-${Date.now()}-${this.actionCounter}`;
  }

  // --------------------------------------------------------------------------
  // Storage helpers
  // --------------------------------------------------------------------------

  private async getHand(playerId: string): Promise<AnyCard[]> {
    const row = await this.prisma.playerHand.findUnique({ where: { playerId } });
    return [...((row?.cards as unknown as AnyCard[]) || [])];
  }

  private async saveHand(playerId: string, cards: AnyCard[]) {
    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: cards as any },
    });
  }

  private async getBank(playerId: string): Promise<AnyCard[]> {
    const row = await this.prisma.playerBank.findUnique({ where: { playerId } });
    return [...((row?.cards as unknown as AnyCard[]) || [])];
  }

  private async saveBank(playerId: string, cards: AnyCard[]) {
    await this.prisma.playerBank.update({
      where: { playerId },
      data: {
        cards: cards as any,
        total: cards.reduce((sum, c) => sum + c.value, 0),
      },
    });
  }

  private async getSets(playerId: string): Promise<PropertySet[]> {
    const row = await this.prisma.playerProperties.findUnique({ where: { playerId } });
    return [...((row?.propertySets as unknown as PropertySet[]) || [])];
  }

  private async saveSets(playerId: string, sets: PropertySet[]) {
    this.joinUnfinishedSets(sets);

    // A house or hotel left behind on a set with no properties has nowhere to
    // sit, so it moves to its owner's bank.
    const stranded: AnyCard[] = [];
    for (const set of sets) {
      if (set.properties.length > 0) continue;
      stranded.push(...buildingCards(set));
      this.removeBuildings(set);
    }

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: this.cleanSets(sets) as any },
    });

    if (stranded.length > 0) {
      const bank = await this.getBank(playerId);
      bank.push(...stranded);
      await this.saveBank(playerId, bank);
      this.log(
        `${await this.nameOf(playerId)}'s ${stranded.map(c => this.describeCard(c)).join(' and ')} moved to their bank`
      );
    }
  }

  /**
   * Unfinished sets of the same color become one. A second set of a color is
   * only started when the first is full, so when a card leaves the full one
   * (paid, stolen or flipped), the two halves belong together again. The set
   * keeping a house or hotel, then the biggest, takes in the others' cards.
   */
  private joinUnfinishedSets(sets: PropertySet[]) {
    const byColor = new Map<PropertyColor, PropertySet[]>();
    for (const set of sets) {
      if (set.properties.length === 0 || set.properties.length >= set.maxSize) continue;
      byColor.set(set.color, [...(byColor.get(set.color) ?? []), set]);
    }
    for (const group of byColor.values()) {
      if (group.length < 2) continue;
      const built = (set: PropertySet) => (set.hasHouse || set.hasHotel ? 1 : 0);
      group.sort((a, b) => built(b) - built(a) || b.properties.length - a.properties.length);
      let into = 0;
      for (let from = 1; from < group.length; from++) {
        while (group[from].properties.length > 0) {
          while (into < from && group[into].properties.length >= group[into].maxSize) into++;
          if (into >= from) break;
          group[into].properties.push(group[from].properties.shift()!);
        }
      }
    }
  }

  /** Two unfinished sets of one color, which should be one. */
  private hasSplitSets(sets: PropertySet[]): boolean {
    const colors = sets
      .filter(set => set.properties.length > 0 && set.properties.length < set.maxSize)
      .map(set => set.color);
    return new Set(colors).size < colors.length;
  }

  private removeBuildings(set: PropertySet) {
    set.hasHouse = false;
    set.hasHotel = false;
    delete set.houseCard;
    delete set.hotelCard;
  }

  private async addToDiscard(card: AnyCard) {
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });
    const discardPile = [...((gameState?.discardPile as unknown as AnyCard[]) || [])];
    discardPile.unshift(card);
    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { discardPile: discardPile as any },
    });
  }

  private assertNotOver(game: { status?: string } | null) {
    if (game && game.status === 'COMPLETED') {
      throw new Error('The game is over');
    }
  }

  // --------------------------------------------------------------------------
  // Property set helpers
  // --------------------------------------------------------------------------

  private isBuilding(card: AnyCard) {
    if (card.type !== CardType.ACTION) return false;
    const actionType = (card as ActionCard).actionType;
    return actionType === ActionType.HOUSE || actionType === ActionType.HOTEL;
  }

  private isAction(card: AnyCard, actionType: ActionType) {
    return card.type === CardType.ACTION && (card as ActionCard).actionType === actionType;
  }

  private isJustSayNo(card: AnyCard) {
    return card.type === CardType.ACTION && (card as ActionCard).actionType === ActionType.JUST_SAY_NO;
  }

  private describeCard(card: AnyCard): string {
    if (card.type === CardType.PROPERTY) return (card as PropertyCard).name;
    if (card.type === CardType.PROPERTY_WILDCARD) {
      const colors = (card as PropertyWildcard).colors;
      if (colors.length > 2) return 'a multi-color wildcard';
      return `a ${colors.map(c => this.colour(c)).join('/')} wildcard`;
    }
    if (card.type === CardType.MONEY) return `${this.money(card.value)}`;
    if (card.type === CardType.RENT) return 'a Rent card';
    return ACTION_NAMES[(card as ActionCard).actionType] || 'an action card';
  }

  private canBeColor(card: TableCard, color: PropertyColor): boolean {
    if (card.type === CardType.PROPERTY) return (card as PropertyCard).color === color;
    return (card as PropertyWildcard).colors.includes(color);
  }

  private defaultColor(card: TableCard): PropertyColor {
    return card.type === CardType.PROPERTY
      ? (card as PropertyCard).color
      : (card as PropertyWildcard).colors[0];
  }

  private newSet(color: PropertyColor, cards: TableCard[]): PropertySet {
    return this.updatePropertySet({
      id: `set-${Date.now()}-${Math.random()}`,
      color,
      properties: cards,
      hasHouse: false,
      hasHotel: false,
      isComplete: false,
      maxSize: PROPERTY_SET_SIZES[color],
      rentValue: 0,
    });
  }

  /**
   * Puts a property on the table as the given color. It joins an unfinished
   * set of that color if there is one, otherwise it starts a new set.
   */
  private addPropertyToSets(sets: PropertySet[], card: TableCard, preferredColor?: PropertyColor) {
    const color = preferredColor && this.canBeColor(card, preferredColor)
      ? preferredColor
      : this.defaultColor(card);

    const index = sets.findIndex(s => s.color === color && s.properties.length < s.maxSize);
    if (index !== -1) {
      sets[index].properties.push(card);
      sets[index] = this.updatePropertySet(sets[index]);
    } else {
      sets.push(this.newSet(color, [card]));
    }
    return color;
  }

  private findTableCard(sets: PropertySet[], cardId: string) {
    for (let setIndex = 0; setIndex < sets.length; setIndex++) {
      const cardIndex = sets[setIndex].properties.findIndex(p => p.id === cardId);
      if (cardIndex !== -1) return { setIndex, cardIndex };
    }
    return null;
  }

  /**
   * A card that Sly Deal or Force Deal may take: a property in a set that is
   * not complete, or a house or hotel left on one.
   */
  private findLooseCard(sets: PropertySet[], cardId: string): LooseCard | null {
    for (const set of sets) {
      if (set.isComplete) continue;
      const property = set.properties.find(p => p.id === cardId);
      if (property) return { set, card: property, isBuilding: false };
      const building = buildingCards(set).find(c => c.id === cardId);
      if (building) return { set, card: building, isBuilding: true };
    }
    return null;
  }

  private removeLooseCard(loose: LooseCard) {
    if (loose.isBuilding) {
      this.removeBuilding(loose.set, loose.card as ActionCard);
    } else {
      loose.set.properties.splice(loose.set.properties.indexOf(loose.card as TableCard), 1);
    }
  }

  private removeBuilding(set: PropertySet, building: ActionCard) {
    if (building.actionType === ActionType.HOTEL) {
      set.hasHotel = false;
      delete set.hotelCard;
    } else {
      set.hasHouse = false;
      delete set.houseCard;
    }
  }

  private describeLoose(loose: LooseCard): string {
    return loose.isBuilding ? `a ${this.describeCard(loose.card)}` : this.describeCard(loose.card);
  }

  private async addToBank(playerId: string, card: AnyCard) {
    const bank = await this.getBank(playerId);
    bank.push(card);
    await this.saveBank(playerId, bank);
  }

  /** Recalculates every set and drops the ones with nothing left on them. */
  private cleanSets(sets: PropertySet[]): PropertySet[] {
    return sets
      .filter(s => s.properties.length > 0 || s.hasHouse || s.hasHotel)
      .map(s => this.updatePropertySet(s));
  }

  private updatePropertySet(set: PropertySet): PropertySet {
    const actualProperties = set.properties.filter(p => this.canBeColor(p, set.color));

    const isComplete = actualProperties.length >= set.maxSize;
    let rentValue = 0;

    if (actualProperties.length > 0) {
      const rentValues = PROPERTY_RENT_VALUES[set.color];
      const index = Math.min(actualProperties.length - 1, rentValues.length - 1);
      rentValue = rentValues[index] || 0;

      // Buildings only count while the set is complete
      rentValue += buildingRentBonus(set, isComplete);
    }

    return {
      ...set,
      isComplete,
      rentValue,
    };
  }

  // --------------------------------------------------------------------------
  // Draw
  // --------------------------------------------------------------------------

  async drawCards(playerId: string): Promise<AnyCard[]> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: { gameState: true },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }
    this.assertNotOver(game);

    // Check if cards have already been drawn this turn
    if (game.cardsDrawnThisTurn) {
      throw new Error('You have already drawn cards this turn');
    }

    const drawPile = (game.gameState?.drawPile as unknown as AnyCard[]) || [];
    const discardPile = (game.gameState?.discardPile as unknown as AnyCard[]) || [];

    const currentHand = await this.getHand(playerId);

    // Draw 5 cards if hand is empty, otherwise draw 2
    const cardsToDraw = currentHand.length === 0 ? 5 : 2;
    const drawnCards: AnyCard[] = [];
    let updatedDrawPile = [...drawPile];
    let updatedDiscardPile = [...discardPile];

    for (let i = 0; i < cardsToDraw; i++) {
      if (updatedDrawPile.length === 0) {
        // Reshuffle discard pile into draw pile
        updatedDrawPile = shuffleDeck(updatedDiscardPile);
        updatedDiscardPile = [];
      }

      if (updatedDrawPile.length > 0) {
        drawnCards.push(updatedDrawPile.shift()!);
      }
    }

    await this.saveHand(playerId, [...currentHand, ...drawnCards]);

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: {
        drawPile: updatedDrawPile as any,
        discardPile: updatedDiscardPile as any,
      },
    });

    await this.prisma.game.update({
      where: { id: this.gameId },
      data: {
        cardsDrawnThisTurn: true,
        actionsLeft: 3,
      },
    });

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'draw',
        payload: { cardsDrawn: drawnCards.length } as any,
      },
    });

    this.log(`${await this.nameOf(playerId)} drew ${drawnCards.length} cards`);

    return drawnCards;
  }

  // --------------------------------------------------------------------------
  // Play
  // --------------------------------------------------------------------------

  async playCard(playerId: string, data: PlayCardData) {
    this.playingCardId = data.cardId;
    try {
      return await this.playCardNow(playerId, data);
    } finally {
      this.playingCardId = null;
    }
  }

  private async playCardNow(playerId: string, data: PlayCardData) {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }
    this.assertNotOver(game);

    if (!game.cardsDrawnThisTurn) {
      throw new Error('Draw your cards before playing');
    }

    if (game.actionsLeft <= 0) {
      throw new Error('No actions left');
    }
    await this.assertNothingWaitingOn(playerId);

    const hand = await this.getHand(playerId);
    const card = hand.find(c => c.id === data.cardId);

    if (!card) {
      throw new Error('Card not in hand');
    }

    const name = await this.nameOf(playerId);
    let result: any = { playerId, card };
    let goesToDiscard = false;

    // Double The Rent can ride along with a rent card: both are played at once
    // and use two plays between them.
    let doubleCard: AnyCard | undefined;
    if (data.doubleRentCardId) {
      if (card.type !== CardType.RENT || data.playAsMoney) {
        throw new Error('Double The Rent can only go with a rent card');
      }
      doubleCard = hand.find(c => c.id === data.doubleRentCardId);
      if (!doubleCard || !this.isAction(doubleCard, ActionType.DOUBLE_THE_RENT)) {
        throw new Error('Double The Rent is not in your hand');
      }
      if (game.actionsLeft < 2) {
        throw new Error('Double The Rent and a rent card need 2 plays');
      }
      if (this.doubleRentActive) {
        throw new Error('Double The Rent is already in play');
      }
      this.log(`${name} played Double The Rent`);
      this.doubleRentActive = true;
    }

    switch (card.type) {
      case CardType.MONEY:
        await this.playMoneyCard(playerId, card);
        this.log(`${name} banked ${this.money(card.value)}`);
        break;

      case CardType.PROPERTY:
      case CardType.PROPERTY_WILDCARD: {
        const color = await this.playPropertyCard(
          playerId,
          card as TableCard,
          data.propertySetId,
          data.propertyColor
        );
        this.log(
          card.type === CardType.PROPERTY
            ? `${name} played ${this.describeCard(card)}`
            : `${name} played ${this.describeCard(card)} as ${this.colour(color)}`
        );
        break;
      }

      case CardType.ACTION:
      case CardType.RENT:
        if (data.playAsMoney) {
          if (card.value <= 0) {
            throw new Error(
              card.type === CardType.RENT
                ? 'This rent card has no monetary value and cannot be banked'
                : 'This action card has no monetary value and cannot be banked'
            );
          }
          await this.playMoneyCard(playerId, card);
          this.log(`${name} banked ${this.describeCard(card)} as ${this.money(card.value)}`);
        } else {
          try {
            result = card.type === CardType.RENT
              ? await this.playRentCard(playerId, card, data)
              : await this.playActionCard(playerId, card, data);
          } catch (e) {
            if (doubleCard) this.doubleRentActive = false;
            throw e;
          }
          // A house or hotel stays on the set it was built on
          goesToDiscard = !this.isBuilding(card);
        }
        break;
    }

    // Read the hand again before removing the card: the action itself may have
    // changed it (Pass Go adds two cards).
    const handAfter = await this.getHand(playerId);
    const indexAfter = handAfter.findIndex(c => c.id === card.id);
    if (indexAfter !== -1) handAfter.splice(indexAfter, 1);
    if (doubleCard) {
      const doubleIndex = handAfter.findIndex(c => c.id === doubleCard.id);
      if (doubleIndex !== -1) handAfter.splice(doubleIndex, 1);
    }
    await this.saveHand(playerId, handAfter);

    if (doubleCard) {
      await this.addToDiscard(doubleCard);
    }
    if (goesToDiscard) {
      await this.addToDiscard(card);
    }

    await this.prisma.game.update({
      where: { id: this.gameId },
      data: { actionsLeft: game.actionsLeft - (doubleCard ? 2 : 1) },
    });

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'play-card',
        payload: data as any,
      },
    });

    await this.persist();
    return result;
  }

  private async playMoneyCard(playerId: string, card: AnyCard) {
    const bankCards = await this.getBank(playerId);
    bankCards.push(card);
    await this.saveBank(playerId, bankCards);
  }

  private async playPropertyCard(
    playerId: string,
    card: TableCard,
    propertySetId?: string,
    propertyColor?: PropertyColor
  ): Promise<PropertyColor> {
    const propertySets = await this.getSets(playerId);

    let color: PropertyColor;
    if (propertySetId) {
      const targetSet = propertySets.find(s => s.id === propertySetId);
      if (!targetSet) {
        throw new Error('Property set not found');
      }
      color = targetSet.color;
    } else {
      color = propertyColor ?? this.defaultColor(card);
    }

    if (!this.canBeColor(card, color)) {
      throw new Error(`This card cannot be played as ${this.colour(color)}`);
    }

    // A full set cannot take another card, so any extra starts a new set.
    this.addPropertyToSets(propertySets, card, color);
    await this.saveSets(playerId, propertySets);
    return color;
  }

  private async playActionCard(playerId: string, card: AnyCard, data: PlayCardData) {
    const actionCard = card as ActionCard;
    const name = await this.nameOf(playerId);

    switch (actionCard.actionType) {
      case ActionType.PASS_GO: {
        const extraCards = await this.drawExtraCards(playerId, 2);
        this.log(`${name} played Pass Go and drew ${extraCards.length} cards`);
        return {
          playerId,
          card,
          extraCardsDrawn: extraCards,
          message: `Drew ${extraCards.length} extra cards!`,
        };
      }

      case ActionType.SLY_DEAL: {
        const targetId = this.requireTarget(playerId, data.targetPlayerId);
        if (!data.targetCardId) {
          throw new Error('Choose a property to take');
        }
        const wanted = this.findLooseCard(await this.getSets(targetId), data.targetCardId);
        if (!wanted) {
          throw new Error('Property not found or cannot be stolen from a complete set');
        }
        const request = await this.startSteal(playerId, targetId, 'sly-deal', 'Sly Deal', {
          targetCardId: data.targetCardId,
          detail: this.describeLoose(wanted),
        });
        return { playerId, card, actionRequest: request };
      }

      case ActionType.FORCE_DEAL: {
        const targetId = this.requireTarget(playerId, data.targetPlayerId);
        // Older clients sent the card being given up in propertySetId
        const myCardId = data.myCardId ?? data.propertySetId;
        if (!data.targetCardId || !myCardId) {
          throw new Error('Choose a property to take and one of yours to give');
        }
        const giving = this.findLooseCard(await this.getSets(playerId), myCardId);
        if (!giving) {
          throw new Error('Your card not found or is in a complete set');
        }
        const taking = this.findLooseCard(await this.getSets(targetId), data.targetCardId);
        if (!taking) {
          throw new Error('Target card not found or is in a complete set');
        }
        const request = await this.startSteal(playerId, targetId, 'force-deal', 'Force Deal', {
          targetCardId: data.targetCardId,
          myCardId,
          detail: `${this.describeLoose(taking)} in exchange for ${this.describeLoose(giving)}`,
        });
        return { playerId, card, actionRequest: request };
      }

      case ActionType.DEAL_BREAKER: {
        const targetId = this.requireTarget(playerId, data.targetPlayerId);
        if (!data.propertySetId) {
          throw new Error('Choose a complete set to take');
        }
        const targetSets = await this.getSets(targetId);
        const set = targetSets.find(s => s.id === data.propertySetId);
        if (!set) {
          throw new Error('Property set not found');
        }
        if (!set.isComplete) {
          throw new Error('Can only steal complete property sets with Deal Breaker');
        }
        const request = await this.startSteal(playerId, targetId, 'deal-breaker', 'Deal Breaker', {
          setId: set.id,
          detail: `the complete ${this.colour(set.color)} set`,
        });
        return { playerId, card, actionRequest: request };
      }

      case ActionType.DEBT_COLLECTOR: {
        const targetId = this.requireTarget(playerId, data.targetPlayerId);
        this.log(`${name} played Debt Collector on ${await this.nameOf(targetId)} for ${this.money(5)}`);
        const requests = await this.requestPayments(playerId, [targetId], 5, 'Debt Collector');
        return { playerId, card, actionRequest: requests[0] };
      }

      case ActionType.ITS_MY_BIRTHDAY: {
        const others = await this.prisma.player.findMany({
          where: {
            gameId: this.gameId,
            id: { not: playerId },
          },
        });
        this.log(`${name} played It's My Birthday: everyone pays ${this.money(2)}`);
        const requests = await this.requestPayments(
          playerId,
          others.map(p => p.id),
          2,
          "It's My Birthday"
        );
        return { playerId, card, actionRequests: requests };
      }

      case ActionType.HOUSE:
      case ActionType.HOTEL: {
        if (!data.propertySetId) {
          throw new Error('Choose a complete set to build on');
        }
        const isHotel = actionCard.actionType === ActionType.HOTEL;
        const color = await this.addBuildingToSet(playerId, data.propertySetId, actionCard);
        this.log(`${name} added a ${isHotel ? 'Hotel' : 'House'} to ${this.colour(color)}`);
        return { playerId, card };
      }

      case ActionType.JUST_SAY_NO:
        throw new Error(
          'Just Say No can only be played when someone plays an action against you. You can bank it as money instead.'
        );

      case ActionType.DOUBLE_THE_RENT: {
        // Must be played WITH a rent card in the same turn, so the player needs
        // an action left over for the rent card itself.
        const gameForDouble = await this.prisma.game.findUnique({
          where: { id: this.gameId },
        });

        if (!gameForDouble || gameForDouble.actionsLeft < 2) {
          throw new Error('Double The Rent requires at least 2 actions remaining to also play a rent card');
        }

        const cardsInHand = await this.getHand(playerId);
        if (!cardsInHand.some(c => c.type === CardType.RENT)) {
          throw new Error('Cannot play Double The Rent without a rent card in hand');
        }

        if (this.doubleRentActive) {
          throw new Error('Double The Rent is already in play. Play your rent card next.');
        }

        this.doubleRentActive = true;
        this.log(`${name} played Double The Rent`);
        return { playerId, card };
      }

      default:
        throw new Error('Unknown action card');
    }
  }

  private requireTarget(playerId: string, targetPlayerId?: string): string {
    if (!targetPlayerId) {
      throw new Error('Choose a player to target');
    }
    if (targetPlayerId === playerId) {
      throw new Error('You cannot target yourself');
    }
    return targetPlayerId;
  }

  private async playRentCard(playerId: string, card: AnyCard, data: PlayCardData) {
    const rentCard = card as RentCard;
    const rentColor = data.rentColor;

    if (!rentColor) {
      throw new Error('Must specify a color to charge rent for');
    }

    // For standard rent cards, must be one of the colors on the card
    if (rentCard.rentType === RentType.STANDARD) {
      if (!rentCard.colors?.includes(rentColor)) {
        throw new Error('Rent color must match one of the colors on the rent card');
      }
    }

    // Charge for the player's best set of that color
    const propertySets = await this.getSets(playerId);
    const matchingSets = propertySets.filter(
      s => s.color === rentColor && s.properties.length > 0
    );

    if (matchingSets.length === 0) {
      throw new Error('Must own at least one property of the chosen color to charge rent');
    }

    let rentAmount = Math.max(...matchingSets.map(s => s.rentValue));

    let targetIds: string[];
    if (rentCard.rentType === RentType.WILD) {
      // Wild rent targets a single opponent
      if (!data.targetPlayerId) {
        throw new Error('Wild rent requires a target player');
      }
      targetIds = [this.requireTarget(playerId, data.targetPlayerId)];
    } else {
      // Standard rent targets all opponents
      const others = await this.prisma.player.findMany({
        where: {
          gameId: this.gameId,
          id: { not: playerId },
        },
      });
      targetIds = others.map(p => p.id);
    }

    const doubled = this.doubleRentActive;
    if (doubled) {
      rentAmount *= 2;
      this.doubleRentActive = false;
    }

    const name = await this.nameOf(playerId);
    const colorName = this.colour(rentColor);
    const who = rentCard.rentType === RentType.WILD
      ? await this.nameOf(targetIds[0])
      : 'everyone';
    this.log(
      `${name} charged ${who} ${this.money(rentAmount)} ${colorName} rent${doubled ? ' (doubled)' : ''}`
    );

    const requests = await this.requestPayments(playerId, targetIds, rentAmount, 'Rent', rentColor);

    if (rentCard.rentType === RentType.WILD) {
      return { playerId, card, actionRequest: requests[0] };
    }
    return { playerId, card, actionRequests: requests };
  }

  // --------------------------------------------------------------------------
  // Actions played against other players
  // --------------------------------------------------------------------------

  private async payableTotal(playerId: string): Promise<number> {
    const bank = await this.getBank(playerId);
    const sets = await this.getSets(playerId);
    let total = bank.reduce((sum, c) => sum + c.value, 0);
    for (const set of sets) {
      for (const prop of set.properties) total += prop.value;
      for (const building of buildingCards(set)) total += building.value;
    }
    return total;
  }

  private async hasJustSayNo(playerId: string): Promise<boolean> {
    const hand = await this.getHand(playerId);
    return hand.some(c => this.isJustSayNo(c));
  }

  /**
   * Asks each target to pay. A player with nothing on the table owes nothing,
   * so no request is made for them.
   */
  private async requestPayments(
    fromPlayerId: string,
    targetIds: string[],
    amount: number,
    cardName: string,
    rentColor?: PropertyColor
  ): Promise<PendingAction[]> {
    const requests: PendingAction[] = [];

    for (const targetId of targetIds) {
      if ((await this.payableTotal(targetId)) === 0) {
        this.log(`${await this.nameOf(targetId)} has nothing to pay with`);
        continue;
      }

      const request: PendingAction = {
        actionId: this.nextActionId('pay'),
        type: 'payment',
        cardName,
        fromPlayerId,
        targetPlayerId: targetId,
        awaitingPlayerId: targetId,
        justSayNoCount: 0,
        amount,
        rentColor,
      };
      this.storePendingAction(request.actionId, request);
      requests.push(request);
    }

    return requests;
  }

  /**
   * Sly Deal, Force Deal and Deal Breaker. If the target holds a Just Say No
   * they get the chance to use it; otherwise the action happens right away.
   */
  private async startSteal(
    fromPlayerId: string,
    targetPlayerId: string,
    type: PendingActionType,
    cardName: string,
    fields: Pick<PendingAction, 'targetCardId' | 'myCardId' | 'setId' | 'detail'>
  ): Promise<PendingAction | undefined> {
    const action: PendingAction = {
      actionId: this.nextActionId('act'),
      type,
      cardName,
      fromPlayerId,
      targetPlayerId,
      awaitingPlayerId: targetPlayerId,
      justSayNoCount: 0,
      ...fields,
    };

    if (await this.hasJustSayNo(targetPlayerId)) {
      this.storePendingAction(action.actionId, action);
      this.log(
        `${await this.nameOf(fromPlayerId)} played ${cardName} on ${await this.nameOf(targetPlayerId)} for ${fields.detail}`
      );
      return action;
    }

    await this.executeSteal(action);
    // It went through at once: the target is shown what moved all the same
    if (this.playingCardId) action.cardId = this.playingCardId;
    this.finish(action, 'done');
    return undefined;
  }

  /** A card on a player's table, as it sits there. */
  private async tableCard(playerId: string, cardId: string | undefined): Promise<MovedCard | undefined> {
    if (!cardId) return undefined;
    for (const set of await this.getSets(playerId)) {
      const card = [...set.properties, ...buildingCards(set)].find(c => c.id === cardId);
      if (card) {
        return { card, activeColor: card.type === CardType.PROPERTY_WILDCARD ? set.color : undefined };
      }
    }
    return undefined;
  }

  /** What a steal is about to move, read before it moves. */
  private async cardsToMove(action: PendingAction): Promise<MovedCards | undefined> {
    if (action.type === 'deal-breaker') {
      const set = (await this.getSets(action.targetPlayerId)).find(s => s.id === action.setId);
      if (!set) return undefined;
      return {
        taken: [...set.properties, ...buildingCards(set)].map(card => ({
          card,
          activeColor: card.type === CardType.PROPERTY_WILDCARD ? set.color : undefined,
        })),
        setColor: set.color,
      };
    }
    const taken = await this.tableCard(action.targetPlayerId, action.targetCardId);
    if (!taken) return undefined;
    const given = action.type === 'force-deal' ? await this.tableCard(action.fromPlayerId, action.myCardId) : undefined;
    return { taken: [taken], given };
  }

  private async executeSteal(action: PendingAction) {
    const from = await this.nameOf(action.fromPlayerId);
    const target = await this.nameOf(action.targetPlayerId);
    const moving = await this.cardsToMove(action);

    switch (action.type) {
      case 'sly-deal':
        await this.stealProperty(action.fromPlayerId, action.targetPlayerId, action.targetCardId!);
        this.log(`${from} took ${action.detail} from ${target} with Sly Deal`);
        break;
      case 'force-deal':
        await this.swapProperties(
          action.fromPlayerId,
          action.targetPlayerId,
          action.targetCardId!,
          action.myCardId!
        );
        this.log(`${from} used Force Deal on ${target}: took ${action.detail}`);
        break;
      case 'deal-breaker':
        await this.stealPropertySet(action.fromPlayerId, action.targetPlayerId, action.setId!);
        this.log(`${from} took ${action.detail} from ${target} with Deal Breaker`);
        break;
      default:
        throw new Error('This action cannot be carried out');
    }
    if (moving) this.moved.set(action.actionId, moving);
  }

  /**
   * The awaiting player's answer to a pending action: accept it, or play a
   * Just Say No. Playing Just Say No never uses one of the three plays.
   */
  async respondToAction(playerId: string, actionId: string, response: ActionResponse) {
    const result = await this.answerAction(playerId, actionId, response);
    await this.persist();
    return result;
  }

  private async answerAction(playerId: string, actionId: string, response: ActionResponse) {
    const action = this.pendingActions.get(actionId);
    if (!action) {
      throw new Error('That action is no longer waiting for a response');
    }
    if (action.awaitingPlayerId !== playerId) {
      throw new Error('You are not the target of this action');
    }

    const isTarget = playerId === action.targetPlayerId;
    const name = await this.nameOf(playerId);

    if (response === 'just-say-no') {
      await this.discardJustSayNo(playerId, actionId);
      action.justSayNoCount += 1;
      this.log(`${name} played Just Say No against ${action.cardName}`);

      const otherId = isTarget ? action.fromPlayerId : action.targetPlayerId;
      if (await this.hasJustSayNo(otherId)) {
        // The other side may answer with a Just Say No of their own
        action.awaitingPlayerId = otherId;
        return { status: 'countered' as const, action };
      }

      if (isTarget) {
        this.finish(action, 'blocked');
        this.log(`${action.cardName} was cancelled`);
        return { status: 'cancelled' as const, action };
      }
      return this.carryOut(action);
    }

    if (isTarget) {
      if (action.type === 'payment') {
        throw new Error('Choose the cards you want to pay with');
      }
      return this.carryOut(action);
    }

    // The player who started it lets the Just Say No stand
    this.finish(action, 'blocked');
    this.log(`${action.cardName} was cancelled`);
    return { status: 'cancelled' as const, action };
  }

  /** The action goes ahead: steals happen now, payments go back to the payer. */
  private async carryOut(action: PendingAction) {
    if (action.type === 'payment') {
      if ((await this.payableTotal(action.targetPlayerId)) === 0) {
        this.finish(action, 'done');
        return { status: 'resolved' as const, action };
      }
      action.awaitingPlayerId = action.targetPlayerId;
      return { status: 'awaiting-payment' as const, action };
    }

    try {
      await this.executeSteal(action);
    } catch (error) {
      // The table changed while this was waiting (the card is gone, the set is
      // now complete, and so on), so there is nothing left to take.
      this.finish(action, 'blocked');
      this.log(`${action.cardName} could not be completed`);
      return { status: 'cancelled' as const, action };
    }
    this.finish(action, 'done');
    return { status: 'resolved' as const, action };
  }

  private async discardJustSayNo(playerId: string, actionId: string) {
    const hand = await this.getHand(playerId);
    const jsnIndex = hand.findIndex(c => this.isJustSayNo(c));

    if (jsnIndex === -1) {
      throw new Error('No Just Say No card in hand');
    }

    const [jsnCard] = hand.splice(jsnIndex, 1);
    await this.saveHand(playerId, hand);
    await this.addToDiscard(jsnCard);

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'just-say-no',
        payload: { actionId } as any,
      },
    });
  }

  /** Pays a pending payment request with the chosen cards. */
  async payPendingAction(playerId: string, actionId: string, paymentCardIds: string[]) {
    const action = this.pendingActions.get(actionId);
    if (!action || action.type !== 'payment') {
      throw new Error('Pending action not found');
    }
    if (action.targetPlayerId !== playerId) {
      throw new Error('This payment is not addressed to you');
    }
    if (action.awaitingPlayerId !== playerId) {
      throw new Error('Waiting for the other player to answer your Just Say No');
    }

    const result = await this.resolvePayment(
      playerId,
      action.fromPlayerId,
      action.amount ?? 0,
      paymentCardIds
    );
    this.finish(action, 'done');
    await this.persist();

    return {
      ...result,
      actionId,
      debtorId: playerId,
      creditorId: action.fromPlayerId,
    };
  }

  // --------------------------------------------------------------------------
  // Players who have left the table
  // --------------------------------------------------------------------------

  /**
   * Answers everything that is waiting on a player who is not there to answer
   * it, so the others can keep playing. Steals against them go ahead, payments
   * they owe are made for them, and a Just Say No played against their own
   * action is left to stand. Returns how many actions were settled.
   */
  async answerForAbsentPlayer(playerId: string): Promise<number> {
    const waiting = this.getPendingActionsForPlayer(playerId);
    const name = await this.nameOf(playerId);

    for (const action of waiting) {
      if (action.targetPlayerId !== playerId) {
        this.finish(action, 'blocked');
        this.log(`${name} is away, so their ${action.cardName} stays cancelled`);
      } else if (action.type === 'payment') {
        const amount = action.amount ?? 0;
        const cardIds = await this.choosePayment(playerId, amount);
        this.log(`${name} is away, so their payment was made for them`);
        await this.resolvePayment(playerId, action.fromPlayerId, amount, cardIds);
        this.finish(action, 'done');
      } else {
        this.log(`${name} is away, so ${action.cardName} goes ahead`);
        await this.carryOut(action);
      }
    }

    await this.persist();
    return waiting.length;
  }

  /**
   * Picks the cards to pay a debt with when the player is not there to choose.
   * Money goes first; loose properties, buildings and cards from complete sets
   * are given up only when that avoids a large overpayment or cannot be helped.
   */
  private async choosePayment(playerId: string, amount: number): Promise<string[]> {
    const payable: PayableCard[] = [];
    for (const card of await this.getBank(playerId)) {
      payable.push({ card, cost: 0 });
    }
    for (const set of await this.getSets(playerId)) {
      for (const card of set.properties) {
        if (card.value <= 0) continue;
        payable.push({ card, cost: set.isComplete ? 20 : 3 });
      }
      for (const card of buildingCards(set)) {
        payable.push({ card, cost: 4 });
      }
    }

    const total = payable.reduce((sum, p) => sum + p.card.value, 0);
    if (total <= amount) return payable.map(p => p.card.id);

    // For every total that can be paid, the least painful cards that make it
    let best = new Map<number, { cost: number; ids: string[] }>([[0, { cost: 0, ids: [] }]]);
    for (const { card, cost } of payable) {
      const next = new Map(best);
      for (const [sum, entry] of best) {
        const newSum = sum + card.value;
        const newCost = entry.cost + cost;
        const existing = next.get(newSum);
        if (!existing || newCost < existing.cost) {
          next.set(newSum, { cost: newCost, ids: [...entry.ids, card.id] });
        }
      }
      best = next;
    }

    let chosen: { score: number; ids: string[] } | null = null;
    for (const [sum, entry] of best) {
      if (sum < amount) continue;
      const score = entry.cost + (sum - amount);
      if (!chosen || score < chosen.score) chosen = { score, ids: entry.ids };
    }
    return chosen ? chosen.ids : payable.map(p => p.card.id);
  }

  /**
   * Ends the turn of a player who is not there to end it. Their hand is left
   * as it is, even above 7 cards; they discard at the end of their next turn.
   */
  async skipTurn(playerId: string): Promise<string> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: { players: { orderBy: { position: 'asc' } } },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('It is not their turn');
    }
    this.assertNotOver(game);

    return this.passTurn(game, playerId, 'skip-turn', `${await this.nameOf(playerId)} is away, so their turn was skipped`);
  }

  // --------------------------------------------------------------------------
  // Moving cards between players
  // --------------------------------------------------------------------------

  private async drawExtraCards(playerId: string, count: number): Promise<AnyCard[]> {
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });

    let drawPile = [...((gameState?.drawPile as unknown as AnyCard[]) || [])];
    let discardPile = [...((gameState?.discardPile as unknown as AnyCard[]) || [])];
    const drawnCards: AnyCard[] = [];

    for (let i = 0; i < count; i++) {
      if (drawPile.length === 0) {
        drawPile = shuffleDeck(discardPile);
        discardPile = [];
      }

      if (drawPile.length > 0) {
        drawnCards.push(drawPile.shift()!);
      }
    }

    const hand = await this.getHand(playerId);
    hand.push(...drawnCards);
    await this.saveHand(playerId, hand);

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { drawPile: drawPile as any, discardPile: discardPile as any },
    });

    return drawnCards;
  }

  private async stealProperty(playerId: string, targetPlayerId: string, targetCardId: string) {
    const targetSets = await this.getSets(targetPlayerId);
    const stolen = this.findLooseCard(targetSets, targetCardId);

    if (!stolen) {
      throw new Error('Property not found or cannot be stolen from a complete set');
    }

    this.removeLooseCard(stolen);
    await this.saveSets(targetPlayerId, targetSets);

    if (stolen.isBuilding) {
      // A house or hotel taken on its own is kept as money
      await this.addToBank(playerId, stolen.card);
    } else {
      // The card keeps the color it was being used as, and joins the thief's
      // unfinished set of that color if they have one.
      const thiefSets = await this.getSets(playerId);
      this.addPropertyToSets(thiefSets, stolen.card as TableCard, stolen.set.color);
      await this.saveSets(playerId, thiefSets);
    }

    return { stolenCard: stolen.card };
  }

  private async swapProperties(
    playerId: string,
    targetPlayerId: string,
    targetCardId: string,
    myCardId: string
  ) {
    const mySets = await this.getSets(playerId);
    const targetSets = await this.getSets(targetPlayerId);

    const mine = this.findLooseCard(mySets, myCardId);
    if (!mine) {
      throw new Error('Your card not found or is in a complete set');
    }

    const theirs = this.findLooseCard(targetSets, targetCardId);
    if (!theirs) {
      throw new Error('Target card not found or is in a complete set');
    }

    this.removeLooseCard(mine);
    this.removeLooseCard(theirs);

    // Properties go into the other player's sets; a house or hotel is kept as money
    const myRemaining = this.cleanSets(mySets);
    const targetRemaining = this.cleanSets(targetSets);
    if (!theirs.isBuilding) {
      this.addPropertyToSets(myRemaining, theirs.card as TableCard, theirs.set.color);
    }
    if (!mine.isBuilding) {
      this.addPropertyToSets(targetRemaining, mine.card as TableCard, mine.set.color);
    }

    await this.saveSets(playerId, myRemaining);
    await this.saveSets(targetPlayerId, targetRemaining);

    if (theirs.isBuilding) await this.addToBank(playerId, theirs.card);
    if (mine.isBuilding) await this.addToBank(targetPlayerId, mine.card);

    return { myCard: mine.card, targetCard: theirs.card };
  }

  private async stealPropertySet(playerId: string, targetPlayerId: string, setId: string) {
    const targetSets = await this.getSets(targetPlayerId);
    const setIndex = targetSets.findIndex(s => s.id === setId);

    if (setIndex === -1) {
      throw new Error('Property set not found');
    }

    const targetSet = targetSets[setIndex];

    if (!targetSet.isComplete) {
      throw new Error('Can only steal complete property sets with Deal Breaker');
    }

    targetSets.splice(setIndex, 1);
    await this.saveSets(targetPlayerId, targetSets);

    // The set moves whole, with any house and hotel on it
    const thiefSets = await this.getSets(playerId);
    const stolenSet: PropertySet = {
      ...targetSet,
      id: `set-${Date.now()}-${Math.random()}`,
    };
    thiefSets.push(stolenSet);
    await this.saveSets(playerId, thiefSets);

    return { stolenSet };
  }

  /**
   * Flip a property wildcard to a different color.
   * Can only be done during the player's turn.
   * Does NOT consume an action.
   */
  async flipWildcard(
    playerId: string,
    cardId: string,
    newColor: PropertyColor
  ): Promise<{ success: boolean; oldColor: PropertyColor; newColor: PropertyColor }> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Can only flip wildcards during your turn');
    }
    this.assertNotOver(game);

    const propertySets = await this.getSets(playerId);
    const loc = this.findTableCard(propertySets, cardId);

    if (!loc) {
      throw new Error('Wildcard not found in your properties');
    }

    const card = propertySets[loc.setIndex].properties[loc.cardIndex];
    if (card.type !== CardType.PROPERTY_WILDCARD) {
      throw new Error('Card is not a wildcard');
    }

    if (!(card as PropertyWildcard).colors.includes(newColor)) {
      throw new Error('Invalid color for this wildcard');
    }

    const oldColor = propertySets[loc.setIndex].color;

    if (oldColor === newColor) {
      throw new Error('Card is already assigned to this color');
    }

    propertySets[loc.setIndex].properties.splice(loc.cardIndex, 1);
    const remaining = this.cleanSets(propertySets);
    this.addPropertyToSets(remaining, card, newColor);
    await this.saveSets(playerId, remaining);

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'flip-wildcard',
        payload: { cardId, oldColor, newColor } as any,
      },
    });

    this.log(
      `${await this.nameOf(playerId)} moved a wildcard from ${this.colour(oldColor)} to ${this.colour(newColor)}`
    );

    return { success: true, oldColor, newColor };
  }

  private async addBuildingToSet(
    playerId: string,
    setId: string,
    buildingCard: ActionCard
  ): Promise<PropertyColor> {
    const isHotel = buildingCard.actionType === ActionType.HOTEL;
    const sets = await this.getSets(playerId);
    const setIndex = sets.findIndex(s => s.id === setId);

    if (setIndex === -1) {
      throw new Error('Property set not found');
    }

    const set = sets[setIndex];

    // Cannot place houses or hotels on Railroad or Utility sets
    if (set.color === PropertyColor.RAILROAD || set.color === PropertyColor.UTILITY) {
      throw new Error('Cannot place houses or hotels on Railroad or Utility sets');
    }

    if (!set.isComplete) {
      throw new Error('Can only add buildings to complete property sets');
    }

    if (isHotel) {
      if (!set.hasHouse) {
        throw new Error('Must have a house before adding a hotel');
      }
      if (set.hasHotel) {
        throw new Error('This set already has a hotel');
      }
      set.hasHotel = true;
      set.hotelCard = buildingCard;
    } else {
      if (set.hasHouse) {
        throw new Error('This set already has a house');
      }
      set.hasHouse = true;
      set.houseCard = buildingCard;
    }

    await this.saveSets(playerId, sets);
    return set.color;
  }

  // --------------------------------------------------------------------------
  // Payment
  // --------------------------------------------------------------------------

  async resolvePayment(
    debtorId: string,
    creditorId: string,
    requiredAmount: number,
    paymentCardIds: string[]
  ): Promise<{ paidAmount: number; paidCards: AnyCard[] }> {
    const bankCards = await this.getBank(debtorId);
    const propertySets = await this.getSets(debtorId);

    let payableTotal = bankCards.reduce((sum, c) => sum + c.value, 0);
    let tableCardCount = bankCards.length;
    for (const set of propertySets) {
      for (const card of [...set.properties, ...buildingCards(set)]) {
        payableTotal += card.value;
        tableCardCount += 1;
      }
    }

    // If debtor has nothing on table, no payment required
    if (tableCardCount === 0) {
      return { paidAmount: 0, paidCards: [] };
    }

    // Collect the cards being paid, remembering the color each property was used as
    const paidCards: AnyCard[] = [];
    const paidColors = new Map<string, PropertyColor>();
    let paidAmount = 0;

    for (const cardId of paymentCardIds) {
      const bankIndex = bankCards.findIndex(c => c.id === cardId);
      if (bankIndex !== -1) {
        const [card] = bankCards.splice(bankIndex, 1);
        paidCards.push(card);
        paidAmount += card.value;
        continue;
      }

      // A house or hotel on the table
      const builtOn = propertySets.find(s => buildingCards(s).some(c => c.id === cardId));
      if (builtOn) {
        const building = buildingCards(builtOn).find(c => c.id === cardId)!;
        this.removeBuilding(builtOn, building);
        paidCards.push(building);
        paidAmount += building.value;
        continue;
      }

      const loc = this.findTableCard(propertySets, cardId);
      if (!loc) {
        throw new Error(`Card ${cardId} not found in bank or properties`);
      }

      const set = propertySets[loc.setIndex];
      const card = set.properties[loc.cardIndex];

      // Cannot use $0 wildcards for payment
      if (card.type === CardType.PROPERTY_WILDCARD && card.value === 0) {
        throw new Error('Cannot use multi-color wildcards for payment: they have no money value');
      }

      set.properties.splice(loc.cardIndex, 1);
      paidCards.push(card);
      paidColors.set(card.id, set.color);
      paidAmount += card.value;
    }

    // You pay in full, or with everything you have if you cannot. No change is given.
    if (paidAmount < requiredAmount && paidAmount < payableTotal) {
      throw new Error(
        `You owe ${this.money(requiredAmount)}. Pay the full amount, or everything you have if you cannot.`
      );
    }

    await this.saveBank(debtorId, bankCards);
    await this.saveSets(debtorId, propertySets);

    // Transfer to creditor: money and banked actions go to their bank,
    // properties go to their property area.
    const creditorBankCards = await this.getBank(creditorId);
    const creditorPropertySets = await this.getSets(creditorId);

    for (const card of paidCards) {
      if (card.type === CardType.PROPERTY || card.type === CardType.PROPERTY_WILDCARD) {
        this.addPropertyToSets(creditorPropertySets, card as TableCard, paidColors.get(card.id));
      } else {
        creditorBankCards.push(card);
      }
    }

    await this.saveBank(creditorId, creditorBankCards);
    await this.saveSets(creditorId, creditorPropertySets);

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId: debtorId,
        actionType: 'payment',
        payload: {
          to: creditorId,
          amount: paidAmount,
          cardIds: paymentCardIds,
        } as any,
      },
    });

    const properties = paidCards
      .filter(c => c.type === CardType.PROPERTY || c.type === CardType.PROPERTY_WILDCARD)
      .map(c => this.describeCard(c));
    this.log(
      `${await this.nameOf(debtorId)} paid ${await this.nameOf(creditorId)} ${this.money(paidAmount)}` +
        (properties.length > 0 ? ` (including ${properties.join(', ')})` : '')
    );

    return { paidAmount, paidCards };
  }

  // --------------------------------------------------------------------------
  // Discard, end turn, win
  // --------------------------------------------------------------------------

  async discardCard(playerId: string, cardId: string): Promise<AnyCard> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }
    this.assertNotOver(game);

    const hand = await this.getHand(playerId);

    if (hand.length <= MAX_HAND_SIZE) {
      throw new Error('You can only discard when you have more than 7 cards');
    }

    const cardIndex = hand.findIndex(c => c.id === cardId);
    if (cardIndex === -1) {
      throw new Error('Card not in hand');
    }

    const [card] = hand.splice(cardIndex, 1);
    await this.saveHand(playerId, hand);
    await this.addToDiscard(card);

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'discard',
        payload: { cardId } as any,
      },
    });

    this.log(`${await this.nameOf(playerId)} discarded ${this.describeCard(card)}`);

    return card;
  }

  async endTurn(playerId: string): Promise<string> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: { players: { orderBy: { position: 'asc' } } },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }
    this.assertNotOver(game);

    await this.assertNothingWaitingOn(playerId);

    // Check hand limit (max 7 cards)
    const hand = await this.getHand(playerId);
    if (hand.length > MAX_HAND_SIZE) {
      throw new Error('Must discard down to 7 cards before ending turn');
    }

    return this.passTurn(game, playerId, 'end-turn', `${await this.nameOf(playerId)} ended their turn`);
  }

  /**
   * Ends the current player's turn automatically once all 3 plays are used,
   * nothing they played is waiting on an answer, and their hand is at or under
   * the 7-card limit. Returns the next player's id if the turn ended.
   */
  async endTurnIfDone(): Promise<string | null> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: { players: { orderBy: { position: 'asc' } } },
    });

    if (
      !game ||
      game.status !== 'IN_PROGRESS' ||
      game.winnerId ||
      !game.currentPlayerId ||
      !game.cardsDrawnThisTurn ||
      game.actionsLeft > 0
    ) {
      return null;
    }

    if (this.getPendingActions().some(a => a.fromPlayerId === game.currentPlayerId)) {
      return null;
    }

    const hand = await this.getHand(game.currentPlayerId);
    if (hand.length > MAX_HAND_SIZE) {
      return null;
    }

    return this.passTurn(
      game,
      game.currentPlayerId,
      'end-turn',
      `${await this.nameOf(game.currentPlayerId)} ended their turn`
    );
  }

  private async passTurn(
    game: { turnNumber: number; players: { id: string }[] },
    playerId: string,
    actionType: string,
    logLine: string
  ): Promise<string> {
    const currentIndex = game.players.findIndex(p => p.id === playerId);
    const nextIndex = (currentIndex + 1) % game.players.length;
    const nextPlayer = game.players[nextIndex];

    await this.prisma.game.update({
      where: { id: this.gameId },
      data: {
        currentPlayerId: nextPlayer.id,
        turnNumber: game.turnNumber + 1,
        actionsLeft: 3,
        cardsDrawnThisTurn: false,
      },
    });

    // An unused Double The Rent does not carry over to the next player
    this.doubleRentActive = false;

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType,
        payload: {} as any,
      },
    });

    this.log(logLine);
    this.log(`— ${await this.nameOf(nextPlayer.id)}'s turn —`);
    await this.persist();

    return nextPlayer.id;
  }

  async checkWinner(): Promise<string | null> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: {
        players: {
          include: { properties: true },
        },
      },
    });

    if (!game) return null;

    // Already decided and announced
    if (game.winnerId) return null;

    for (const player of game.players) {
      let propertySets = (player.properties?.propertySets as unknown as PropertySet[]) || [];
      // Sets saved split in two before they were joined automatically are joined now
      if (this.hasSplitSets(propertySets)) {
        await this.saveSets(player.id, propertySets);
        propertySets = await this.getSets(player.id);
      }
      const completeSets = propertySets.filter(s => s.isComplete);

      // Win requires 3 complete sets of DIFFERENT colors
      const uniqueCompleteColors = new Set(completeSets.map(s => s.color));
      if (uniqueCompleteColors.size >= 3) {
        // Only where no winner is set yet, so a win is never counted twice
        const won = await this.prisma.game.updateMany({
          where: { id: this.gameId, winnerId: null },
          data: {
            winnerId: player.id,
            status: 'COMPLETED',
          },
        });
        if (won.count === 0) return null;
        await this.recordWin(player, game.players);

        this.pendingActions.clear();
        this.doubleRentActive = false;
        this.log(`${player.name ?? 'A player'} wins with 3 complete sets!`);
        await this.persist();

        return player.id;
      }
    }

    return null;
  }

  /**
   * Adds the win to the group's running score and updates lifetime stats for
   * any signed-in players. The game is already over by now, so a failure here
   * is logged and the game carries on.
   */
  private async recordWin(
    winner: { name: string; userId?: string | null },
    players: { name: string; userId?: string | null }[]
  ) {
    try {
      const key = tableKey(players.map(p => p.name));
      if (key) {
        const data: { tableKey: string; winnerKey: string; winnerUserId?: string } = {
          tableKey: key,
          winnerKey: nameKey(winner.name),
        };
        if (winner.userId) data.winnerUserId = winner.userId;
        await this.prisma.gameResult.create({ data });
      }
    } catch (error) {
      console.error('Could not save the win to the score:', error);
    }

    try {
      if (!this.prisma.user) return;
      const participantUserIds = [...new Set(players.map(p => p.userId).filter((id): id is string => !!id))];
      if (participantUserIds.length > 0) {
        await this.prisma.user.updateMany({
          where: { id: { in: participantUserIds } },
          data: { gamesPlayed: { increment: 1 } },
        });
      }
      if (winner.userId) {
        await this.prisma.user.update({
          where: { id: winner.userId },
          data: { gamesWon: { increment: 1 } },
        });
      }
    } catch (error) {
      console.error('Could not update signed-in player stats:', error);
    }
  }
}
