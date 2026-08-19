"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPost } from "@/lib/api-client";
import { Plus, Boxes, X } from "lucide-react";
import { Button, Input, Select, Textarea, Field, Card, EmptyState, Spinner, Badge } from "@/components/ui";

interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  trackingMode: "PIECE" | "CARTON";
}
interface Supplier {
  id: string;
  name: string;
}
interface CartonGroup {
  cartonCount: string;
  piecesPerCarton: string;
}
interface LineItem {
  productId: string;
  quantity: string;
  notes: string;
  // Carton-tracked products only:
  cartonMode: "SAME" | "DIFFERENT";
  cartonCount: string;
  piecesPerCarton: string;
  // DIFFERENT mode: groups of "N cartons of X pieces each" — expanded into
  // individual carton quantities on submit.
  cartonGroups: CartonGroup[];
}
interface StockInTransaction {
  id: string;
  referenceNumber: string;
  invoiceNumber: string | null;
  createdAt: string;
  performedBy: { name: string };
  supplier: { name: string } | null;
  items: {
    previousQuantity: number;
    changeQuantity: number;
    newQuantity: number;
    unit: "PIECE" | "CARTON" | null;
    product: { name: string; unit: string };
  }[];
}

function emptyLine(): LineItem {
  return {
    productId: "",
    quantity: "",
    notes: "",
    cartonMode: "SAME",
    cartonCount: "",
    piecesPerCarton: "",
    cartonGroups: [{ cartonCount: "", piecesPerCarton: "" }],
  };
}

function expandCartonGroups(groups: CartonGroup[]): number[] {
  const out: number[] = [];
  for (const g of groups) {
    const count = Number(g.cartonCount) || 0;
    const pieces = Number(g.piecesPerCarton) || 0;
    if (count > 0 && pieces > 0) {
      for (let i = 0; i < count; i++) out.push(pieces);
    }
  }
  return out;
}

