-- CreateTable
CREATE TABLE `users` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(191) NOT NULL,
    `role` ENUM('COLLECTOR') NOT NULL DEFAULT 'COLLECTOR',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `bhishi_groups` (
    `id` VARCHAR(191) NOT NULL,
    `owner_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `total_members` INTEGER NOT NULL DEFAULT 20,
    `duration_months` INTEGER NOT NULL DEFAULT 20,
    `basic_installment_paise` BIGINT NOT NULL DEFAULT 500000,
    `additional_contribution_paise` BIGINT NOT NULL DEFAULT 100000,
    `collector_commission_paise` BIGINT NOT NULL DEFAULT 500000,
    `start_date` DATETIME(3) NOT NULL,
    `collection_day` INTEGER NOT NULL DEFAULT 15,
    `status` ENUM('ACTIVE', 'COMPLETED', 'ARCHIVED') NOT NULL DEFAULT 'ACTIVE',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `bhishi_groups_owner_id_idx`(`owner_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `members` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `member_code` VARCHAR(191) NOT NULL,
    `full_name` VARCHAR(191) NOT NULL,
    `mobile` VARCHAR(191) NOT NULL,
    `address` TEXT NULL,
    `joining_date` DATETIME(3) NOT NULL,
    `assigned_payout_month` INTEGER NULL,
    `has_received_payout` BOOLEAN NOT NULL DEFAULT false,
    `confirmed_payout_month` INTEGER NULL,
    `advance_balance_paise` BIGINT NOT NULL DEFAULT 0,
    `notes` TEXT NULL,
    `is_archived` BOOLEAN NOT NULL DEFAULT false,
    `is_demo` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `members_group_id_is_archived_idx`(`group_id`, `is_archived`),
    INDEX `members_group_id_full_name_idx`(`group_id`, `full_name`),
    UNIQUE INDEX `members_group_id_member_code_key`(`group_id`, `member_code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `group_months` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `month_number` INTEGER NOT NULL,
    `collection_date` DATETIME(3) NOT NULL,
    `active_members_count` INTEGER NOT NULL DEFAULT 0,
    `previous_recipients_count` INTEGER NOT NULL DEFAULT 0,
    `expected_collection_paise` BIGINT NOT NULL,
    `commission_paise` BIGINT NOT NULL,
    `expected_payout_paise` BIGINT NOT NULL,
    `status` ENUM('UPCOMING', 'OPEN', 'CLOSED') NOT NULL DEFAULT 'UPCOMING',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `group_months_group_id_status_idx`(`group_id`, `status`),
    UNIQUE INDEX `group_months_group_id_month_number_key`(`group_id`, `month_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `monthly_installments` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `group_month_id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `required_amount_paise` BIGINT NOT NULL,
    `paid_amount_paise` BIGINT NOT NULL DEFAULT 0,
    `status` ENUM('UNPAID', 'PARTIAL', 'PAID', 'ADVANCE_PAID') NOT NULL DEFAULT 'UNPAID',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `monthly_installments_group_id_member_id_idx`(`group_id`, `member_id`),
    INDEX `monthly_installments_group_id_status_idx`(`group_id`, `status`),
    UNIQUE INDEX `monthly_installments_group_month_id_member_id_key`(`group_month_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payments` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `transaction_ref` VARCHAR(191) NOT NULL,
    `idempotency_key` VARCHAR(191) NOT NULL,
    `total_amount_paise` BIGINT NOT NULL,
    `allocated_amount_paise` BIGINT NOT NULL DEFAULT 0,
    `advance_amount_paise` BIGINT NOT NULL DEFAULT 0,
    `method` ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'OTHER') NOT NULL,
    `upi_reference` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `status` ENUM('COMPLETED', 'REVERSED') NOT NULL DEFAULT 'COMPLETED',
    `reversed_payment_id` VARCHAR(191) NULL,
    `reversal_reason` TEXT NULL,
    `payment_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `is_demo` BOOLEAN NOT NULL DEFAULT false,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payments_transaction_ref_key`(`transaction_ref`),
    UNIQUE INDEX `payments_idempotency_key_key`(`idempotency_key`),
    UNIQUE INDEX `payments_reversed_payment_id_key`(`reversed_payment_id`),
    INDEX `payments_group_id_member_id_idx`(`group_id`, `member_id`),
    INDEX `payments_group_id_payment_date_idx`(`group_id`, `payment_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `payment_id` VARCHAR(191) NOT NULL,
    `installment_id` VARCHAR(191) NOT NULL,
    `amount_paise` BIGINT NOT NULL,
    `allocation_type` ENUM('DIRECT', 'ADVANCE_ALLOCATION') NOT NULL DEFAULT 'DIRECT',
    `is_reversed` BOOLEAN NOT NULL DEFAULT false,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payment_allocations_group_id_installment_id_idx`(`group_id`, `installment_id`),
    INDEX `payment_allocations_payment_id_idx`(`payment_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payouts` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `group_month_id` VARCHAR(191) NOT NULL,
    `assigned_member_id` VARCHAR(191) NULL,
    `confirmed_member_id` VARCHAR(191) NULL,
    `expected_amount_paise` BIGINT NOT NULL,
    `actual_amount_paise` BIGINT NULL,
    `status` ENUM('UNASSIGNED', 'ASSIGNED', 'CONFIRMED') NOT NULL DEFAULT 'UNASSIGNED',
    `assigned_at` DATETIME(3) NULL,
    `confirmed_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payouts_group_month_id_key`(`group_month_id`),
    INDEX `payouts_group_id_status_idx`(`group_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payout_transactions` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `payout_id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `receipt_number` VARCHAR(191) NOT NULL,
    `idempotency_key` VARCHAR(191) NOT NULL,
    `amount_paise` BIGINT NOT NULL,
    `method` ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'OTHER') NOT NULL,
    `reference` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `confirmed_by_id` VARCHAR(191) NOT NULL,
    `paid_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payout_transactions_payout_id_key`(`payout_id`),
    UNIQUE INDEX `payout_transactions_receipt_number_key`(`receipt_number`),
    UNIQUE INDEX `payout_transactions_idempotency_key_key`(`idempotency_key`),
    INDEX `payout_transactions_group_id_member_id_idx`(`group_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reminders` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NOT NULL,
    `group_month_id` VARCHAR(191) NOT NULL,
    `pending_amount_paise` BIGINT NOT NULL,
    `message_text` TEXT NOT NULL,
    `status` ENUM('DRAFT', 'REVIEWED', 'APPROVED', 'WHATSAPP_OPENED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `scheduled_date` DATETIME(3) NULL,
    `approved_by_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `opened_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `reminders_group_id_status_idx`(`group_id`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `transactions` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NOT NULL,
    `member_id` VARCHAR(191) NULL,
    `type` ENUM('PAYMENT_IN', 'PAYMENT_REVERSAL', 'PAYOUT_OUT', 'COMMISSION') NOT NULL,
    `reference_id` VARCHAR(191) NOT NULL,
    `amount_paise` BIGINT NOT NULL,
    `direction` ENUM('CREDIT', 'DEBIT') NOT NULL,
    `description` TEXT NOT NULL,
    `is_demo` BOOLEAN NOT NULL DEFAULT false,
    `occurred_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_by_id` VARCHAR(191) NOT NULL,

    INDEX `transactions_group_id_occurred_at_idx`(`group_id`, `occurred_at`),
    INDEX `transactions_group_id_member_id_idx`(`group_id`, `member_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_logs` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `user_id` VARCHAR(191) NOT NULL,
    `action` VARCHAR(191) NOT NULL,
    `entity_type` VARCHAR(191) NOT NULL,
    `entity_id` VARCHAR(191) NOT NULL,
    `metadata` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_group_id_created_at_idx`(`group_id`, `created_at`),
    INDEX `activity_logs_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `backup_records` (
    `id` VARCHAR(191) NOT NULL,
    `group_id` VARCHAR(191) NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `checksum` VARCHAR(191) NOT NULL,
    `size_bytes` BIGINT NOT NULL,
    `status` ENUM('CREATED', 'RESTORED', 'VERIFIED') NOT NULL DEFAULT 'CREATED',
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `backup_records_group_id_created_at_idx`(`group_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `bhishi_groups` ADD CONSTRAINT `bhishi_groups_owner_id_fkey` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `members` ADD CONSTRAINT `members_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `group_months` ADD CONSTRAINT `group_months_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monthly_installments` ADD CONSTRAINT `monthly_installments_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monthly_installments` ADD CONSTRAINT `monthly_installments_group_month_id_fkey` FOREIGN KEY (`group_month_id`) REFERENCES `group_months`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `monthly_installments` ADD CONSTRAINT `monthly_installments_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payments` ADD CONSTRAINT `payments_reversed_payment_id_fkey` FOREIGN KEY (`reversed_payment_id`) REFERENCES `payments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_allocations` ADD CONSTRAINT `payment_allocations_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_allocations` ADD CONSTRAINT `payment_allocations_payment_id_fkey` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_allocations` ADD CONSTRAINT `payment_allocations_installment_id_fkey` FOREIGN KEY (`installment_id`) REFERENCES `monthly_installments`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_group_month_id_fkey` FOREIGN KEY (`group_month_id`) REFERENCES `group_months`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_assigned_member_id_fkey` FOREIGN KEY (`assigned_member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payouts` ADD CONSTRAINT `payouts_confirmed_member_id_fkey` FOREIGN KEY (`confirmed_member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_transactions` ADD CONSTRAINT `payout_transactions_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_transactions` ADD CONSTRAINT `payout_transactions_payout_id_fkey` FOREIGN KEY (`payout_id`) REFERENCES `payouts`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_transactions` ADD CONSTRAINT `payout_transactions_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payout_transactions` ADD CONSTRAINT `payout_transactions_confirmed_by_id_fkey` FOREIGN KEY (`confirmed_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_group_month_id_fkey` FOREIGN KEY (`group_month_id`) REFERENCES `group_months`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reminders` ADD CONSTRAINT `reminders_approved_by_id_fkey` FOREIGN KEY (`approved_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transactions` ADD CONSTRAINT `transactions_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transactions` ADD CONSTRAINT `transactions_member_id_fkey` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transactions` ADD CONSTRAINT `transactions_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `backup_records` ADD CONSTRAINT `backup_records_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `bhishi_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `backup_records` ADD CONSTRAINT `backup_records_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
