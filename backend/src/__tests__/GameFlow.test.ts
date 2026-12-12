import { GameEngine } from '../game/GameEngine';
import {
  CardType,
  ActionType,
  PropertyColor,
  RentType,
  AnyCard,
  PropertyCard,
  PropertyWildcard,
  PropertySet,
  ActionCard,
  RentCard,
  MoneyCard,
} from '../../../shared/types';
import { PROPERTY_SET_SIZES, PROPERTY_RENT_VALUES } from '../../../shared/cards';

// These tests run the engine against a small in-memory database that keeps
// state between calls, so they check what actually ends up on the table.

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

interface Seed {
  hands?: Record<string, AnyCard[]>;
  banks?: Record<string, AnyCard[]>;
  sets?: Record<string, PropertySet[]>;
  drawPile?: AnyCard[];
  discardPile?: AnyCard[];
  actionsLeft?: number;
  cardsDrawnThisTurn?: boolean;
  players?: string[];
  userIds?: Record<string, string>;
}

function createGame(seed: Seed = {}) {
  const playerIds = seed.players ?? ['p1', 'p2', 'p3'];
  const db = {
    game: {
      id: 'game-1',
      status: 'IN_PROGRESS',
      currentPlayerId: playerIds[0],
      winnerId: null as string | null,
      turnNumber: 1,
      actionsLeft: seed.actionsLeft ?? 3,
      cardsDrawnThisTurn: seed.cardsDrawnThisTurn ?? true,
    },
    gameState: {
      drawPile: clone(seed.drawPile ?? []),
      discardPile: clone(seed.discardPile ?? []),
      pendingState: null as unknown,
    },
    players: playerIds.map((id, position) => ({
      id,
      name: id.toUpperCase(),
      position,
      userId: seed.userIds?.[id] ?? null,
    })),
    results: [] as { tableKey: string; winnerKey: string; winnerUserId?: string }[],
    users: Object.fromEntries(
      Object.values(seed.userIds ?? {}).map(uid => [uid, { id: uid, gamesPlayed: 0, gamesWon: 0 }])
    ) as Record<string, { id: string; gamesPlayed: number; gamesWon: number }>,
    hands: {} as Record<string, AnyCard[]>,
    banks: {} as Record<string, AnyCard[]>,
    sets: {} as Record<string, PropertySet[]>,
  };

  for (const id of playerIds) {
    db.hands[id] = clone(seed.hands?.[id] ?? []);
    db.banks[id] = clone(seed.banks?.[id] ?? []);
    db.sets[id] = clone(seed.sets?.[id] ?? []);
  }

  const prisma = {
    $transaction: (work: (tx: unknown) => unknown): unknown => work(prisma),
    game: {
      findUnique: async () => ({
        ...clone(db.game),
        gameState: clone(db.gameState),
        players: clone(db.players).map(p => ({
          ...p,
          properties: { propertySets: clone(db.sets[p.id]) },
        })),
      }),
      update: async ({ data }: any) => {
        Object.assign(db.game, data);
        return {};
      },
      updateMany: async ({ where, data }: any) => {
        if (where.winnerId === null && db.game.winnerId) return { count: 0 };
        Object.assign(db.game, data);
        return { count: 1 };
      },
    },
    gameResult: {
      create: async ({ data }: any) => {
        db.results.push(clone(data));
        return {};
      },
    },
    user: {
      updateMany: async ({ where, data }: any) => {
        for (const id of where?.id?.in ?? []) {
          if (db.users[id] && data?.gamesPlayed?.increment) {
            db.users[id].gamesPlayed += data.gamesPlayed.increment;
          }
        }
        return {};
      },
      update: async ({ where, data }: any) => {
        const user = db.users[where?.id];
        if (user && data?.gamesWon?.increment) {
          user.gamesWon += data.gamesWon.increment;
        }
        return {};
      },
    },
    gameState: {
      findUnique: async () => clone(db.gameState),
      update: async ({ data }: any) => {
        Object.assign(db.gameState, clone(data));
        return {};
      },
    },
    player: {
      findMany: async ({ where }: any = {}) =>
        clone(db.players.filter(p => !where?.id?.not || p.id !== where.id.not)),
    },
    playerHand: {
      findUnique: async ({ where }: any) => ({ cards: clone(db.hands[where.playerId]) }),
      update: async ({ where, data }: any) => {
        db.hands[where.playerId] = clone(data.cards);
        return {};
      },
    },
    playerBank: {
      findUnique: async ({ where }: any) => ({ cards: clone(db.banks[where.playerId]) }),
      update: async ({ where, data }: any) => {
        db.banks[where.playerId] = clone(data.cards);
        return {};
      },
    },
    playerProperties: {
      findUnique: async ({ where }: any) => ({ propertySets: clone(db.sets[where.playerId]) }),
      update: async ({ where, data }: any) => {
        db.sets[where.playerId] = clone(data.propertySets);
        return {};
      },
    },
    gameAction: {
      create: async () => ({}),
    },
  };

  return {
    db,
    engine: new GameEngine('game-1', prisma as any),
    // A second engine on the same database, as after a server restart
    restart: async () => {
      const engine = new GameEngine('game-1', prisma as any);
      await engine.restore();
      return engine;
    },
  };
}

const money = (value: number, id: string): MoneyCard => ({ id, type: CardType.MONEY, value });

const prop = (color: PropertyColor, id: string, value = 2): PropertyCard => ({
  id,
  type: CardType.PROPERTY,
  color,
  name: id,
  value,
  rentValues: PROPERTY_RENT_VALUES[color],
});

const wild = (colors: PropertyColor[], id: string, value = 2): PropertyWildcard => ({
  id,
  type: CardType.PROPERTY_WILDCARD,
  colors,
  value,
});

