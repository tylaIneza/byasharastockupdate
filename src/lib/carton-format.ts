/**
 * A carton that's still whole is labelled "1 ctn", but different cartons of
 * the same product can hold different piece counts ("different quantity per
 * carton" stock-in), so the piece count is always shown alongside it too
 * (e.g. "1 ctn - 250 pcs") — otherwise two full cartons of 250 and 500 pcs
 * would both just say "1 ctn" and be indistinguishable when picking which
 * one to remove. The moment any pieces have been taken out, it's no longer
 * a whole carton — the remainder is shown in the product's own piece unit
 * (e.g. "180 pcs") on its own. This is a fixed system rule, not something
 * configured per product.
 */
export function formatCartonAmount(quantity: number, isFullCarton: boolean, pieceUnit: string): string {
  return isFullCarton ? `1 ctn - ${quantity.toLocaleString()} ${pieceUnit}` : `${quantity.toLocaleString()} ${pieceUnit}`;
}
