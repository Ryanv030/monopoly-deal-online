import { GameManager } from '../game/GameManager';
import { TAUNT_COOLDOWN_MS } from '../../../shared/taunts';

it('only broadcasts preset taunts from current seats, with a separate cooldown per player', async () => {
  const emit = jest.fn();
  const to = jest.fn(() => ({ emit }));
  const prisma = { player: { update: jest.fn() } };
  const manager = new GameManager(prisma as never, { to } as never);
  await manager.reconnectPlayer('old', 'a', 'TABLE1');
  await manager.reconnectPlayer('second', 'b', 'TABLE1');
  manager.sendTaunt('unknown', 'play');
  manager.sendTaunt('old', 'custom text');
  manager.sendTaunt('old', { playerId: 'b', id: 'play' });
  expect(to).not.toHaveBeenCalled();

  jest.useFakeTimers();
  try {
    manager.sendTaunt('old', 'hurry');
    await manager.reconnectPlayer('new', 'a', 'TABLE1');
    manager.sendTaunt('new', 'business-day');
    manager.sendTaunt('second', 'play');
    jest.advanceTimersByTime(TAUNT_COOLDOWN_MS);
    manager.sendTaunt('old', 'awake');
    manager.sendTaunt('new', 'gg');
    expect(to.mock.calls).toEqual([['TABLE1'], ['TABLE1'], ['TABLE1']]);
    expect(emit.mock.calls).toEqual([
      ['taunt', { playerId: 'a', id: 'hurry' }],
      ['taunt', { playerId: 'b', id: 'play' }],
      ['taunt', { playerId: 'a', id: 'gg' }],
    ]);
  } finally {
    jest.useRealTimers();
  }
});
