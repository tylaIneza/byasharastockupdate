export interface HistoryRow {
  id: string;
  transactionId: string;
  productId: string;
  referenceNumber: string;
  transactionType: "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT";
  unit: "PIECE" | "CARTON" | null;
  productName: string;
  sku: string;
  quantityBefore: number;
  quantityChanged: number;
  quantityAfter: number;
  performedByName: string;
  supervisorName: string | null;
  reason: string | null;
  status: string;
  approvedByName: string | null;
  notes: string | null;
  createdAt: Date;
}
