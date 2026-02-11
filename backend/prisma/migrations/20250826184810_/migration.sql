-- CreateEnum
CREATE TYPE "public"."GameStatus" AS ENUM ('WAITING', 'IN_PROGRESS', 'COMPLETED', 'ABANDONED');

-- CreateEnum
CREATE TYPE "public"."PlayerStatus" AS ENUM ('CONNECTED', 'DISCONNECTED', 'RECONNECTING');

-- CreateEnum
CREATE TYPE "public"."CardType" AS ENUM ('MONEY', 'PROPERTY', 'PROPERTY_WILDCARD', 'ACTION', 'RENT');

-- CreateEnum
CREATE TYPE "public"."ActionType" AS ENUM ('PASS_GO', 'SLY_DEAL', 'FORCE_DEAL', 'DEAL_BREAKER', 'JUST_SAY_NO', 'DEBT_COLLECTOR', 'ITS_MY_BIRTHDAY', 'DOUBLE_THE_RENT', 'HOUSE', 'HOTEL');

-- CreateEnum
CREATE TYPE "public"."PropertyColor" AS ENUM ('BROWN', 'LIGHT_BLUE', 'PINK', 'ORANGE', 'RED', 'YELLOW', 'GREEN', 'BLUE', 'RAILROAD', 'UTILITY', 'WILD');

-- CreateTable
CREATE TABLE "public"."Game" (
    "id" TEXT NOT NULL,
    "roomCode" TEXT NOT NULL,
    "status" "public"."GameStatus" NOT NULL DEFAULT 'WAITING',
    "currentPlayerId" TEXT,
    "winnerId" TEXT,
    "turnNumber" INTEGER NOT NULL DEFAULT 0,
    "actionsLeft" INTEGER NOT NULL DEFAULT 3,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Game_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Player" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "socketId" TEXT,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "connectionStatus" "public"."PlayerStatus" NOT NULL DEFAULT 'CONNECTED',
    "isHost" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GameState" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "drawPile" JSONB NOT NULL,
    "discardPile" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlayerHand" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "cards" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerHand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlayerBank" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "cards" JSONB NOT NULL,
    "total" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerBank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlayerProperties" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "propertySets" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerProperties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GameAction" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Game_roomCode_key" ON "public"."Game"("roomCode");

-- CreateIndex
CREATE UNIQUE INDEX "Player_gameId_position_key" ON "public"."Player"("gameId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "GameState_gameId_key" ON "public"."GameState"("gameId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerHand_playerId_key" ON "public"."PlayerHand"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerBank_playerId_key" ON "public"."PlayerBank"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerProperties_playerId_key" ON "public"."PlayerProperties"("playerId");

-- CreateIndex
CREATE INDEX "GameAction_gameId_timestamp_idx" ON "public"."GameAction"("gameId", "timestamp");

-- AddForeignKey
ALTER TABLE "public"."Player" ADD CONSTRAINT "Player_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "public"."Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GameState" ADD CONSTRAINT "GameState_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "public"."Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlayerHand" ADD CONSTRAINT "PlayerHand_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "public"."Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlayerBank" ADD CONSTRAINT "PlayerBank_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "public"."Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlayerProperties" ADD CONSTRAINT "PlayerProperties_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "public"."Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GameAction" ADD CONSTRAINT "GameAction_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "public"."Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GameAction" ADD CONSTRAINT "GameAction_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "public"."Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
