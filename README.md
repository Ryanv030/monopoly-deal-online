# Monopoly Deal Online

A real-time multiplayer implementation of the Monopoly Deal card game with WebSocket support and game persistence.

## Features

- 🎮 2-5 player multiplayer support
- 🔄 Real-time gameplay via WebSockets
- 🏠 Room-based game sessions with invite codes
- 💾 Game state persistence with PostgreSQL
- 🎨 Desktop-first responsive design
- 🃏 Full implementation of all card types and rules

## Tech Stack

### Frontend

- Vite + React + TypeScript
- Socket.io-client for real-time communication
- Zustand for state management
- React DnD for drag-and-drop interactions
- Tailwind CSS for styling

### Backend

- Node.js + Express + TypeScript
- Socket.io for WebSocket connections
- PostgreSQL database
- Prisma ORM

## Setup Instructions

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- npm or yarn

### Database Setup

1. Create a PostgreSQL database:

```bash
createdb monopoly_deal
```

2. Create a `.env` file in the backend directory:

```bash
cd backend
cp .env.example .env
```

3. Update the `.env` file with your database credentials:

```
DATABASE_URL=postgresql://username:password@localhost:5432/monopoly_deal
PORT=3001
JWT_SECRET=your-secret-key-here
NODE_ENV=development
```

### Backend Setup

1. Install dependencies:

```bash
cd backend
npm install
```

2. Generate Prisma client:

```bash
npm run prisma:generate
```

3. Run database migrations:

```bash
npm run prisma:migrate
```

4. Start the backend server:

```bash
npm run dev
```

The backend will run on http://localhost:3001

### Frontend Setup

1. Install dependencies:

```bash
cd frontend
npm install
```

2. Start the development server:

```bash
npm run dev
```

The frontend will run on http://localhost:5173

## How to Play

1. Open the application in your browser
2. Create a new room or join an existing one with a room code
3. Share the room code with friends
4. Once 2+ players have joined, the host can start the game
5. Follow standard Monopoly Deal rules:
   - Draw 2 cards at the start of your turn
   - Play up to 3 cards per turn
   - First to 3 complete property sets wins!

## Game Rules

### Turn Structure

1. **Draw Phase**: Draw 2 cards from the deck
2. **Action Phase**: Play up to 3 cards (money, properties, or actions)
3. **Discard Phase**: Discard down to 7 cards maximum

### Card Types

- **Money Cards**: Build your bank (1M to 10M values)
- **Property Cards**: Collect sets to win
- **Property Wildcards**: Can be used as multiple property types
- **Action Cards**: Game-changing effects like Sly Deal, Force Deal, etc.
- **Rent Cards**: Charge rent on your properties

### Victory Condition

Be the first player to collect 3 complete property sets!

## Development

### Project Structure

```
monopoly-deal-online/
├── frontend/          # React frontend application
├── backend/           # Node.js backend server
└── shared/           # Shared types and game logic
```

### Available Scripts

Backend:

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run prisma:generate` - Generate Prisma client
- `npm run prisma:migrate` - Run database migrations

Frontend:

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## License

MIT
