// Wins from before the running score existed, read back from a room's saved
// moves. A room keeps one list of moves across every Play again, with nothing
// in it to mark where one game stops and the next starts, so that is worked
// out from the moves themselves.

/** One saved move, as kept in the GameAction table. */
export interface SavedMove {
  playerId: string;
  actionType: string;
  payload: unknown;
  timestamp: Date;
}

export interface PastWin {
  /** Which game of the room this was, counting from 1 */
  number: number;
  winnerId: string;
  finishedAt: Date;
}

const TURN_END = new Set(['end-turn', 'skip-turn']);

/**
 * Who got the card that finished their third set. A game ends on the move
 * that wins it, so that is the player who made the last move, or, when the
 * last move was a payment, the player who was paid.
 */
function winnerOf(lastMove: SavedMove): string {
  const paidTo = (lastMove.payload as { to?: unknown } | null)?.to;
  return lastMove.actionType === 'payment' && typeof paidTo === 'string' ? paidTo : lastMove.playerId;
}

/**
 * The games a room has finished, from its moves in the order they were made.
 *
 * Inside a game every draw follows the end of a turn. A draw that follows
 * anything else is the first draw of a new game, and the game before it was
 * won: Play again is only offered once someone has.
 *
 * The room's latest game is over when the room has a winner saved, or when a
 * new game has been dealt and nobody has drawn yet (`freshDeal`).
 */
export function pastWins(moves: SavedMove[], room: { winnerId: string | null; freshDeal: boolean }): PastWin[] {
  const games: SavedMove[][] = [];
  let previous: SavedMove | undefined;
  for (const move of moves) {
    if (!previous || (move.actionType === 'draw' && !TURN_END.has(previous.actionType))) games.push([]);
    games[games.length - 1].push(move);
    previous = move;
  }

  const wins: PastWin[] = [];
  games.forEach((game, index) => {
    const lastMove = game[game.length - 1];
    const number = index + 1;
    if (index < games.length - 1 || room.freshDeal) {
      wins.push({ number, winnerId: winnerOf(lastMove), finishedAt: lastMove.timestamp });
    } else if (room.winnerId) {
      wins.push({ number, winnerId: room.winnerId, finishedAt: lastMove.timestamp });
    }
  });
  return wins;
}
