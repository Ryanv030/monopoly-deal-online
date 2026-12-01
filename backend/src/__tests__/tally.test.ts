import { nameKey, parseAliases, tableKey } from '../game/tally';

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
