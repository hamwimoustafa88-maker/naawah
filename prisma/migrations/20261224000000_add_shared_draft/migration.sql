-- CreateTable
CREATE TABLE "SharedDraft" (
    "id" TEXT NOT NULL,
    "ciphertext" BYTEA NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "ipHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SharedDraft_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SharedDraft_ipHash_createdAt_idx" ON "SharedDraft"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "SharedDraft_updatedAt_idx" ON "SharedDraft"("updatedAt");
