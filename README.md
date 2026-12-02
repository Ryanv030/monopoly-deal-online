# Monopoly Deal Online

Play the Monopoly Deal card game in the browser with 2 to 5 friends. One person makes a room, shares the code, and everyone plays at a round table in real time.

**Play it now: https://mdeal.online** (no sign-up; make a room and send friends the code)

> A fan project. It isn't affiliated with or endorsed by Hasbro, which owns Monopoly and Monopoly Deal. All card art in this repo is original.

## What's in it

- **The whole deck and the official rules**: money, properties, two-colour and any-colour wildcards, rent and Double The Rent, Sly Deal, Forced Deal, Deal Breaker, Just Say No (including saying no back), Debt Collector, It's My Birthday, Pass Go, houses and hotels.
- **US or UK cards**: the host picks in the lobby. UK games use the London board, call the railroads stations, and show money as plain `3M`.
- **Saved games**: every game lives in Postgres. A server restart or a closed tab doesn't lose it, and players rejoin their seat with a refresh.
- **A table you can read**: each opponent's sets show the rent they charge and what their cards are worth. Steals and swaps play out as short animations for both players, and a game log you can move around records every play.
- **A running score**: the table shows how many games each player has won against the same group. Players are recognised by their names, so the score follows a group from room to room as long as everyone types the same name.
- **Small comforts**: drag your hand into any order, a chime when your turn comes round, a random first player, and one click to play again.

## Run it locally

You need Node 20 and Docker (for Postgres), or a Postgres 14+ of your own.

### With Docker

```bash
docker compose up
```

This starts Postgres, the server on http://localhost:3001 and the game on http://localhost:5174. The database changes are applied when the server starts.

### By hand

1. Start a database. The simplest way is the one in `docker-compose.yml`:

   ```bash
   docker compose up postgres
   ```

2. Start the server:

   ```bash
   cd backend
   cp .env.example .env      # points at the database above
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npm run dev
   ```

3. Start the game in another terminal:

   ```bash
   cd frontend
   cp .env.example .env      # points at the server above
   npm install
   npm run dev
   ```

4. Open http://localhost:5173. To play against yourself, open a second browser window (or a private one) and join the room code.

In development, http://localhost:5173/dev/cards shows every card face.

## Tests and checks

```bash
cd backend && npm test        # the rules engine and game flow
cd frontend && npm run lint   # lint
cd frontend && npm run build  # type check and production build
```

## How the code is laid out

```
backend/    Express and Socket.IO server
  src/game/GameEngine.ts   the rules: plays, payments, steals, Just Say No, winning
  src/game/GameManager.ts  rooms, players, dealing, saving and loading games
  src/server.ts            socket events
  prisma/                  database schema and migrations
frontend/   React app (Vite, Tailwind, zustand, react-dnd)
  src/pages/               landing, lobby and game screens
  src/components/          cards, the table, and the panes for each choice
  src/store/gameStore.ts   the socket connection and game state
shared/     types, the deck, and US/UK card names, used by both sides
```

The server owns the game. The browser sends what a player wants to do, the server checks it against the rules, saves it, and sends each player their own view of the table (your hand, everyone else's card counts).

## Deploying

The live game runs the frontend on Vercel and the server and database on Railway. Any similar hosts will do:

- **Frontend**: build `frontend/` and set `VITE_BACKEND_URL` to the server's address.
- **Server**: from the repo root, `npm run build` then `npm start`. Set `DATABASE_URL`, and `CLIENT_URL` to the frontend's address (several addresses can be listed with commas). `npm start` applies any new database changes before the server starts.
- **Optional Google sign-in**: create a Google OAuth 2.0 **Web application** client ID in Google Cloud Console, add your frontend origin(s) (e.g. `http://localhost:5173`, `https://mdeal.online`) to **Authorized JavaScript origins**, and set `GOOGLE_CLIENT_ID` and `AUTH_SECRET` on the server. When unset, the game runs in guest-only mode.

Anyone who can reach your server can make rooms on it, and there is no sign-in. The server has limits so one person or script can't run up your bill: limits on connections per network, rooms per hour, join tries per minute, and how fast and how much each connection can send. The defaults are in `backend/src/abuse.ts`, and each one can be changed with an environment variable (`MAX_ROOMS_PER_IP` and others). It also deletes games nobody is at any more: lobbies and finished games after a day, and games in progress after a week. The running score is kept: one small row for each finished game, holding the names at the table and who won. If someone has played under two names, set `PLAYER_ALIASES` on the server (for example `becca=bec`) and wins under the nickname count for the name. Set a spending limit with your host as well.

### Page titles and share previews

Each page's title, description and share preview live in `frontend/seo.ts`. Link previews don't run the app, so the build writes a separate HTML file for the guide (`how-to-play.html`) and for invite links (`invite.html`), and `frontend/vercel.json` points each address at its file.

The share images in `frontend/public/share-*.png` are screenshots of a dev-only page. To remake them, run the frontend dev server, open `/dev/share-image?v=home` (or `rules`, `invite`) in a 1200×630 window, and screenshot the picture.

## Contributing

Issues and pull requests are welcome. Run the tests, lint and build above before you send one.

## Licence

[MIT](LICENSE)