const action = (actionType: ActionType, id: string, value = 3): ActionCard => ({
  id,
  type: CardType.ACTION,
  actionType,
  value,
  description: actionType,
});

const rent = (id: string, colors?: PropertyColor[]): RentCard => ({
  id,
  type: CardType.RENT,
  rentType: colors ? RentType.STANDARD : RentType.WILD,
  value: colors ? 1 : 3,
  colors,
});

function set(
  color: PropertyColor,
  properties: (PropertyCard | PropertyWildcard)[],
  options: Partial<PropertySet> = {}
): PropertySet {
  const maxSize = PROPERTY_SET_SIZES[color];
  const rents = PROPERTY_RENT_VALUES[color];
  return {
    id: `set-${color}-${properties.map(p => p.id).join('-')}`,
    color,
    properties,
    hasHouse: false,
    hasHotel: false,
    isComplete: properties.length >= maxSize,
    maxSize,
    rentValue: properties.length ? rents[Math.min(properties.length, rents.length) - 1] : 0,
    ...options,
  };
}

const ids = (cards: { id: string }[]) => cards.map(c => c.id);

describe('Playing cards', () => {
  it('keeps the two cards drawn by Pass Go', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.PASS_GO, 'pass-go', 1), money(1, 'm1')] },
      drawPile: [money(2, 'd1'), money(3, 'd2'), money(4, 'd3')],
    });

    await engine.playCard('p1', { cardId: 'pass-go' });

    expect(ids(db.hands.p1).sort()).toEqual(['d1', 'd2', 'm1']);
    expect(ids(db.gameState.drawPile)).toEqual(['d3']);
    expect(ids(db.gameState.discardPile)).toEqual(['pass-go']);
    expect(db.game.actionsLeft).toBe(2);
  });

  it('refuses a play before the turn draw', async () => {
    const { engine } = createGame({
      hands: { p1: [money(1, 'm1')] },
      cardsDrawnThisTurn: false,
    });

    await expect(engine.playCard('p1', { cardId: 'm1' })).rejects.toThrow('Draw your cards');
  });

  it('keeps the card and the play when an action has no target', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.SLY_DEAL, 'sly')] },
    });

    await expect(engine.playCard('p1', { cardId: 'sly' })).rejects.toThrow('Choose a player');

    expect(ids(db.hands.p1)).toEqual(['sly']);
    expect(db.game.actionsLeft).toBe(3);
    expect(db.gameState.discardPile).toHaveLength(0);
  });

  it('does not let Just Say No be played as an ordinary action', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.JUST_SAY_NO, 'jsn', 4)] },
    });

    await expect(engine.playCard('p1', { cardId: 'jsn' })).rejects.toThrow('Just Say No');
    expect(ids(db.hands.p1)).toEqual(['jsn']);

    await engine.playCard('p1', { cardId: 'jsn', playAsMoney: true });
    expect(ids(db.banks.p1)).toEqual(['jsn']);
  });

  it('plays a two-color wildcard as the chosen color', async () => {
    const { db, engine } = createGame({
      hands: { p1: [wild([PropertyColor.PINK, PropertyColor.ORANGE], 'w1')] },
      sets: { p1: [set(PropertyColor.ORANGE, [prop(PropertyColor.ORANGE, 'o1')])] },
    });

    await engine.playCard('p1', { cardId: 'w1', propertyColor: PropertyColor.ORANGE });

    expect(db.sets.p1).toHaveLength(1);
    expect(db.sets.p1[0].color).toBe(PropertyColor.ORANGE);
    expect(ids(db.sets.p1[0].properties)).toEqual(['o1', 'w1']);
    expect(db.sets.p1[0].rentValue).toBe(3);
  });

  it('refuses a wildcard color the card does not have', async () => {
    const { engine } = createGame({
      hands: { p1: [wild([PropertyColor.PINK, PropertyColor.ORANGE], 'w1')] },
    });

    await expect(
      engine.playCard('p1', { cardId: 'w1', propertyColor: PropertyColor.BLUE })
    ).rejects.toThrow('cannot be played as Blue');
  });

  it('moves a wildcard on the table into the set of its other color', async () => {
    const { db, engine } = createGame({
      sets: {
        p1: [
          set(PropertyColor.PINK, [wild([PropertyColor.PINK, PropertyColor.ORANGE], 'w1')]),
          set(PropertyColor.ORANGE, [
            prop(PropertyColor.ORANGE, 'o1'),
            prop(PropertyColor.ORANGE, 'o2'),
          ]),
        ],
      },
    });

    await engine.flipWildcard('p1', 'w1', PropertyColor.ORANGE);

    expect(db.sets.p1).toHaveLength(1);
    expect(db.sets.p1[0].isComplete).toBe(true);
    expect(ids(db.sets.p1[0].properties)).toEqual(['o1', 'o2', 'w1']);
  });

  it('builds a house only on a chosen complete set, once', async () => {
    const blue = set(PropertyColor.BLUE, [
      prop(PropertyColor.BLUE, 'b1'),
      prop(PropertyColor.BLUE, 'b2'),
    ]);
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.HOUSE, 'house-1'), action(ActionType.HOUSE, 'house-2')] },
      sets: { p1: [blue] },
    });

    await expect(engine.playCard('p1', { cardId: 'house-1' })).rejects.toThrow('Choose a complete set');

    await engine.playCard('p1', { cardId: 'house-1', propertySetId: blue.id });
    expect(db.sets.p1[0].hasHouse).toBe(true);
    expect(db.sets.p1[0].rentValue).toBe(11);

    await expect(
      engine.playCard('p1', { cardId: 'house-2', propertySetId: blue.id })
    ).rejects.toThrow('already has a house');
    expect(ids(db.hands.p1)).toEqual(['house-2']);
  });
});

