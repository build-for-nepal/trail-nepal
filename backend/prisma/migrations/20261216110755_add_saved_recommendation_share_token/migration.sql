/*
  Warnings:

  - A unique constraint covering the columns `[share_token]` on the table `saved_recommendation` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "saved_recommendation" ADD COLUMN     "share_token" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "saved_recommendation_share_token_key" ON "saved_recommendation"("share_token");
