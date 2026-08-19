-- AlterTable: add the new column first so we can carry forward existing
-- WhatsApp-OTP opt-ins to the new email-based flag before dropping it.
ALTER TABLE `users` ADD COLUMN `otpEnabled` BOOLEAN NOT NULL DEFAULT false;

UPDATE `users` SET `otpEnabled` = `whatsappOtpEnabled`;

-- DropIndex
DROP INDEX `users_phone_key` ON `users`;

-- AlterTable
ALTER TABLE `users` DROP COLUMN `phone`,
    DROP COLUMN `whatsappOtpEnabled`;
