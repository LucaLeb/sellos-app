-- AlterTable
ALTER TABLE `users` ADD COLUMN `phone_verified_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `customer_profiles` (
    `id` VARCHAR(36) NOT NULL,
    `user_id` VARCHAR(36) NOT NULL,
    `display_name` VARCHAR(150) NULL,
    `birth_date` DATE NULL,
    `city` VARCHAR(120) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_customer_profiles_user_id`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `qr_tokens` (
    `id` VARCHAR(36) NOT NULL,
    `user_id` VARCHAR(36) NOT NULL,
    `nonce_hash` VARCHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `consumed_at` DATETIME(3) NULL,
    `consumed_by_user_id` VARCHAR(36) NULL,
    `consumed_by_tenant_id` VARCHAR(36) NULL,
    `consumed_at_branch_id` VARCHAR(36) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_qr_tokens_nonce_hash`(`nonce_hash`),
    INDEX `idx_qr_tokens_user_created`(`user_id`, `created_at`),
    INDEX `idx_qr_tokens_expires_at`(`expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `customer_profiles` ADD CONSTRAINT `customer_profiles_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `qr_tokens` ADD CONSTRAINT `qr_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `qr_tokens` ADD CONSTRAINT `qr_tokens_consumed_by_user_id_fkey` FOREIGN KEY (`consumed_by_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `qr_tokens` ADD CONSTRAINT `qr_tokens_consumed_by_tenant_id_fkey` FOREIGN KEY (`consumed_by_tenant_id`) REFERENCES `tenants`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `qr_tokens` ADD CONSTRAINT `qr_tokens_consumed_at_branch_id_fkey` FOREIGN KEY (`consumed_at_branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
