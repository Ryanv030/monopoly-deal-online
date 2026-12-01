import { pastWins, SavedMove } from '../game/history';

// Builds a room's saved moves from short lines like "ryan draw"
let clock = 0;
const moves = (...lines: string[]): SavedMove[] =>
  lines.map(line => {
    const [playerId, actionType, to] = line.split(' ');
    clock += 1000;
    return { playerId, actionType, payload: to ? { to } : {}, timestamp: new Date(clock) };
  });

const turn = (player: string, ...plays: string[]) => [`${player} draw`, ...plays.map(p => `${player} ${p}`), `${player} end-turn`];

describe('wins read back from a room’s saved moves', () => {
  beforeEach(() => {
    clock = 0;
  });

  it('finds nothing in a game that is still going', () => {
    const log = moves(...turn('ryan', 'play-card'), ...turn('bec', 'play-card'), 'ryan draw', 'ryan play-card');
    expect(pastWins(log, { winnerId: null, freshDeal: false })).toEqual([]);
  });

  it('counts each game before a Play again for whoever made its last move', () => {
    const log = moves(
      ...turn('ryan', 'play-card'),
      'bec draw', 'bec play-card',           // Bec lays her third set
      ...turn('bec', 'play-card'),           // next game: Bec goes first
      'ryan draw', 'ryan flip-wildcard',     // Ryan moves a wildcard to finish a set
      'ryan draw', 'ryan play-card',         // third game, still going
    );
    const wins = pastWins(log, { winnerId: null, freshDeal: false });
    expect(wins.map(w => [w.number, w.winnerId])).toEqual([[1, 'bec'], [2, 'ryan']]);
    // Dated by the move that won it
    expect(wins[0].finishedAt).toEqual(log[4].timestamp);
  });

  it('gives a game that ends on a payment to the player who was paid', () => {
    const log = moves('ryan draw', 'ryan play-card', 'bec payment ryan', 'bec draw');
    expect(pastWins(log, { winnerId: null, freshDeal: false }).map(w => w.winnerId)).toEqual(['ryan']);
  });

  it('gives a steal that was said no to, then pushed through, to the player who played it', () => {
    const log = moves('ryan draw', 'ryan play-card', 'bec just-say-no', 'ryan just-say-no', 'ryan draw');
    expect(pastWins(log, { winnerId: null, freshDeal: false }).map(w => w.winnerId)).toEqual(['ryan']);
  });

  it('takes the latest game from the winner saved on the room', () => {
    const log = moves(...turn('ryan'), 'bec draw', 'bec play-card', 'ryan payment bec');
    expect(pastWins(log, { winnerId: 'bec', freshDeal: false }).map(w => [w.number, w.winnerId])).toEqual([[1, 'bec']]);
  });

  it('counts the last game when the next has been dealt and nobody has drawn yet', () => {
    const log = moves(...turn('ryan'), 'bec draw', 'bec play-card');
    expect(pastWins(log, { winnerId: null, freshDeal: true }).map(w => w.winnerId)).toEqual(['bec']);
    expect(pastWins(log, { winnerId: null, freshDeal: false })).toEqual([]);
  });

  it('does not take a skipped turn for the end of a game', () => {
    const log = moves('ryan draw', 'ryan skip-turn', 'bec draw', 'bec play-card');
    expect(pastWins(log, { winnerId: null, freshDeal: false })).toEqual([]);
  });

  it('finds nothing in a room with no moves', () => {
    expect(pastWins([], { winnerId: null, freshDeal: true })).toEqual([]);
  });
});
