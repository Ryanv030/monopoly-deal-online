-- When the account's games from before it was signed in were added to it
ALTER TABLE "User" ADD COLUMN "pastWinsCountedAt" TIMESTAMP(3);
