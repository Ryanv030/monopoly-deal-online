-- CreateTable
CREATE TABLE "WhatsAppAccount" (
    "userId" TEXT NOT NULL,
    "waId" TEXT,
    "linkedAt" TIMESTAMP(3),
    "codeHash" TEXT,
    "codeExpires" TIMESTAMP(3),

    CONSTRAINT "WhatsAppAccount_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "WhatsAppPair" (
    "firstId" TEXT NOT NULL,
    "secondId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WhatsAppPair_pkey" PRIMARY KEY ("firstId","secondId")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppAccount_waId_key" ON "WhatsAppAccount"("waId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppAccount_codeHash_key" ON "WhatsAppAccount"("codeHash");

-- CreateIndex
CREATE INDEX "WhatsAppPair_secondId_idx" ON "WhatsAppPair"("secondId");

-- AddForeignKey
ALTER TABLE "WhatsAppAccount" ADD CONSTRAINT "WhatsAppAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppPair" ADD CONSTRAINT "WhatsAppPair_firstId_fkey" FOREIGN KEY ("firstId") REFERENCES "WhatsAppAccount"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppPair" ADD CONSTRAINT "WhatsAppPair_secondId_fkey" FOREIGN KEY ("secondId") REFERENCES "WhatsAppAccount"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WhatsAppPair" ADD CONSTRAINT "distinct_partners" CHECK ("firstId" < "secondId" COLLATE "C");