describe('Rent', () => {
  it('doubles the rent, charges the best set, and skips players with nothing', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.DOUBLE_THE_RENT, 'double', 1),
          rent('rent-1', [PropertyColor.GREEN, PropertyColor.BLUE]),
        ],
      },
      sets: {
        p1: [
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b0')]),
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1'), prop(PropertyColor.BLUE, 'b2')]),
        ],
      },
      banks: { p2: [money(10, 'm10')] },
    });

    await engine.playCard('p1', { cardId: 'double' });
    expect(engine.isDoubleRentActive()).toBe(true);

    const result = await engine.playCard('p1', { cardId: 'rent-1', rentColor: PropertyColor.BLUE });

    // p3 has nothing on the table, so only p2 is asked
    expect(result.actionRequests).toHaveLength(1);
    expect(result.actionRequests[0].targetPlayerId).toBe('p2');
    expect(result.actionRequests[0].amount).toBe(16);
    expect(engine.isDoubleRentActive()).toBe(false);
    expect(db.game.actionsLeft).toBe(1);
    expect(ids(db.gameState.discardPile)).toEqual(['rent-1', 'double']);
  });

  it('plays Double The Rent together with the rent card, using two plays', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.DOUBLE_THE_RENT, 'double', 1),
          rent('rent-1', [PropertyColor.GREEN, PropertyColor.BLUE]),
          money(1, 'm1'),
        ],
      },
      sets: { p1: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1')])] },
      banks: { p2: [money(10, 'm10')], p3: [money(10, 'm10b')] },
    });

    const result = await engine.playCard('p1', { cardId: 'rent-1', rentColor: PropertyColor.BLUE, doubleRentCardId: 'double' });

    expect(result.actionRequests.map((r: { amount: number }) => r.amount)).toEqual([6, 6]);
    expect(engine.isDoubleRentActive()).toBe(false);
    expect(db.game.actionsLeft).toBe(1);
    expect(ids(db.hands.p1)).toEqual(['m1']);
    expect(ids(db.gameState.discardPile)).toEqual(['rent-1', 'double']);
    expect(engine.getLog().slice(-2)).toEqual(['P1 played Double The Rent', 'P1 charged everyone $6M Blue rent (doubled)']);
  });

  it('refuses Double The Rent with the rent card when only one play is left', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.DOUBLE_THE_RENT, 'double', 1),
          rent('rent-1', [PropertyColor.GREEN, PropertyColor.BLUE]),
        ],
      },
      sets: { p1: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1')])] },
      banks: { p2: [money(10, 'm10')] },
    });
    db.game.actionsLeft = 1;

    await expect(
      engine.playCard('p1', { cardId: 'rent-1', rentColor: PropertyColor.BLUE, doubleRentCardId: 'double' })
    ).rejects.toThrow('need 2 plays');
    expect(ids(db.hands.p1)).toEqual(['double', 'rent-1']);
    expect(engine.isDoubleRentActive()).toBe(false);
  });

  it('drops an unused Double The Rent at the end of the turn', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.DOUBLE_THE_RENT, 'double', 1),
          rent('rent-1', [PropertyColor.GREEN, PropertyColor.BLUE]),
        ],
      },
    });

    await engine.playCard('p1', { cardId: 'double' });
    const next = await engine.endTurn('p1');

    expect(next).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
    expect(db.game.cardsDrawnThisTurn).toBe(false);
    expect(engine.isDoubleRentActive()).toBe(false);
  });
});

describe('Payments', () => {
  const seed = (): Seed => ({
    hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
    banks: { p2: [money(1, 'm1'), money(3, 'm3'), money(5, 'm5')] },
    sets: {
      p1: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)])],
      p2: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r2', 3)])],
    },
  });

  it('refuses a short payment while the player could pay more', async () => {
    const { db, engine } = createGame(seed());
    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    const actionId = result.actionRequest.actionId;

    await expect(engine.payPendingAction('p2', actionId, [])).rejects.toThrow('You owe $5M');
    await expect(engine.payPendingAction('p2', actionId, ['m1', 'm3'])).rejects.toThrow('You owe $5M');
    await expect(engine.payPendingAction('p3', actionId, ['m5'])).rejects.toThrow('not addressed to you');

    // Nothing moved, and the request is still waiting
    expect(ids(db.banks.p2)).toEqual(['m1', 'm3', 'm5']);
    expect(engine.getPendingAction(actionId)).toBeDefined();
  });

  it('moves money to the bank and properties into the matching set, with no change', async () => {
    const { db, engine } = createGame(seed());
    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });

    const paid = await engine.payPendingAction('p2', result.actionRequest.actionId, ['m3', 'r2']);

    expect(paid.paidAmount).toBe(6);
    expect(ids(db.banks.p2)).toEqual(['m1', 'm5']);
    expect(db.sets.p2).toHaveLength(0);
    expect(ids(db.banks.p1)).toEqual(['m3']);
    // The red card joins p1's existing red set instead of sitting alone
    expect(db.sets.p1).toHaveLength(1);
    expect(ids(db.sets.p1[0].properties)).toEqual(['r1', 'r2']);
    expect(engine.getPendingActions()).toHaveLength(0);
  });

  it('accepts everything a player has when they cannot cover the debt', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(1, 'm1'), money(2, 'm2')] },
    });
    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    const actionId = result.actionRequest.actionId;

    await expect(engine.payPendingAction('p2', actionId, ['m1'])).rejects.toThrow('You owe $5M');

    const paid = await engine.payPendingAction('p2', actionId, ['m1', 'm2']);
    expect(paid.paidAmount).toBe(3);
    expect(db.banks.p2).toHaveLength(0);
  });

  it('asks nothing of a player with an empty table', async () => {
    const { engine } = createGame({
      hands: { p1: [action(ActionType.ITS_MY_BIRTHDAY, 'bday', 2)] },
      banks: { p3: [money(2, 'm2')] },
    });

    const result = await engine.playCard('p1', { cardId: 'bday' });

    expect(result.actionRequests.map((r: any) => r.targetPlayerId)).toEqual(['p3']);
  });
});

