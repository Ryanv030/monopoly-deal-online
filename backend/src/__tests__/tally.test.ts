import { GameManager } from '../game/GameManager';
import { nameKey, parseAliases, tableKey, scoreKeys } from '../game/tally';

describe('the running score between a group of players', () => {
  it('reads a name the same whatever its capitals and spacing', () => {
    expect(nameKey('  BEC ')).toBe('bec');
    expect(nameKey('Mary  Ann')).toBe('mary ann');
  });

  it('knows the same group in any seat order', () => {
    expect(tableKey(['Ryan', 'Bec'])).toBe(tableKey(['bec', 'RYAN']));
  });

  it('keeps a different group apart', () => {
    expect(tableKey(['Ryan', 'Bec'])).not.toBe(tableKey(['Ryan', 'Bec', 'Sam']));
    expect(tableKey(['Ryan', 'Bec'])).not.toBe(tableKey(['Ryan', 'Becky']));
  });

  it('counts a nickname as the player it belongs to', () => {
    const known = parseAliases(' Becca = Bec , bobby=rob,broken,=x,same=same');
    expect([...known]).toEqual([['becca', 'bec'], ['bobby', 'rob']]);
    expect(nameKey('BECCA', known)).toBe('bec');
    expect(nameKey('Ryan', known)).toBe('ryan');
    expect(tableKey(['Ryan', 'Becca'], known)).toBe(tableKey(['Bec', 'Ryan'], known));
    // The nickname and the name at one table can't be told apart
    expect(tableKey(['Bec', 'Becca'], known)).toBeNull();
    expect(parseAliases(undefined).size).toBe(0);
  });

  it('keeps no score when two players share a name, or one plays alone', () => {
    expect(tableKey(['Bec', 'bec'])).toBeNull();
    expect(tableKey(['Ryan'])).toBeNull();
  });
});

describe('account scores', () => {
  const a = { userId: '1', name: 'Sam' };
  const b = { userId: '2', name: 'Alex' };
  it('survives a nickname change, host swap and even swapped names', () => {
    const renamed = { ...a, name: b.name };
    const first = scoreKeys([a, b])!;
    const next = scoreKeys([{ ...b, name: a.name }, renamed])!;
    expect(next.table).toEqual(first.table);
    expect(next.playerKey(renamed)).toEqual(first.playerKey(a));
    expect(scoreKeys([a, { ...b, name: a.name }])).toBeTruthy();
    expect(scoreKeys([a, renamed])).toBeNull();
  });

  it('keeps other accounts and guests separate, including at mixed tables', () => {
    expect(scoreKeys([a, b])!.table).not.toEqual(scoreKeys([a, { ...b, userId: '3' }])!.table);
    expect(scoreKeys([a, b])!.table).not.toEqual(scoreKeys([a, { name: 'user:2' }])!.table);
    expect(scoreKeys([a, { name: 'ALEX' }])!.table).toEqual(scoreKeys([{ name: 'alex' }, a])!.table);
    expect(scoreKeys([{ name: 'Alex' }, { name: 'Sam' }])!.table).toEqual('alex\nsam');
  });
});

it('shows wins under the right new seat IDs when the other account hosts', async () => {
  const groupBy = jest.fn().mockResolvedValue([{ winnerKey: 'user:1', _count: { _all: 3 } }]);
  const game = {
    id: 'g1', status: 'IN_PROGRESS',
    players: [{ id: 'old1', name: 'A', userId: '1' }, { id: 'old2', name: 'B', userId: '2' }],
  };
  const manager = new GameManager({
    game: { findUnique: async () => game },
    gameState: { findUnique: async () => null },
    gameResult: { groupBy },
  } as never, {} as never);
  expect((await manager.getGameState('FIRST1', 'old1')).wins).toEqual({ old1: 3, old2: 0 });
  game.id = 'g2';
  game.players = [{ id: 'new2', name: 'Host', userId: '2' }, { id: 'new1', name: 'Guest star', userId: '1' }];
  expect((await manager.getGameState('SECOND', 'new2')).wins).toEqual({ new1: 3, new2: 0 });
  expect(groupBy).toHaveBeenCalledTimes(1);
  expect(groupBy.mock.calls[0][0].where).toEqual({ tableKey: '["user:1","user:2"]' });
});
