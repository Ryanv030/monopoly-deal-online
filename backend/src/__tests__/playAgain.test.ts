import { GameManager } from '../game/GameManager';

// Just enough of the database for a finished game with two players
function finishedRoom() {
  const game = { id: 'g1', roomCode: 'ROOM', status: 'COMPLETED', players: [{ id: 'ryan' }, { id: 'becca' }] };
  const prisma = {
    game: { findUnique: jest.fn().mockResolvedValue(game), update: jest.fn() },
    playerHand: { update: jest.fn() },
    playerBank: { update: jest.fn() },
    playerProperties: { update: jest.fn() },
    gameState: { deleteMany: jest.fn() },
  };
  const manager = new GameManager(prisma as never, {} as never);
  const internals = manager as unknown as {
    socketToPlayer: Map<string, string>;
    dealNewGame: () => Promise<void>;
  };
  internals.socketToPlayer.set('s-ryan', 'ryan');
  internals.socketToPlayer.set('s-becca', 'becca');
  const deal = jest.fn().mockResolvedValue(undefined);
  internals.dealNewGame = deal;
  return { manager, deal };
}

describe('Play again', () => {
  it('waits until every player has asked', async () => {
    const { manager, deal } = finishedRoom();

    expect(await manager.playAgain('ROOM', 's-ryan')).toBe(false);
    // Asking twice is still one vote
    expect(await manager.playAgain('ROOM', 's-ryan')).toBe(false);
    expect(deal).not.toHaveBeenCalled();

    expect(await manager.playAgain('ROOM', 's-becca')).toBe(true);
    expect(deal).toHaveBeenCalledTimes(1);
  });

  it('starts counting again for the next game', async () => {
    const { manager, deal } = finishedRoom();
    await manager.playAgain('ROOM', 's-ryan');
    await manager.playAgain('ROOM', 's-becca');

    expect(await manager.playAgain('ROOM', 's-becca')).toBe(false);
    expect(deal).toHaveBeenCalledTimes(1);
  });
});
