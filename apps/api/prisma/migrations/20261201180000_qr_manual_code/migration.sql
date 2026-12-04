-- AlterTable
ALTER TABLE `qr_tokens` ADD COLUMN `manual_code_hash` VARCHAR(64) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `uq_qr_tokens_manual_code_hash` ON `qr_tokens`(`manual_code_hash`);