export default function StockInPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [recent, setRecent] = useState<StockInTransaction[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const [supplierId, setSupplierId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<LineItem[]>([emptyLine()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRecent() {
    setLoadingRecent(true);
    const res = await apiGet<{ items: StockInTransaction[] }>("/api/stock-in?pageSize=10");
    setRecent(res.items);
    setLoadingRecent(false);
  }

  async function loadProducts() {
    const r = await apiGet<{ items: Product[] }>("/api/products?pageSize=500&status=ACTIVE");
    setProducts(r.items);
  }

  useEffect(() => {
    loadProducts();
    apiGet<{ suppliers: Supplier[] }>("/api/suppliers").then((r) => setSuppliers(r.suppliers));
    loadRecent();
  }, []);

  function updateItem(idx: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }
  function addItem() {
    setItems((prev) => [...prev, emptyLine()]);
  }
  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  }

  function productFor(id: string) {
    return products.find((p) => p.id === id);
  }

  function lineTotal(item: LineItem, product: Product | undefined): number {
    if (!product) return 0;
    if (product.trackingMode !== "CARTON") return Number(item.quantity) || 0;
    if (item.cartonMode === "SAME") {
      return (Number(item.cartonCount) || 0) * (Number(item.piecesPerCarton) || 0);
    }
    return expandCartonGroups(item.cartonGroups).reduce((sum, q) => sum + q, 0);
  }

  function lineIsValid(item: LineItem, product: Product | undefined): boolean {
    if (!product || !item.productId) return false;
    if (product.trackingMode === "CARTON") {
      if (item.cartonMode === "SAME") {
        return Number(item.cartonCount) > 0 && Number(item.piecesPerCarton) > 0;
      }
      return expandCartonGroups(item.cartonGroups).length > 0;
    }
    return Number(item.quantity) > 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validItems = items.filter((it) => lineIsValid(it, productFor(it.productId)));
    if (validItems.length === 0) {
      setError("Add at least one product with a quantity greater than zero.");
      return;
    }

    setSubmitting(true);
    try {
      await apiPost("/api/stock-in", {
        supplierId: supplierId || null,
        invoiceNumber: invoiceNumber || null,
        notes: notes || null,
        items: validItems.map((it) => {
          const product = productFor(it.productId)!;
          if (product.trackingMode === "CARTON") {
            return {
              productId: it.productId,
              notes: it.notes || null,
              cartonEntry:
                it.cartonMode === "SAME"
                  ? { mode: "SAME", cartonCount: Number(it.cartonCount), piecesPerCarton: Number(it.piecesPerCarton) }
                  : {
                      mode: "DIFFERENT",
                      cartonQuantities: expandCartonGroups(it.cartonGroups),
                    },
            };
          }
          return { productId: it.productId, quantity: Number(it.quantity), notes: it.notes || null };
        }),
      });
      toast.success("Stock received successfully");
      setSupplierId("");
      setInvoiceNumber("");
      setNotes("");
      setItems([emptyLine()]);
      loadRecent();
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to receive stock");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Stock In</h1>
        <p className="text-sm text-slate-500 mt-1">Record stock received from a supplier</p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Supplier" hint="Optional">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Invoice / Reference Number" hint="Optional">
              <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
            </Field>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">Products Received</label>
            {items.map((item, idx) => {
              const product = productFor(item.productId);
              const isCarton = product?.trackingMode === "CARTON";
              const total = lineTotal(item, product);

              return (
                <div key={idx} className="border border-slate-100 rounded-lg p-3 space-y-3">
                  <div className="grid sm:grid-cols-12 gap-2 items-start">
                    <div className="sm:col-span-6">
                      <Select value={item.productId} onChange={(e) => updateItem(idx, { productId: e.target.value })}>
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) {p.trackingMode === "CARTON" ? "— carton" : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {!isCarton ? (
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          min={1}
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                        />
                      </div>
                    ) : null}
                    <div className={isCarton ? "sm:col-span-4" : "sm:col-span-2"}>
                      <Input
                        placeholder="Notes (optional)"
                        value={item.notes}
                        onChange={(e) => updateItem(idx, { notes: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-between gap-2">
                      {product && !isCarton ? (
                        <p className="text-xs text-slate-500">
                          {product.quantity} → <span className="font-medium text-emerald-700">{product.quantity + total}</span>
                        </p>
                      ) : (
                        <span />
                      )}
                      {items.length > 1 ? (
                        <button type="button" onClick={() => removeItem(idx)} className="text-rose-500 text-xs font-medium">
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {isCarton ? (
                    <div className="bg-indigo-50/50 border border-indigo-100 rounded-lg p-3 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                        <Boxes className="h-3.5 w-3.5" /> Carton Entry
                      </div>
                      <div className="flex items-center gap-4 text-sm">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            checked={item.cartonMode === "SAME"}
                            onChange={() => updateItem(idx, { cartonMode: "SAME" })}
                          />
                          Same quantity per carton
                        </label>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="radio"
                            checked={item.cartonMode === "DIFFERENT"}
                            onChange={() => updateItem(idx, { cartonMode: "DIFFERENT" })}
                          />
                          Different quantity per carton
                        </label>
                      </div>

                      {item.cartonMode === "SAME" ? (
                        <div className="grid sm:grid-cols-2 gap-3">
                          <Field label="Number of Cartons">
                            <Input
                              type="number"
                              min={1}
                              value={item.cartonCount}
                              onChange={(e) => updateItem(idx, { cartonCount: e.target.value })}
                            />
                          </Field>
                          <Field label="Pieces Per Carton">
                            <Input
                              type="number"
                              min={1}
                              value={item.piecesPerCarton}
                              onChange={(e) => updateItem(idx, { piecesPerCarton: e.target.value })}
                            />
                          </Field>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs text-slate-500">
                            Group cartons by size — e.g. 50 cartons of 500 pcs, then 10 cartons of 250 pcs.
                          </p>
                          {item.cartonGroups.map((g, gi) => {
                            const groupTotal = (Number(g.cartonCount) || 0) * (Number(g.piecesPerCarton) || 0);
                            return (
                              <div key={gi} className="flex items-center gap-2">
                                <div className="w-24 shrink-0">
                                  <Input
                                    type="number"
                                    min={1}
                                    placeholder="Cartons"
                                    value={g.cartonCount}
                                    onChange={(e) => {
                                      const next = [...item.cartonGroups];
                                      next[gi] = { ...next[gi], cartonCount: e.target.value };
                                      updateItem(idx, { cartonGroups: next });
                                    }}
                                  />
                                </div>
                                <span className="text-xs text-slate-500 shrink-0">cartons of</span>
                                <Input
                                  type="number"
                                  min={1}
                                  placeholder="Pieces per carton"
                                  value={g.piecesPerCarton}
                                  onChange={(e) => {
                                    const next = [...item.cartonGroups];
                                    next[gi] = { ...next[gi], piecesPerCarton: e.target.value };
                                    updateItem(idx, { cartonGroups: next });
                                  }}
                                />
                                <span className="text-xs text-slate-500 w-24 shrink-0 text-right">
                                  {groupTotal > 0 ? `= ${groupTotal.toLocaleString()} pcs` : ""}
                                </span>
                                {item.cartonGroups.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateItem(idx, { cartonGroups: item.cartonGroups.filter((_, i2) => i2 !== gi) })
                                    }
                                    className="text-slate-400 hover:text-rose-500"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                ) : null}
                              </div>
                            );
                          })}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              updateItem(idx, {
                                cartonGroups: [...item.cartonGroups, { cartonCount: "", piecesPerCarton: "" }],
                              })
                            }
                          >
                            <Plus className="h-3.5 w-3.5" /> Add another carton size
                          </Button>
                        </div>
                      )}

                      {product && total > 0 ? (
                        <div className="text-sm bg-white rounded-md px-3 py-2 border border-indigo-100">
                          Total Cartons:{" "}
                          <span className="font-semibold">
                            {item.cartonMode === "SAME"
                              ? Number(item.cartonCount) || 0
                              : item.cartonGroups.reduce((sum, g) => sum + (Number(g.cartonCount) || 0), 0)}
                          </span>{" "}
                          — Total Pieces: <span className="font-semibold">{total.toLocaleString()}</span> — New stock:{" "}
                          <span className="font-semibold text-emerald-700">{(product.quantity + total).toLocaleString()}</span>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <Button type="button" variant="secondary" size="sm" onClick={addItem}>
              <Plus className="h-3.5 w-3.5" /> Add another product
            </Button>
          </div>

          <Field label="Notes" hint="Optional">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : "Receive Stock"}
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Recent Stock-In Transactions</h2>
        <Card>
          {loadingRecent ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Spinner className="mr-2" /> Loading...
            </div>
          ) : recent.length === 0 ? (
            <EmptyState title="No stock-in transactions yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((t) => (
                <li key={t.id} className="px-5 py-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{t.referenceNumber}</span>
                    <span className="text-xs text-slate-400">{format(new Date(t.createdAt), "d MMM yyyy, HH:mm")}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    By {t.performedBy.name}
                    {t.supplier ? ` from ${t.supplier.name}` : ""}
                    {t.invoiceNumber ? ` — Invoice ${t.invoiceNumber}` : ""}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-1 gap-y-1 items-center">
                    {t.items.map((i, ii) => (
                      <span key={ii} className="inline-flex items-center gap-1">
                        {i.product.name}: {i.previousQuantity} → {i.newQuantity} {i.product.unit}
                        {i.unit === "CARTON" ? <Badge tone="blue">carton</Badge> : null}
                        {ii < t.items.length - 1 ? "," : ""}
                      </span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
