-- What the catch-up added to each account, so it can be run again without counting twice
ALTER TABLE "User" ADD COLUMN "pastGamesAdded" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pastWinsAdded" INTEGER NOT NULL DEFAULT 0;

-- Run it again: the first run added nothing to any account (Becca's older name
-- "bec" was not yet counted as "becca"), so nothing is counted twice
UPDATE "User" SET "pastWinsCountedAt" = NULL;