describe('Steals and Just Say No', () => {
  const jsn = (id: string) => action(ActionType.JUST_SAY_NO, id, 4);

  const seed = (p1Hand: AnyCard[], p2Hand: AnyCard[]): Seed => ({
    hands: { p1: p1Hand, p2: p2Hand },
    sets: {
      p1: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4)])],
      p2: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b2', 4)])],
    },
  });

  const playSly = (engine: GameEngine) =>
    engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'b2' });

  it('takes the card at once when the target has no Just Say No', async () => {
    const { db, engine } = createGame(seed([action(ActionType.SLY_DEAL, 'sly')], []));

    await playSly(engine);

    expect(db.sets.p2).toHaveLength(0);
    expect(db.sets.p1).toHaveLength(1);
    expect(ids(db.sets.p1[0].properties)).toEqual(['b1', 'b2']);
    expect(db.sets.p1[0].isComplete).toBe(true);
    expect(engine.getPendingActions()).toHaveLength(0);
  });

  it('waits for the target, and Just Say No cancels it', async () => {
    const { db, engine } = createGame(seed([action(ActionType.SLY_DEAL, 'sly')], [jsn('jsn-2')]));

    const result = await playSly(engine);
    const actionId = result.actionRequest.actionId;

    // Nothing has moved yet
    expect(ids(db.sets.p2[0].properties)).toEqual(['b2']);
    expect(engine.getPendingAction(actionId)?.awaitingPlayerId).toBe('p2');

    const response = await engine.respondToAction('p2', actionId, 'just-say-no');

    expect(response.status).toBe('cancelled');
    expect(ids(db.sets.p2[0].properties)).toEqual(['b2']);
    expect(db.hands.p2).toHaveLength(0);
    expect(ids(db.gameState.discardPile)).toEqual(['jsn-2', 'sly']);
    expect(engine.getPendingActions()).toHaveLength(0);
    // Sly Deal still cost p1 a play
    expect(db.game.actionsLeft).toBe(2);
    // p1 is told it was blocked, by the card that started it
    expect(engine.getFinishedActions()).toEqual([
      { actionId, cardId: 'sly', fromPlayerId: 'p1', targetPlayerId: 'p2', outcome: 'blocked', type: 'sly-deal', moved: undefined },
    ]);
  });

  it('lets the attacker answer with their own Just Say No', async () => {
    const { db, engine } = createGame(
      seed([action(ActionType.SLY_DEAL, 'sly'), jsn('jsn-1')], [jsn('jsn-2')])
    );

    const result = await playSly(engine);
    const actionId = result.actionRequest.actionId;

    const first = await engine.respondToAction('p2', actionId, 'just-say-no');
    expect(first.status).toBe('countered');
    expect(engine.getPendingAction(actionId)?.awaitingPlayerId).toBe('p1');
    await expect(engine.respondToAction('p2', actionId, 'accept')).rejects.toThrow('not the target');

    const second = await engine.respondToAction('p1', actionId, 'just-say-no');

    // p2 has no second Just Say No, so the steal goes through
    expect(second.status).toBe('resolved');
    expect(db.sets.p2).toHaveLength(0);
    expect(ids(db.sets.p1[0].properties)).toEqual(['b1', 'b2']);
    expect(db.hands.p1).toHaveLength(0);
    // Just Say No does not use up plays
    expect(db.game.actionsLeft).toBe(2);
    expect(engine.getFinishedActions().map(f => [f.cardId, f.outcome])).toEqual([['sly', 'done']]);
  });

  it('lets the attacker leave a Just Say No unanswered', async () => {
    const { db, engine } = createGame(
      seed([action(ActionType.SLY_DEAL, 'sly'), jsn('jsn-1')], [jsn('jsn-2')])
    );

    const result = await playSly(engine);
    const actionId = result.actionRequest.actionId;
    await engine.respondToAction('p2', actionId, 'just-say-no');
    const response = await engine.respondToAction('p1', actionId, 'accept');

    expect(response.status).toBe('cancelled');
    expect(ids(db.hands.p1)).toEqual(['jsn-1']);
    expect(ids(db.sets.p2[0].properties)).toEqual(['b2']);
  });

  it('takes the card when the target accepts', async () => {
    const { db, engine } = createGame(seed([action(ActionType.SLY_DEAL, 'sly')], [jsn('jsn-2')]));

    const result = await playSly(engine);
    await engine.respondToAction('p2', result.actionRequest.actionId, 'accept');

    expect(db.sets.p2).toHaveLength(0);
    expect(ids(db.hands.p2)).toEqual(['jsn-2']);
    expect(db.sets.p1[0].isComplete).toBe(true);
  });

  it('sends a payment back to the payer after a countered Just Say No', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [action(ActionType.DEBT_COLLECTOR, 'debt'), jsn('jsn-1')],
        p2: [jsn('jsn-2')],
      },
      banks: { p2: [money(5, 'm5')] },
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    const actionId = result.actionRequest.actionId;

    await engine.respondToAction('p2', actionId, 'just-say-no');
    await expect(engine.payPendingAction('p2', actionId, ['m5'])).rejects.toThrow('Waiting for the other player');

    const response = await engine.respondToAction('p1', actionId, 'just-say-no');
    expect(response.status).toBe('awaiting-payment');

    await engine.payPendingAction('p2', actionId, ['m5']);
    expect(ids(db.banks.p1)).toEqual(['m5']);
  });

  it('swaps cards with Force Deal and keeps complete sets safe', async () => {
    const green = set(PropertyColor.GREEN, [
      prop(PropertyColor.GREEN, 'g1'),
      prop(PropertyColor.GREEN, 'g2'),
      prop(PropertyColor.GREEN, 'g3'),
    ]);
    const { db, engine } = createGame({
      hands: {
        p1: [action(ActionType.FORCE_DEAL, 'force-1'), action(ActionType.FORCE_DEAL, 'force-2')],
      },
      sets: {
        p1: [set(PropertyColor.BROWN, [prop(PropertyColor.BROWN, 'br1', 1)])],
        p2: [green, set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b2', 4)])],
      },
    });

    await expect(
      engine.playCard('p1', {
        cardId: 'force-1',
        targetPlayerId: 'p2',
        targetCardId: 'g1',
        myCardId: 'br1',
      })
    ).rejects.toThrow('complete set');

    await engine.playCard('p1', {
      cardId: 'force-1',
      targetPlayerId: 'p2',
      targetCardId: 'b2',
      myCardId: 'br1',
    });

    expect(db.sets.p1.map(s => ids(s.properties))).toEqual([['b2']]);
    expect(db.sets.p2.map(s => ids(s.properties))).toEqual([['g1', 'g2', 'g3'], ['br1']]);
    // p2 had no Just Say No, so it went through at once; p2 is shown what moved
    const [swap] = engine.getFinishedActions();
    expect(swap).toMatchObject({ cardId: 'force-1', type: 'force-deal', outcome: 'done', targetPlayerId: 'p2' });
    expect(swap.moved?.taken.map(m => m.card.id)).toEqual(['b2']);
    expect(swap.moved?.given?.card.id).toBe('br1');
  });

  it('takes a whole set with Deal Breaker and finds the winner', async () => {
    const blue = set(
      PropertyColor.BLUE,
      [prop(PropertyColor.BLUE, 'b1'), prop(PropertyColor.BLUE, 'b2')],
      { hasHouse: true }
    );
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEAL_BREAKER, 'breaker', 5)] },
      sets: {
        p1: [
          set(PropertyColor.BROWN, [prop(PropertyColor.BROWN, 'br1'), prop(PropertyColor.BROWN, 'br2')]),
          set(PropertyColor.UTILITY, [prop(PropertyColor.UTILITY, 'u1'), prop(PropertyColor.UTILITY, 'u2')]),
        ],
        p2: [blue],
      },
    });

    expect(await engine.checkWinner()).toBeNull();

    await engine.playCard('p1', { cardId: 'breaker', targetPlayerId: 'p2', propertySetId: blue.id });

    expect(db.sets.p2).toHaveLength(0);
    expect(db.sets.p1).toHaveLength(3);
    expect(db.sets.p1[2].hasHouse).toBe(true);
    expect(await engine.checkWinner()).toBe('p1');
    expect(db.game.status).toBe('COMPLETED');
    // The win goes on the group's score, under the names at the table
    expect(db.results).toEqual([{ tableKey: 'p1\np2\np3', winnerKey: 'p1' }]);

    // The game is over: no more moves, and the win is only announced and counted once
    expect(await engine.checkWinner()).toBeNull();
    expect(db.results).toHaveLength(1);
    await expect(engine.endTurn('p1')).rejects.toThrow('The game is over');
  });
});

