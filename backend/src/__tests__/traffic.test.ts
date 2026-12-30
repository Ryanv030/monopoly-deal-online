import { trafficLabel, isTrafficLabel } from '../../../shared/traffic';

const origin = 'https://mdeal.online';
it('keeps only a public page and broad referrer category', () => {
  expect(trafficLabel('/rent-calculator', origin, 'https://google.com/search?q=private')).toBe('rent-calculator.google');
  expect(trafficLabel('/rent-calculator/', origin, 'https://google.com/')).toBe('rent-calculator.google');
  expect(trafficLabel('/two-player', origin, 'https://www.google.co.uk/search?q=private')).toBe('two-player.google');
  expect(trafficLabel('/how-to-play', origin, 'https://www.bing.com/search?q=private')).toBe('rules.bing');
  expect(trafficLabel('/just-say-no', origin, 'https://duckduckgo.com/')).toBe('just-say-no.duckduckgo');
  expect(trafficLabel('/', origin, '')).toBe('home.unknown');
  expect(trafficLabel('/', origin, 'https://google.com.example.org/')).toBe('home.other');
  expect(trafficLabel('/', origin, origin + '/game/ABCDEF')).toBeUndefined();
  expect(trafficLabel('/game/ABCDEF', origin, '')).toBeUndefined();
});
it('only accepts predefined labels for logging', () => {
  expect(isTrafficLabel('home.google')).toBe(true);
  for (const value of ['room.google', 'rules.google\n', 'home.custom', ['home.other'], null]) {
    expect(isTrafficLabel(value)).toBe(false);
  }
});
