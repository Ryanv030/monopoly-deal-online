# Monopoly Deal Online

Play the Monopoly Deal card game in the browser with 2 to 5 friends. One person makes a room, shares the code, and everyone plays at a round table in real time.

**Play it now: https://mdeal.online** (no sign-up; make a room and send friends the code)

> A fan project. It isn't affiliated with or endorsed by Hasbro, which owns Monopoly and Monopoly Deal. All card art in this repo is original.

## What's in it

- **The whole deck and the official rules**: money, properties, two-colour and any-colour wildcards, rent and Double The Rent, Sly Deal, Forced Deal, Deal Breaker, Just Say No (including saying no back), Debt Collector, It's My Birthday, Pass Go, houses and hotels.
- **US or UK cards**: the host picks in the lobby. UK games use the London board, call the railroads stations, and show money as plain `3M`.
- **Saved games**: every game lives in Postgres. A server restart or a closed tab doesn't lose it, and players rejoin their seat with a refresh.
- **A table you can read**: each opponent's sets show the rent they charge and what their cards are worth. Steals and swaps play out as short animations for both players, and a game log you can move around records every play.
- **A running score**: the table shows how many games each player has won against the same group. Signed-in players can change their names or swap hosts without losing the score. Guests are recognised by name.
- **Optional WhatsApp invites**: pair once with friends and automatically send each other join links when you create rooms.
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

Anyone who can reach your server can make rooms as a guest. The server has limits so one person or script can't run up your bill: limits on connections per network, rooms per hour, join tries per minute, and how fast and how much each connection can send. The defaults are in `backend/src/abuse.ts`, and each one can be changed with an environment variable (`MAX_ROOMS_PER_IP` and others). It also deletes games nobody is at any more: lobbies and finished games after a day, and games in progress after a week. Set a spending limit with your host as well.

### Scores across rooms

Account wins shows the same lifetime wins as the Google profile, even after a rename or a change of opponents. Group wins counts games against this exact group. A guest and a signed-in player with the same name are different seats. Guests have no account record. Each finished game saves a result independently of room cleanup. The server uses stable account IDs for signed-in seats and normalised names for guests. `PLAYER_ALIASES` (e.g. `becca=bec`) applies to guest names.

Older results only recorded names for the full group. They stay in the database and existing profile totals are preserved. Account tables start a separate score because names alone cannot prove which accounts played. The server no longer credits past games to new accounts from a name match.

### Optional WhatsApp room invitations

Both players sign in with Google and open **WhatsApp invites** on the home page. Each person chooses **Link WhatsApp**, opens WhatsApp and sends the prefilled message from their own account. Return to the game. One person makes a private pairing code and the other enters it. Both verification links and pairing codes are single-use and expire after ten minutes. Only share pairing codes with trusted friends.

Creating any room now sends the join link to every paired friend (up to four, matching the open seats). Joining, starting the deal, reconnecting and playing again never send another invite. Either player can unpair. **Unlink WhatsApp** or a **STOP** text to the business number deletes the WhatsApp registration and its pairings. The server stores the verified WhatsApp sender ID privately in Postgres. Other players never receive the number.

To enable this on a server:

1. Configure Google sign-in and a strong `AUTH_SECRET`. Put the public HTTPS game origin first in `CLIENT_URL`. Apply migrations as above. Without WhatsApp configuration the controls stay hidden.
2. Set up a [Meta WhatsApp Cloud API](https://www.postman.com/meta/whatsapp-business-platform/overview) sender. Set the backend variables in [backend/.env.example](backend/.env.example). Use the **business** phone number ID and its international digits (no +), a supported Graph version, a messaging access token, the Meta app secret and a separate random webhook verify token. Never put these credentials in Vite variables or commit them.
3. Submit a [text template](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text) with two positional body parameters. For example, “Game invitation from {{1}}. Join at {{2}} or reply STOP to unlink.” The server supplies the host nickname and full HTTPS join URL. Set the exact approved template name and language. Check recipient restrictions, especially [U.S. marketing template restrictions](https://www.twilio.com/docs/api/errors/63049).
4. Restart the backend. In Meta, configure `https://YOUR-BACKEND/whatsapp/webhook` with the verify token and subscribe the business account to **messages**. The server checks the [Meta signature](https://github.com/fbsamples/whatsapp-api-examples/blob/main/signature-validation-with-webhooks-payloads/app.py) and business phone number ID. Forward the original request body unchanged through any proxy.
5. Test with two consenting accounts. Create a room from each side and verify the link opens the right lobby. Invites are best effort. Failed sends are logged without phone numbers and never block a game. Check the provider’s delivery logs if an invite goes missing.

### Page titles and share previews

Run `npm run build` in `frontend/` to build the client and render the public React routes into HTML. The page list in `frontend/seo.ts` supplies titles, descriptions, share previews and sitemap URLs. Vercel serves the extensionless paths and rewrites room links to an empty, noindex invite page. Test the built files with `node --test tests/seo.test.mjs`.

The server logs public arrivals as `Public entry: rules.google` and similar labels on the configuration request. These count page loads, including possible bots and refreshes. Internal links and room pages are excluded. An unavailable referrer is recorded as `unknown`. No query text, room code or full referrer is sent in this label.

The share images in `frontend/public/share-*.png` are screenshots of a dev-only page. To remake them, run the frontend dev server, open `/dev/share-image?v=home` (or `rules`, `invite`) in a 1200×630 window, and screenshot the picture.

## Contributing

Issues and pull requests are welcome. Run the tests, lint and build above before you send one.

## Licence

[MIT](LICENSE)
