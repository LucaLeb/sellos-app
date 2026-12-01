-- AlterTable
ALTER TABLE `users` ADD COLUMN `email_verified_at` DATETIME(3) NULL,
    ADD COLUMN `google_id` VARCHAR(255) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `uq_users_google_id` ON `users`(`google_id`);
