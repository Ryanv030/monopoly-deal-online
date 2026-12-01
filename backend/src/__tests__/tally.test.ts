import { nameKey, tableKey } from '../game/tally';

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

  it('keeps no score when two players share a name, or one plays alone', () => {
    expect(tableKey(['Bec', 'bec'])).toBeNull();
    expect(tableKey(['Ryan'])).toBeNull();
  });
});
