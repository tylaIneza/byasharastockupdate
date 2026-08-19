import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/api-utils";
import type { Prisma } from "@prisma/client";
import type { HistoryRow } from "@/lib/types/history";

export async function GET(req: Request) {
  try {
    await requireUser();
    const { searchParams } = new URL(req.url);

    const productId = searchParams.get("productId") || undefined;
    const userId = searchParams.get("userId") || undefined;
    const supervisorId = searchParams.get("supervisorId") || undefined;
    const type = searchParams.get("type") || undefined; // STOCK_IN | STOCK_OUT | ADJUSTMENT
    const status = searchParams.get("status") || undefined;
    const referenceNumber = searchParams.get("referenceNumber") || undefined;
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize") || 25)));

    const dateFilter: Prisma.DateTimeFilter = {};
    if (from) dateFilter.gte = new Date(from);
    if (to) dateFilter.lte = new Date(to);

    const rows: HistoryRow[] = [];

    if (!type || type === "STOCK_IN" || type === "STOCK_OUT") {
      const txWhere: Prisma.StockTransactionWhereInput = {};
      if (type) txWhere.type = type as "STOCK_IN" | "STOCK_OUT";
      if (userId) txWhere.performedById = userId;
      if (supervisorId) txWhere.supervisorId = supervisorId;
      if (status) txWhere.status = status as Prisma.EnumTransactionStatusFilter["equals"];
      if (referenceNumber) txWhere.referenceNumber = { contains: referenceNumber };
      if (from || to) txWhere.createdAt = dateFilter;
      if (productId) txWhere.items = { some: { productId } };

      const transactions = await prisma.stockTransaction.findMany({
        where: txWhere,
        include: {
          items: { include: { product: true }, ...(productId ? { where: { productId } } : {}) },
          performedBy: true,
          approvedBy: true,
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      });

      for (const t of transactions) {
        for (const item of t.items) {
          rows.push({
            id: `${t.id}:${item.id}`,
            transactionId: t.id,
            productId: item.productId,
            referenceNumber: t.referenceNumber,
            transactionType: t.type as "STOCK_IN" | "STOCK_OUT",
            unit: item.unit,
            productName: item.product.name,
            sku: item.product.sku,
            quantityBefore: item.previousQuantity,
            quantityChanged: item.changeQuantity,
            quantityAfter: item.newQuantity,
            performedByName: t.performedBy.name,
            supervisorName: t.supervisorName,
            reason: t.reason,
            status: t.status,
            approvedByName: t.approvedBy?.name ?? null,
            notes: t.notes,
            createdAt: t.createdAt,
          });
        }
      }
    }

    if (!type || type === "ADJUSTMENT") {
      const adjWhere: Prisma.StockAdjustmentWhereInput = {};
      if (userId) adjWhere.performedById = userId;
      if (supervisorId) adjWhere.supervisorId = supervisorId;
      if (status) adjWhere.status = status as Prisma.EnumTransactionStatusFilter["equals"];
      if (referenceNumber) adjWhere.referenceNumber = { contains: referenceNumber };
      if (productId) adjWhere.productId = productId;
      if (from || to) adjWhere.createdAt = dateFilter;

      const adjustments = await prisma.stockAdjustment.findMany({
        where: adjWhere,
        include: { product: true, performedBy: true, approvedBy: true },
        orderBy: { createdAt: "desc" },
        take: 500,
      });

      for (const a of adjustments) {
        rows.push({
          id: a.id,
          transactionId: a.id,
          productId: a.productId,
          referenceNumber: a.referenceNumber,
          transactionType: "ADJUSTMENT",
          unit: null,
          productName: a.product.name,
          sku: a.product.sku,
          quantityBefore: a.previousQuantity,
          quantityChanged: Math.abs(a.adjustmentQty),
          quantityAfter: a.newQuantity,
          performedByName: a.performedBy.name,
          supervisorName: null,
          reason: a.reason,
          status: a.status,
          approvedByName: a.approvedBy?.name ?? null,
          notes: a.notes,
          createdAt: a.createdAt,
        });
      }
    }

    rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = rows.length;
    const paged = rows.slice((page - 1) * pageSize, page * pageSize);

    return NextResponse.json({
      items: paged,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (err) {
    return apiError(err);
  }
}
