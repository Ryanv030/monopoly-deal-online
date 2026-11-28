import { createDeck } from '../../../shared/cards';
import { localiseDeck, moneyText, colorName } from '../../../shared/edition';

describe('editions', () => {
  it('US cards are left as they are', () => {
    const deck = createDeck();
    expect(localiseDeck(deck, 'US')).toBe(deck);
  });

  it('UK cards use the London board', () => {
    const names = localiseDeck(createDeck(), 'UK')
      .filter(c => c.type === 'PROPERTY')
      .map(c => (c as { name: string }).name);
    expect(names).toContain('Mayfair');
    expect(names).toContain('Old Kent Road');
    expect(names).toContain("King's Cross Station");
    expect(names.filter(n => /Boardwalk|Railroad|Marvin|Atlantic/.test(n))).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });

  it('money and the railroad set follow the edition', () => {
    expect(moneyText(3, 'US')).toBe('$3M');
    expect(moneyText(3, 'UK')).toBe('£3M');
    expect(colorName('RAILROAD', 'UK')).toBe('Station');
    expect(colorName('RAILROAD', 'US')).toBe('Railroad');
  });
});
