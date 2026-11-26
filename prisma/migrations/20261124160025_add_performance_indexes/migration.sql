-- DropIndex
DROP INDEX "carts_userId_idx";

-- DropIndex
DROP INDEX "categories_isActive_idx";

-- DropIndex
DROP INDEX "orders_status_idx";

-- DropIndex
DROP INDEX "orders_userId_idx";

-- DropIndex
DROP INDEX "payments_userId_idx";

-- DropIndex
DROP INDEX "products_categoryId_idx";

-- DropIndex
DROP INDEX "products_isActive_idx";

-- CreateIndex
CREATE INDEX "Coupon_createdAt_idx" ON "Coupon"("createdAt");

-- CreateIndex
CREATE INDEX "carts_userId_checkout_updatedAt_idx" ON "carts"("userId", "checkout", "updatedAt");

-- CreateIndex
CREATE INDEX "carts_userId_checkout_createdAt_idx" ON "carts"("userId", "checkout", "createdAt");

-- CreateIndex
CREATE INDEX "categories_isActive_createdAt_idx" ON "categories"("isActive", "createdAt");

-- CreateIndex
CREATE INDEX "orders_cartId_idx" ON "orders"("cartId");

-- CreateIndex
CREATE INDEX "orders_couponId_idx" ON "orders"("couponId");

-- CreateIndex
CREATE INDEX "orders_userId_status_createdAt_idx" ON "orders"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "orders_status_createdAt_idx" ON "orders"("status", "createdAt");

-- CreateIndex
CREATE INDEX "payments_userId_createdAt_idx" ON "payments"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "products_categoryId_isActive_createdAt_idx" ON "products"("categoryId", "isActive", "createdAt");

-- CreateIndex
CREATE INDEX "products_isActive_createdAt_idx" ON "products"("isActive", "createdAt");

-- CreateIndex
CREATE INDEX "users_createdAt_idx" ON "users"("createdAt");
