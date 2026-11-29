-- AlterTable
ALTER TABLE `tenants` MODIFY `status` ENUM('PENDING', 'ACTIVE', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE `tenant_categories` (
    `id` VARCHAR(36) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_tenant_categories_slug`(`slug`),
    INDEX `idx_tenant_categories_sort_order`(`sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `merchant_profiles` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `category_id` VARCHAR(36) NULL,
    `description` TEXT NULL,
    `public_phone` VARCHAR(32) NULL,
    `whatsapp` VARCHAR(32) NULL,
    `website` VARCHAR(255) NULL,
    `address_line` VARCHAR(255) NULL,
    `city` VARCHAR(120) NULL,
    `province` VARCHAR(120) NULL,
    `logo_url` VARCHAR(512) NULL,
    `cover_url` VARCHAR(512) NULL,
    `socials` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_merchant_profiles_tenant_id`(`tenant_id`),
    INDEX `idx_merchant_profiles_category_id`(`category_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `branches` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `address_line` VARCHAR(255) NOT NULL,
    `city` VARCHAR(120) NULL,
    `province` VARCHAR(120) NULL,
    `phone` VARCHAR(32) NULL,
    `is_primary` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_branches_tenant_status`(`tenant_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `business_hours` (
    `id` VARCHAR(36) NOT NULL,
    `branch_id` VARCHAR(36) NOT NULL,
    `day_of_week` INTEGER NOT NULL,
    `opens_at_minutes` INTEGER NOT NULL,
    `closes_at_minutes` INTEGER NOT NULL,
    `is_closed` BOOLEAN NOT NULL DEFAULT false,

    INDEX `idx_business_hours_branch_id`(`branch_id`),
    UNIQUE INDEX `uq_business_hours_branch_day`(`branch_id`, `day_of_week`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `merchant_profiles` ADD CONSTRAINT `merchant_profiles_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `merchant_profiles` ADD CONSTRAINT `merchant_profiles_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `tenant_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `branches` ADD CONSTRAINT `branches_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `business_hours` ADD CONSTRAINT `business_hours_branch_id_fkey` FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed: categorías base del directorio comercial
INSERT INTO `tenant_categories` (`id`, `slug`, `name`, `sort_order`) VALUES
  ('0f3c1a10-0000-4000-8000-000000000001', 'gastronomia', 'Gastronomía y cafeterías', 10),
  ('0f3c1a10-0000-4000-8000-000000000002', 'almacenes', 'Almacenes y cercanía', 20),
  ('0f3c1a10-0000-4000-8000-000000000003', 'salud', 'Farmacias y salud', 30),
  ('0f3c1a10-0000-4000-8000-000000000004', 'indumentaria', 'Indumentaria y estética', 40),
  ('0f3c1a10-0000-4000-8000-000000000005', 'servicios', 'Servicios locales', 50);
