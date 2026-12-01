// ============================================================
// Products Module - Repository Layer
// ============================================================

import { Prisma } from '@prisma/client';
import prisma from '../../lib/prisma.js';

export class ProductRepository {
    /**
     * Find all products with pagination and filters
     */
    async findAll(params: {
        category?: string;
        search?: string;
        page?: number;
        limit?: number;
        includeDeleted?: boolean;
    }) {
        const { category, search, page = 1, limit = 50, includeDeleted = false } = params;

        const where: Prisma.ProductWhereInput = {};

        // Category filter
        if (category) {
            where.category = category;
        }

        // Search by name or barcode
        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search, mode: 'insensitive' } },
                { model: { contains: search, mode: 'insensitive' } },
            ];
        }

        // Soft delete filter
        if (!includeDeleted) {
            where.deletedAt = null;
        }

        const [products, total] = await Promise.all([
            prisma.product.findMany({
                where,
                skip: (page - 1) * limit,
                take: limit,
                orderBy: { createdAt: 'desc' },
                include: {
                    _count: {
                        select: { saleItems: true },
                    },
                },
            }),
            prisma.product.count({ where }),
        ]);

        return {
            products,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit),
            },
        };
    }

    /**
     * Find product by ID
     */
    async findById(id: string, includeDeleted = false) {
        const where: Prisma.ProductWhereInput = { id };

        if (!includeDeleted) {
            where.deletedAt = null;
        }

        // `deletedAt` is not part of the unique key, so a soft-delete filter
        // requires findFirst rather than findUnique.
        return prisma.product.findFirst({
            where,
            include: {
                batches: {
                    where: { remainingQty: { gt: 0 } },
                    orderBy: { purchasedAt: 'asc' },
                },
            },
        });
    }

    /**
     * Find product by barcode
     */
    async findByBarcode(barcode: string) {
        return prisma.product.findUnique({
            where: { barcode },
        });
    }

    /**
     * Create product
     */
    async create(data: Prisma.ProductCreateInput) {
        return prisma.product.create({
            data,
        });
    }

    /**
     * Update product
     */
    async update(id: string, data: Prisma.ProductUpdateInput) {
        return prisma.product.update({
            where: { id },
            data,
        });
    }

    /**
     * Soft delete product
     */
    async softDelete(id: string) {
        return prisma.product.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
    }

    /**
     * Adjust stock quantity
     */
    async adjustStock(id: string, quantity: number) {
        return prisma.product.update({
            where: { id },
            data: { quantity: { increment: quantity } },
        });
    }

    /**
     * تعديل مخزون ذرّي + حركة مخزون + منع التكرار.
     *
     * المشكلة القديمة: الخدمة كانت بتقرأ الكمية، تحسب الجديدة، وبعدين تنادي
     * increment من غير أي حركة مخزون. ضغطتين سريعتين (أو طلبين متزامنين)
     * كانوا بيرجعوا رقم "الكمية الجديدة" غلط، ومفيش أثر لمين عدّل إيه.
     * دلوقتي: كل حاجة جوه transaction واحدة، والكمية الجديدة بتيجي من الصف
     * اللي اتعمل له update فعلاً، ولو العميل بعت clientRequestId مكرر بنرجّع
     * نفس النتيجة من غير ما نضيف الكمية تاني.
     */
    async adjustStockAtomic(params: {
        id: string;
        quantity: number;
        reason: string;
        userId: string;
        clientRequestId?: string;
    }) {
        const { id, quantity, reason, userId, clientRequestId } = params;

        return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
            if (clientRequestId) {
                const existing = await tx.stockMovement.findFirst({
                    where: { productId: id, referenceId: clientRequestId },
                });
                if (existing) {
                    return {
                        productId: id,
                        previousQuantity: existing.previousQty,
                        newQuantity: existing.newQty,
                        reason: existing.reason ?? reason,
                        duplicate: true,
                    };
                }
            }

            const updated = await tx.product.update({
                where: { id },
                data: { quantity: { increment: quantity } },
            });

            const previousQuantity = updated.quantity - quantity;
            if (updated.quantity < 0) {
                // رفض السحب اللي بيخلي المخزون سالب؛ الرمي جوه transaction بيرجّع الصف
                throw new Error('Insufficient stock');
            }

            await tx.stockMovement.create({
                data: {
                    productId: id,
                    type: 'manual_adjustment',
                    quantityChange: quantity,
                    previousQty: previousQuantity,
                    newQty: updated.quantity,
                    reason,
                    referenceId: clientRequestId ?? null,
                    userId,
                },
            });

            return {
                productId: id,
                previousQuantity,
                newQuantity: updated.quantity,
                reason,
                duplicate: false,
            };
        });
    }

    /**
     * Get products with low stock
     */
    async getLowStock(threshold = 10) {
        return prisma.product.findMany({
            where: {
                quantity: { lte: threshold },
                deletedAt: null,
            },
            orderBy: { quantity: 'asc' },
        });
    }

    /**
     * Get categories list
     */
    async getCategories() {
        const products = await prisma.product.findMany({
            where: { deletedAt: null },
            select: { category: true },
            distinct: ['category'],
        });
        return products.map(p => p.category);
    }
}

export const productRepository = new ProductRepository();
export default productRepository;
