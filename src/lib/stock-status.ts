export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export function computeStockStatus(quantity: number, minStockLevel: number): StockStatus {
  if (quantity <= 0) return "OUT_OF_STOCK";
  if (quantity <= minStockLevel) return "LOW_STOCK";
  return "IN_STOCK";
}

export function stockAlertStatusFor(status: StockStatus): "NONE" | "LOW_STOCK" | "OUT_OF_STOCK" {
  if (status === "OUT_OF_STOCK") return "OUT_OF_STOCK";
  if (status === "LOW_STOCK") return "LOW_STOCK";
  return "NONE";
}
