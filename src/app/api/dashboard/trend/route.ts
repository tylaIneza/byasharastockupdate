import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { apiError } from "@/lib/api-utils";
import { format, startOfDay, subDays } from "date-fns";

export async function GET() {
  try {
    await requireUser();

    const since = startOfDay(subDays(new Date(), 6));

    const rows = await prisma.$queryRaw<{ day: string; type: string; count: bigint }[]>`
      SELECT DATE(createdAt) as day, type, COUNT(*) as count
      FROM stock_transactions
      WHERE createdAt >= ${since}
      GROUP BY DATE(createdAt), type
    `;

    const days: { date: string; label: string; stockIn: number; stockOut: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = subDays(new Date(), i);
      days.push({ date: format(d, "yyyy-MM-dd"), label: format(d, "EEE"), stockIn: 0, stockOut: 0 });
    }

    for (const row of rows) {
      const dayKey = format(new Date(row.day), "yyyy-MM-dd");
      const entry = days.find((d) => d.date === dayKey);
      if (!entry) continue;
      if (row.type === "STOCK_IN") entry.stockIn = Number(row.count);
      if (row.type === "STOCK_OUT") entry.stockOut = Number(row.count);
    }

    return NextResponse.json({ days });
  } catch (err) {
    return apiError(err);
  }
}