describe('Houses and hotels', () => {
  const blueSet = (options: Partial<PropertySet> = {}) =>
    set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4), prop(PropertyColor.BLUE, 'b2', 4)], options);

  it('keeps the house and hotel cards on the set instead of discarding them', async () => {
    const blue = blueSet();
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.HOUSE, 'house', 3), action(ActionType.HOTEL, 'hotel', 4)] },
      sets: { p1: [blue] },
    });

    await engine.playCard('p1', { cardId: 'house', propertySetId: blue.id });
    await engine.playCard('p1', { cardId: 'hotel', propertySetId: blue.id });

    expect(db.sets.p1[0].houseCard?.id).toBe('house');
    expect(db.sets.p1[0].hotelCard?.id).toBe('hotel');
    // $8M for the set, $3M for the house, $4M for the hotel
    expect(db.sets.p1[0].rentValue).toBe(15);
    expect(db.gameState.discardPile).toHaveLength(0);
    expect(db.hands.p1).toHaveLength(0);
  });

  it('lets a house be used to pay, and takes its rent off the set', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(2, 'm2')] },
      sets: {
        p2: [blueSet({ hasHouse: true, houseCard: action(ActionType.HOUSE, 'house', 3) })],
      },
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    await engine.payPendingAction('p2', result.actionRequest.actionId, ['m2', 'house']);

    expect(ids(db.banks.p1)).toEqual(['m2', 'house']);
    expect(db.banks.p2).toHaveLength(0);
    expect(db.sets.p2[0].hasHouse).toBe(false);
    expect(db.sets.p2[0].houseCard).toBeUndefined();
    expect(db.sets.p2[0].isComplete).toBe(true);
    expect(db.sets.p2[0].rentValue).toBe(8);
  });

  it('counts buildings when working out whether a player can pay in full', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(2, 'm2')] },
      sets: {
        p2: [blueSet({ hasHouse: true, houseCard: action(ActionType.HOUSE, 'house', 3) })],
      },
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });

    // $2M is short of $5M while a $3M house is still on the table
    await expect(
      engine.payPendingAction('p2', result.actionRequest.actionId, ['m2'])
    ).rejects.toThrow('You owe $5M');
    expect(ids(db.banks.p2)).toEqual(['m2']);
  });

  it('pays with a house on a set saved before house cards were kept', async () => {
    const blue = blueSet({ hasHouse: true });
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(2, 'm2')] },
      sets: { p2: [blue] },
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    await engine.payPendingAction('p2', result.actionRequest.actionId, ['m2', `house-${blue.id}`]);

    expect(db.banks.p1.map(c => c.value)).toEqual([2, 3]);
    expect(db.sets.p2[0].hasHouse).toBe(false);
  });

  it('stops counting a hotel when the house under it is paid away', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(2, 'm2')] },
      sets: {
        p2: [
          blueSet({
            hasHouse: true,
            hasHotel: true,
            houseCard: action(ActionType.HOUSE, 'house', 3),
            hotelCard: action(ActionType.HOTEL, 'hotel', 4),
          }),
        ],
      },
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    await engine.payPendingAction('p2', result.actionRequest.actionId, ['m2', 'house']);

    expect(db.sets.p2[0].hasHotel).toBe(true);
    expect(db.sets.p2[0].rentValue).toBe(8);
  });

  it('moves a building to the bank when its set has no properties left', async () => {
    const { db, engine } = createGame({
      hands: { p1: [rent('wild-rent')] },
      sets: {
        p1: [set(PropertyColor.GREEN, [
          prop(PropertyColor.GREEN, 'g1', 4),
          prop(PropertyColor.GREEN, 'g2', 4),
          prop(PropertyColor.GREEN, 'g3', 4),
        ])],
        p2: [blueSet({ hasHouse: true, houseCard: action(ActionType.HOUSE, 'house', 3) })],
      },
    });

    // $7M Green rent: both $4M properties go, and the house stays behind
    const result = await engine.playCard('p1', {
      cardId: 'wild-rent',
      rentColor: PropertyColor.GREEN,
      targetPlayerId: 'p2',
    });
    await engine.payPendingAction('p2', result.actionRequest.actionId, ['b1', 'b2']);

    expect(db.sets.p2).toHaveLength(0);
    expect(ids(db.banks.p2)).toEqual(['house']);
    expect(ids(db.sets.p1[1].properties)).toEqual(['b1', 'b2']);
    expect(db.sets.p1[1].hasHouse).toBe(false);
  });
});

