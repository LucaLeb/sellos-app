-- AlterTable
ALTER TABLE `loyalty_accounts` ADD COLUMN `lifetime_points` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `lifetime_stamps` INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `referral_code` VARCHAR(16) NULL;

-- CreateTable
CREATE TABLE `promotions` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `description` VARCHAR(500) NULL,
    `type` ENUM('PERCENTAGE', 'FIXED_AMOUNT', 'TWO_FOR_ONE', 'PRODUCT') NOT NULL,
    `code` VARCHAR(40) NULL,
    `value` DECIMAL(12, 2) NULL,
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `max_total_redemptions` INTEGER NULL,
    `max_per_user` INTEGER NOT NULL DEFAULT 1,
    `min_purchase_amount` DECIMAL(12, 2) NULL,
    `conditions` VARCHAR(500) NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_promotions_tenant_status`(`tenant_id`, `status`),
    UNIQUE INDEX `uq_promotions_tenant_code`(`tenant_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `promotion_redemptions` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `promotion_id` VARCHAR(36) NOT NULL,
    `user_id` VARCHAR(36) NOT NULL,
    `branch_id` VARCHAR(36) NULL,
    `actor_user_id` VARCHAR(36) NULL,
    `slot` INTEGER NOT NULL,
    `user_slot` INTEGER NOT NULL,
    `purchase_amount` DECIMAL(12, 2) NULL,
    `value_applied` DECIMAL(12, 2) NULL,
    `idempotency_key` VARCHAR(128) NOT NULL,
    `note` VARCHAR(255) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_promotion_redemptions_tenant_user_created`(`tenant_id`, `user_id`, `created_at`),
    UNIQUE INDEX `uq_promotion_redemptions_promotion_slot`(`promotion_id`, `slot`),
    UNIQUE INDEX `uq_promotion_redemptions_promotion_user_slot`(`promotion_id`, `user_id`, `user_slot`),
    UNIQUE INDEX `uq_promotion_redemptions_tenant_idempotency`(`tenant_id`, `idempotency_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `loyalty_tiers` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `program_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `min_points` INTEGER NOT NULL DEFAULT 0,
    `min_stamps` INTEGER NOT NULL DEFAULT 0,
    `benefits` VARCHAR(500) NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_loyalty_tiers_tenant_program_sort`(`tenant_id`, `program_id`, `sort_order`),
    UNIQUE INDEX `uq_loyalty_tiers_program_name`(`program_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `referrals` (
    `id` VARCHAR(36) NOT NULL,
    `inviter_user_id` VARCHAR(36) NOT NULL,
    `invitee_user_id` VARCHAR(36) NOT NULL,
    `status` ENUM('PENDING', 'QUALIFIED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `qualified_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_referrals_inviter_status`(`inviter_user_id`, `status`),
    UNIQUE INDEX `uq_referrals_invitee`(`invitee_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE UNIQUE INDEX `uq_users_referral_code` ON `users`(`referral_code`);

-- AddForeignKey
ALTER TABLE `promotions` ADD CONSTRAINT `promotions_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_redemptions` ADD CONSTRAINT `promotion_redemptions_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_redemptions` ADD CONSTRAINT `promotion_redemptions_promotion_id_fkey` FOREIGN KEY (`promotion_id`) REFERENCES `promotions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_redemptions` ADD CONSTRAINT `promotion_redemptions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_redemptions` ADD CONSTRAINT `promotion_redemptions_actor_user_id_fkey` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `promotion_redemptions` ADD CONSTRAINT `promotion_redemptions_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loyalty_tiers` ADD CONSTRAINT `loyalty_tiers_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `loyalty_tiers` ADD CONSTRAINT `loyalty_tiers_program_id_fkey` FOREIGN KEY (`program_id`) REFERENCES `loyalty_programs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_inviter_user_id_fkey` FOREIGN KEY (`inviter_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_invitee_user_id_fkey` FOREIGN KEY (`invitee_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill contadores de por vida desde movimientos existentes
UPDATE `loyalty_accounts` a
LEFT JOIN (
  SELECT account_id,
         SUM(GREATEST(stamps_delta, 0)) AS stamps_earned,
         SUM(GREATEST(points_delta, 0)) AS points_earned
  FROM `loyalty_transactions`
  GROUP BY account_id
) t ON t.account_id = a.id
SET a.`lifetime_stamps` = COALESCE(t.stamps_earned, 0),
    a.`lifetime_points` = COALESCE(t.points_earned, 0);
