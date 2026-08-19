/*
  Warnings:

  - Added the required column `payload` to the `notification_records` table without a default value. This is not possible if the table is not empty.
  - Added the required column `templateKey` to the `notification_records` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `notification_records` ADD COLUMN `payload` JSON NOT NULL,
    ADD COLUMN `templateKey` VARCHAR(191) NOT NULL;

-- CreateTable
CREATE TABLE `reference_counters` (
    `prefix` VARCHAR(191) NOT NULL,
    `value` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`prefix`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