describe('Buildings left on a set that is no longer complete', () => {
  // Bob's Blue set lost a card, so its house is no longer protected
  const strandedHouse = () =>
    set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4)], {
      hasHouse: true,
      houseCard: action(ActionType.HOUSE, 'house', 3),
    });

  it('can be taken with Sly Deal, and goes to the bank', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.SLY_DEAL, 'sly')] },
      sets: { p2: [strandedHouse()] },
    });

    await engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'house' });

    expect(ids(db.banks.p1)).toEqual(['house']);
    expect(db.sets.p1).toHaveLength(0);
    expect(db.sets.p2[0].hasHouse).toBe(false);
    expect(db.sets.p2[0].houseCard).toBeUndefined();
    expect(ids(db.sets.p2[0].properties)).toEqual(['b1']);
  });

  it('cannot be taken while the set is complete', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.SLY_DEAL, 'sly')] },
      sets: {
        p2: [
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4), prop(PropertyColor.BLUE, 'b2', 4)], {
            hasHouse: true,
            houseCard: action(ActionType.HOUSE, 'house', 3),
          }),
        ],
      },
    });

    await expect(
      engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'house' })
    ).rejects.toThrow('complete set');
    expect(db.sets.p2[0].hasHouse).toBe(true);
    expect(ids(db.hands.p1)).toEqual(['sly']);
  });

  it('can be taken with Force Deal in exchange for a property', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.FORCE_DEAL, 'force')] },
      sets: {
        p1: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)])],
        p2: [strandedHouse()],
      },
    });

    await engine.playCard('p1', {
      cardId: 'force',
      targetPlayerId: 'p2',
      targetCardId: 'house',
      myCardId: 'r1',
    });

    expect(ids(db.banks.p1)).toEqual(['house']);
    expect(db.sets.p1).toHaveLength(0);
    expect(db.sets.p2.map(s => `${s.color}:${ids(s.properties)}`)).toEqual(['BLUE:b1', 'RED:r1']);
    expect(db.sets.p2[0].hasHouse).toBe(false);
  });

  it('can be given away in a Force Deal', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.FORCE_DEAL, 'force')] },
      sets: {
        p1: [strandedHouse()],
        p2: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)])],
      },
    });

    await engine.playCard('p1', {
      cardId: 'force',
      targetPlayerId: 'p2',
      targetCardId: 'r1',
      myCardId: 'house',
    });

    expect(ids(db.banks.p2)).toEqual(['house']);
    expect(db.sets.p2).toHaveLength(0);
    expect(db.sets.p1.map(s => `${s.color}:${ids(s.properties)}`)).toEqual(['BLUE:b1', 'RED:r1']);
    expect(db.sets.p1[0].hasHouse).toBe(false);
  });

  it('still waits for a Just Say No', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [action(ActionType.SLY_DEAL, 'sly')],
        p2: [action(ActionType.JUST_SAY_NO, 'jsn', 4)],
      },
      sets: { p2: [strandedHouse()] },
    });

    const result = await engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'house' });
    expect(result.actionRequest.detail).toBe('a House');
    expect(db.sets.p2[0].hasHouse).toBe(true);

    await engine.respondToAction('p2', result.actionRequest.actionId, 'just-say-no');
    expect(db.sets.p2[0].hasHouse).toBe(true);
    expect(db.banks.p1).toHaveLength(0);
  });
});

