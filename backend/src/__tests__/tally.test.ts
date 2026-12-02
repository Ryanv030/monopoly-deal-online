import { nameKey, parseAliases, tableKey, pastRecord } from '../game/tally';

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

describe('pastRecord', () => {
  const signedIn = new Date('2026-12-02T12:00:00Z');
  const result = (id: string, tableKey: string, winnerKey: string, at: string) =>
    ({ id, tableKey, winnerKey, finishedAt: new Date(at) });
  const results = [
    result('a', 'becca\nryan', 'ryan', '2026-11-20T00:00:00Z'),
    result('b', 'becca\nryan', 'becca', '2026-11-21T00:00:00Z'),
    result('c', 'becca\nryan', 'ryan', '2026-11-22T00:00:00Z'),
    // Counted when it happened: the account already existed
    result('d', 'becca\nryan', 'ryan', '2026-12-02T13:00:00Z'),
    // A table this account never sat at, so maybe someone else called Ryan
    result('e', 'pat\nryan', 'ryan', '2026-11-23T00:00:00Z'),
  ];

  it('counts only the games before the account, at its own tables', () => {
    expect(pastRecord({ createdAt: signedIn, names: ['ryan'], tables: ['becca\nryan'] }, results))
      .toEqual({ played: 3, wonIds: ['a', 'c'] });
    expect(pastRecord({ createdAt: signedIn, names: ['becca'], tables: ['becca\nryan'] }, results))
      .toEqual({ played: 3, wonIds: ['b'] });
  });

  it('finds nothing without a table', () => {
    expect(pastRecord({ createdAt: signedIn, names: ['ryan'], tables: [] }, results)).toEqual({ played: 0, wonIds: [] });
  });
});
