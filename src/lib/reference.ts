import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";

type TxClient = Prisma.TransactionClient | PrismaClient;

export type ReferencePrefix = "SI" | "SO" | "ADJ" | "CTN";

/**
 * Atomically allocates the next sequence number for a prefix and returns a
 * zero-padded reference like "SO-000123". Must be called inside the same
 * DB transaction that creates the record, so the counter increment and the
 * record insert commit or roll back together.
 */
export async function nextReferenceNumber(
  db: TxClient,
  prefix: ReferencePrefix
): Promise<string> {
  const counter = await db.referenceCounter.upsert({
    where: { prefix },
    create: { prefix, value: 1 },
    update: { value: { increment: 1 } },
  });
  return `${prefix}-${String(counter.value).padStart(6, "0")}`;
}