describe('Server restart', () => {
  it('keeps a payment that was waiting, and it can still be paid', async () => {
    const { db, engine, restart } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(5, 'm5')] },
    });
    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    const actionId = result.actionRequest.actionId;

    const afterRestart = await restart();

    expect(afterRestart.getPendingActionsForPlayer('p2').map(a => a.actionId)).toEqual([actionId]);
    await afterRestart.payPendingAction('p2', actionId, ['m5']);
    expect(ids(db.banks.p1)).toEqual(['m5']);

    // Once paid it is gone for good
    expect((await restart()).getPendingActions()).toHaveLength(0);
  });

  it('keeps a Just Say No stand-off where it was', async () => {
    const jsn = (id: string) => action(ActionType.JUST_SAY_NO, id, 4);
    const { db, engine, restart } = createGame({
      hands: { p1: [action(ActionType.SLY_DEAL, 'sly'), jsn('jsn-1')], p2: [jsn('jsn-2')] },
      sets: { p2: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b2', 4)])] },
    });
    const result = await engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'b2' });
    const actionId = result.actionRequest.actionId;
    await engine.respondToAction('p2', actionId, 'just-say-no');

    const afterRestart = await restart();

    const waiting = afterRestart.getPendingAction(actionId);
    expect(waiting?.awaitingPlayerId).toBe('p1');
    expect(waiting?.justSayNoCount).toBe(1);

    await afterRestart.respondToAction('p1', actionId, 'just-say-no');
    expect(ids(db.sets.p1[0].properties)).toEqual(['b2']);
  });

  it('keeps Double The Rent until the rent card is played', async () => {
    const { engine, restart } = createGame({
      hands: {
        p1: [action(ActionType.DOUBLE_THE_RENT, 'double', 1), rent('rent-blue', [PropertyColor.GREEN, PropertyColor.BLUE])],
      },
      banks: { p2: [money(10, 'm10')] },
      sets: { p1: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4)])] },
    });
    await engine.playCard('p1', { cardId: 'double' });

    const afterRestart = await restart();

    expect(afterRestart.isDoubleRentActive()).toBe(true);
    const result = await afterRestart.playCard('p1', { cardId: 'rent-blue', rentColor: PropertyColor.BLUE });
    expect(result.actionRequests[0].amount).toBe(6);
    expect((await restart()).isDoubleRentActive()).toBe(false);
  });
});

describe('A player who has left', () => {
  it('has their turn skipped, even with more than 7 cards', async () => {
    const { db, engine } = createGame({
      hands: { p1: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => money(1, `h${n}`)) },
    });

    await expect(engine.endTurn('p1')).rejects.toThrow('discard down to 7');
    await expect(engine.skipTurn('p2')).rejects.toThrow('not their turn');

    expect(await engine.skipTurn('p1')).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
    expect(db.game.cardsDrawnThisTurn).toBe(false);
    expect(db.hands.p1).toHaveLength(9);
  });

  it('has a debt paid for them from their money, keeping their properties', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(1, 'm1'), money(2, 'm2'), money(3, 'm3'), money(10, 'm10')] },
      sets: { p2: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)])] },
    });
    await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });

    expect(await engine.answerForAbsentPlayer('p2')).toBe(1);

    // Exactly $5M, with no overpayment
    expect(ids(db.banks.p1).sort()).toEqual(['m2', 'm3']);
    expect(ids(db.banks.p2).sort()).toEqual(['m1', 'm10']);
    expect(db.sets.p2).toHaveLength(1);
    expect(engine.getPendingActions()).toHaveLength(0);
  });

  it('gives up a loose property before a card from a complete set', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(2, 'm2')] },
      sets: {
        p2: [
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1', 4), prop(PropertyColor.BLUE, 'b2', 4)]),
          set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)]),
        ],
      },
    });
    await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });

    await engine.answerForAbsentPlayer('p2');

    expect(ids(db.banks.p1)).toEqual(['m2']);
    expect(ids(db.sets.p1[0].properties)).toEqual(['r1']);
    expect(db.sets.p2).toHaveLength(1);
    expect(db.sets.p2[0].isComplete).toBe(true);
  });

  it('pays everything when they cannot cover the debt', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(1, 'm1')] },
      sets: { p2: [set(PropertyColor.RED, [prop(PropertyColor.RED, 'r1', 3)])] },
    });
    await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });

    await engine.answerForAbsentPlayer('p2');

    expect(db.banks.p2).toHaveLength(0);
    expect(db.sets.p2).toHaveLength(0);
    expect(engine.getPendingActions()).toHaveLength(0);
  });

  it('lets a steal against them go ahead without their Just Say No', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [action(ActionType.SLY_DEAL, 'sly')],
        p2: [action(ActionType.JUST_SAY_NO, 'jsn', 4)],
      },
      sets: { p2: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b2', 4)])] },
    });
    await engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'b2' });

    await engine.answerForAbsentPlayer('p2');

    expect(ids(db.sets.p1[0].properties)).toEqual(['b2']);
    expect(ids(db.hands.p2)).toEqual(['jsn']);
    expect(engine.getPendingActions()).toHaveLength(0);
  });

  it('leaves a Just Say No against their own action standing', async () => {
    const jsn = (id: string) => action(ActionType.JUST_SAY_NO, id, 4);
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.SLY_DEAL, 'sly'), jsn('jsn-1')], p2: [jsn('jsn-2')] },
      sets: { p2: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b2', 4)])] },
    });
    const result = await engine.playCard('p1', { cardId: 'sly', targetPlayerId: 'p2', targetCardId: 'b2' });
    await engine.respondToAction('p2', result.actionRequest.actionId, 'just-say-no');

    await engine.answerForAbsentPlayer('p1');

    expect(ids(db.sets.p2[0].properties)).toEqual(['b2']);
    expect(ids(db.hands.p1)).toEqual(['jsn-1']);
    expect(engine.getPendingActions()).toHaveLength(0);
  });
});

