-- CreateTable
CREATE TABLE `plans` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(500) NULL,
    `price` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'ARS',
    `billing_period` VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    `max_branches` INTEGER NULL,
    `max_employees` INTEGER NULL,
    `max_programs` INTEGER NULL,
    `max_active_promotions` INTEGER NULL,
    `max_customers` INTEGER NULL,
    `features` JSON NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_plans_code`(`code`),
    INDEX `idx_plans_sort_order`(`sort_order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `subscriptions` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `plan_id` VARCHAR(36) NOT NULL,
    `status` ENUM('TRIAL', 'PENDING', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELLED') NOT NULL DEFAULT 'TRIAL',
    `provider` ENUM('MANUAL', 'MERCADO_PAGO') NOT NULL DEFAULT 'MANUAL',
    `current_period_start` DATETIME(3) NULL,
    `current_period_end` DATETIME(3) NULL,
    `trial_ends_at` DATETIME(3) NULL,
    `external_id` VARCHAR(128) NULL,
    `notes` VARCHAR(500) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `uq_subscriptions_tenant`(`tenant_id`),
    INDEX `idx_subscriptions_status`(`status`),
    INDEX `idx_subscriptions_plan_id`(`plan_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ad_campaigns` (
    `id` VARCHAR(36) NOT NULL,
    `tenant_id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `placement` ENUM('HOME', 'EXPLORE', 'PROMOTIONS') NOT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `starts_at` DATETIME(3) NULL,
    `ends_at` DATETIME(3) NULL,
    `impressions` INTEGER NOT NULL DEFAULT 0,
    `clicks` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_ad_campaigns_tenant_status`(`tenant_id`, `status`),
    INDEX `idx_ad_campaigns_placement_status`(`placement`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `subscriptions` ADD CONSTRAINT `subscriptions_plan_id_fkey` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ad_campaigns` ADD CONSTRAINT `ad_campaigns_tenant_id_fkey` FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Seed: planes ilustrativos (precios pendientes de validacion comercial)
INSERT INTO `plans` (`id`, `code`, `name`, `description`, `price`, `currency`, `billing_period`, `max_branches`, `max_employees`, `max_programs`, `max_active_promotions`, `max_customers`, `is_active`, `sort_order`) VALUES
  ('0f3c1a20-0000-4000-8000-000000000001', 'inicial', 'Inicial', '1 sucursal, 1 empleado, 1 programa, 1 promocion activa y hasta 50 clientes.', 0, 'ARS', 'MONTHLY', 1, 1, 1, 1, 50, true, 10),
  ('0f3c1a20-0000-4000-8000-000000000002', 'comercio', 'Comercio', '1 sucursal, 3 empleados, 3 programas, 5 promociones activas y clientes ilimitados.', 0, 'ARS', 'MONTHLY', 1, 3, 3, 5, NULL, true, 20),
  ('0f3c1a20-0000-4000-8000-000000000003', 'premium', 'Premium', 'Hasta 5 sucursales, 10 empleados, programas y promociones ilimitados y estadisticas avanzadas.', 0, 'ARS', 'MONTHLY', 5, 10, NULL, NULL, NULL, true, 30);
