-- AlterTable
ALTER TABLE `products` ADD COLUMN `trackingMode` ENUM('PIECE', 'CARTON') NOT NULL DEFAULT 'PIECE';

-- AlterTable
ALTER TABLE `stock_transaction_items` ADD COLUMN `selectedLotIds` JSON NULL,
    ADD COLUMN `unit` ENUM('PIECE', 'CARTON') NULL;

-- CreateTable
CREATE TABLE `stock_lots` (
    `id` VARCHAR(191) NOT NULL,
    `lotNumber` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `originalQuantity` INTEGER NOT NULL,
    `remainingQuantity` INTEGER NOT NULL,
    `status` ENUM('FULL', 'PARTIALLY_USED', 'EMPTY') NOT NULL DEFAULT 'FULL',
    `stockInTransactionId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stock_lots_lotNumber_key`(`lotNumber`),
    INDEX `stock_lots_productId_status_createdAt_idx`(`productId`, `status`, `createdAt`),
    INDEX `stock_lots_stockInTransactionId_idx`(`stockInTransactionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_lot_allocations` (
    `id` VARCHAR(191) NOT NULL,
    `stockLotId` VARCHAR(191) NOT NULL,
    `transactionId` VARCHAR(191) NOT NULL,
    `quantityTaken` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_lot_allocations_stockLotId_idx`(`stockLotId`),
    INDEX `stock_lot_allocations_transactionId_idx`(`transactionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `stock_lots` ADD CONSTRAINT `stock_lots_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_lots` ADD CONSTRAINT `stock_lots_stockInTransactionId_fkey` FOREIGN KEY (`stockInTransactionId`) REFERENCES `stock_transactions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_lots` ADD CONSTRAINT `stock_lots_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_lot_allocations` ADD CONSTRAINT `stock_lot_allocations_stockLotId_fkey` FOREIGN KEY (`stockLotId`) REFERENCES `stock_lots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_lot_allocations` ADD CONSTRAINT `stock_lot_allocations_transactionId_fkey` FOREIGN KEY (`transactionId`) REFERENCES `stock_transactions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