describe('Auto-ending turns after three plays', () => {
  it('advances the turn once all 3 cards have been played', async () => {
    const { db, engine } = createGame({
      hands: { p1: [money(1, 'm1'), money(2, 'm2'), money(3, 'm3')] },
    });

    await engine.playCard('p1', { cardId: 'm1' });
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.currentPlayerId).toBe('p1');

    await engine.playCard('p1', { cardId: 'm2' });
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.currentPlayerId).toBe('p1');

    await engine.playCard('p1', { cardId: 'm3' });
    expect(await engine.endTurnIfDone()).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
    expect(db.game.actionsLeft).toBe(3);
    expect(db.game.cardsDrawnThisTurn).toBe(false);
  });

  it('waits until a pending payment or steal on the 3rd play finishes, then ends the turn', async () => {
    const { db, engine } = createGame({
      hands: { p1: [action(ActionType.DEBT_COLLECTOR, 'debt')] },
      banks: { p2: [money(5, 'm5')] },
      actionsLeft: 1,
    });

    const result = await engine.playCard('p1', { cardId: 'debt', targetPlayerId: 'p2' });
    expect(db.game.actionsLeft).toBe(0);
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.currentPlayerId).toBe('p1');

    await engine.payPendingAction('p2', result.actionRequest.actionId, ['m5']);
    expect(await engine.endTurnIfDone()).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
  });

  it('waits for discarding down to 7 cards after Pass Go on the 3rd play', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.PASS_GO, 'pass-go', 1),
          money(1, 'h1'),
          money(1, 'h2'),
          money(1, 'h3'),
          money(1, 'h4'),
          money(1, 'h5'),
          money(1, 'h6'),
          money(1, 'h7'),
        ],
      },
      drawPile: [money(2, 'd1'), money(3, 'd2')],
      actionsLeft: 1,
    });

    // Starts with 8, plays Pass Go (-1 +2 = 9 cards, 0 actions left)
    await engine.playCard('p1', { cardId: 'pass-go' });
    expect(db.hands.p1).toHaveLength(9);
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.currentPlayerId).toBe('p1');

    // Discard one -> 8 cards, still over limit
    await engine.discardCard('p1', 'h1');
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.currentPlayerId).toBe('p1');

    // Discard second -> 7 cards, turn auto-ends
    await engine.discardCard('p1', 'h2');
    expect(await engine.endTurnIfDone()).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
  });

  it('does not advance the turn if the 3rd play won the game', async () => {
    const { db, engine } = createGame({
      hands: { p1: [prop(PropertyColor.BLUE, 'b2')] },
      sets: {
        p1: [
          set(PropertyColor.BROWN, [prop(PropertyColor.BROWN, 'br1'), prop(PropertyColor.BROWN, 'br2')]),
          set(PropertyColor.UTILITY, [prop(PropertyColor.UTILITY, 'u1'), prop(PropertyColor.UTILITY, 'u2')]),
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1')]),
        ],
      },
      actionsLeft: 1,
    });

    await engine.playCard('p1', { cardId: 'b2' });
    expect(await engine.checkWinner()).toBe('p1');
    expect(await engine.endTurnIfDone()).toBeNull();
    expect(db.game.status).toBe('COMPLETED');
    expect(db.game.currentPlayerId).toBe('p1');
  });

  it('auto-ends after Double The Rent + Rent uses the last 2 plays and payments resolve', async () => {
    const { db, engine } = createGame({
      hands: {
        p1: [
          action(ActionType.DOUBLE_THE_RENT, 'double', 1),
          rent('rent-blue', [PropertyColor.BLUE, PropertyColor.GREEN]),
        ],
      },
      sets: { p1: [set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1')])] },
      banks: { p2: [money(10, 'm10')], p3: [money(10, 'm10b')] },
      actionsLeft: 2,
    });

    const result = await engine.playCard('p1', {
      cardId: 'rent-blue',
      rentColor: PropertyColor.BLUE,
      doubleRentCardId: 'double',
    });
    expect(db.game.actionsLeft).toBe(0);
    expect(await engine.endTurnIfDone()).toBeNull();

    await engine.payPendingAction('p2', result.actionRequests[0].actionId, ['m10']);
    expect(await engine.endTurnIfDone()).toBeNull();

    await engine.payPendingAction('p3', result.actionRequests[1].actionId, ['m10b']);
    expect(await engine.endTurnIfDone()).toBe('p2');
    expect(db.game.currentPlayerId).toBe('p2');
  });
});

describe('Signed-in player scoring', () => {
  it('records gamesPlayed for every signed-in player and gamesWon for a signed-in winner', async () => {
    const { db, engine } = createGame({
      players: ['p1', 'p2', 'p3'],
      userIds: { p1: 'user-1', p2: 'user-2' }, // p3 is a guest
      hands: { p1: [prop(PropertyColor.BLUE, 'b2')] },
      sets: {
        p1: [
          set(PropertyColor.BROWN, [prop(PropertyColor.BROWN, 'br1'), prop(PropertyColor.BROWN, 'br2')]),
          set(PropertyColor.UTILITY, [prop(PropertyColor.UTILITY, 'u1'), prop(PropertyColor.UTILITY, 'u2')]),
          set(PropertyColor.BLUE, [prop(PropertyColor.BLUE, 'b1')]),
        ],
      },
    });

    await engine.playCard('p1', { cardId: 'b2' });
    expect(await engine.checkWinner()).toBe('p1');

    expect(db.results).toEqual([{ tableKey: '["guest:p3","user:user-1","user:user-2"]', winnerKey: 'user:user-1', winnerUserId: 'user-1' }]);
    expect(db.users['user-1']).toEqual({ id: 'user-1', gamesPlayed: 1, gamesWon: 1 });
    expect(db.users['user-2']).toEqual({ id: 'user-2', gamesPlayed: 1, gamesWon: 0 });
  });
});
