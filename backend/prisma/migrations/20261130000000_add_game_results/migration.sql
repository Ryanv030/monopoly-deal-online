-- CreateTable
CREATE TABLE "GameResult" (
    "id" TEXT NOT NULL,
    "tableKey" TEXT NOT NULL,
    "winnerKey" TEXT NOT NULL,
    "finishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GameResult_tableKey_idx" ON "GameResult"("tableKey");
