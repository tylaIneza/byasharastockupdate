"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPost } from "@/lib/api-client";
import { formatCartonAmount } from "@/lib/carton-format";
import { useMe } from "@/lib/use-me";
import { Plus, ShieldCheck, Zap, Boxes } from "lucide-react";
import { Button, Input, Select, Textarea, Field, Card, EmptyState, Spinner, statusBadge, Badge } from "@/components/ui";

interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  trackingMode: "PIECE" | "CARTON";
}
interface UserOption {
  id: string;
  name: string;
  role: string;
}
interface Lot {
  id: string;
  lotNumber: string;
  originalQuantity: number;
  remainingQuantity: number;
  status: "FULL" | "PARTIALLY_USED" | "EMPTY";
}
interface LineItem {
  productId: string;
  quantity: string;
  notes: string;
  // Carton-tracked products only:
  cartonUnit: "PIECE" | "CARTON";
  pieceQuantity: string;
  selectedLotIds: string[];
  availableLots: Lot[] | null;
  lotsLoading: boolean;
}
interface StockOutTransaction {
  id: string;
  referenceNumber: string;
  status: string;
  reason: string | null;
  createdAt: string;
  performedBy: { name: string };
  supervisor: { name: string } | null;
  items: { previousQuantity: number; changeQuantity: number; newQuantity: number; unit: "PIECE" | "CARTON" | null; product: { name: string; unit: string } }[];
}

function emptyLine(): LineItem {
  return {
    productId: "",
    quantity: "",
    notes: "",
    cartonUnit: "CARTON",
    pieceQuantity: "",
    selectedLotIds: [],
    availableLots: null,
    lotsLoading: false,
  };
}

/** Pure client-side preview of what the server's FIFO allocation will do —
 * lots must already be sorted oldest-first (the API returns them that way). */
function previewFifo(lots: Lot[], requested: number) {
  const lines: { lotNumber: string; quantityTaken: number; isFullCarton: boolean }[] = [];
  let remaining = requested;
  for (const lot of lots) {
    if (remaining <= 0) break;
    const take = Math.min(lot.remainingQuantity, remaining);
    if (take > 0) lines.push({ lotNumber: lot.lotNumber, quantityTaken: take, isFullCarton: take === lot.originalQuantity });
    remaining -= take;
  }
  return { lines, unmet: Math.max(0, remaining) };
}

export default function StockOutPage() {
  const { me } = useMe();
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [recent, setRecent] = useState<StockOutTransaction[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const [reason, setReason] = useState("");
  const [supervisorId, setSupervisorId] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<LineItem[]>([emptyLine()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRecent() {
    setLoadingRecent(true);
    const res = await apiGet<{ items: StockOutTransaction[] }>("/api/stock-out?pageSize=10&mine=true");
    setRecent(res.items);
    setLoadingRecent(false);
  }

  async function loadProducts() {
    const r = await apiGet<{ items: Product[] }>("/api/products?pageSize=500&status=ACTIVE");
    setProducts(r.items);
  }

  useEffect(() => {
    loadProducts();
    apiGet<{ users: UserOption[] }>("/api/users").then((r) => setUsers(r.users));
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

  async function selectProduct(idx: number, productId: string) {
    updateItem(idx, {
      productId,
      quantity: "",
      pieceQuantity: "",
      selectedLotIds: [],
      availableLots: null,
    });
    const product = productFor(productId);
    if (product?.trackingMode === "CARTON") {
      updateItem(idx, { lotsLoading: true });
      try {
        const res = await apiGet<{ lots: Lot[] }>(`/api/products/${productId}/lots`);
        updateItem(idx, { availableLots: res.lots, lotsLoading: false });
      } catch {
        updateItem(idx, { lotsLoading: false });
        toast.error("Failed to load cartons for this product");
      }
    }
  }

  function toggleLot(idx: number, lotId: string) {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const selected = it.selectedLotIds.includes(lotId)
          ? it.selectedLotIds.filter((id) => id !== lotId)
          : [...it.selectedLotIds, lotId];
        return { ...it, selectedLotIds: selected };
      })
    );
  }

  function lineIsValid(item: LineItem, product: Product | undefined): boolean {
    if (!product || !item.productId) return false;
    if (product.trackingMode === "CARTON") {
      if (item.cartonUnit === "CARTON") return item.selectedLotIds.length > 0;
      return Number(item.pieceQuantity) > 0;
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
    if (!supervisorId) {
      setError("Please select a supervisor.");
      return;
    }
    for (const it of validItems) {
      const p = productFor(it.productId)!;
      if (p.trackingMode === "PIECE" && Number(it.quantity) > p.quantity) {
        setError(`Only ${p.quantity} ${p.unit} of "${p.name}" available, but ${it.quantity} were requested.`);
        return;
      }
      if (p.trackingMode === "CARTON" && it.cartonUnit === "PIECE") {
        const available = (it.availableLots || []).reduce((s, l) => s + l.remainingQuantity, 0);
        if (Number(it.pieceQuantity) > available) {
          setError(`Only ${available} ${p.unit} of "${p.name}" available, but ${it.pieceQuantity} were requested.`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await apiPost<{ transaction: { status: string; referenceNumber: string } }>("/api/stock-out", {
        reason,
        supervisorId,
        notes: notes || null,
        items: validItems.map((it) => {
          const product = productFor(it.productId)!;
          if (product.trackingMode === "CARTON") {
            return {
              productId: it.productId,
              notes: it.notes || null,
              cartonOut:
                it.cartonUnit === "CARTON"
                  ? { unit: "CARTON", lotIds: it.selectedLotIds }
                  : { unit: "PIECE", pieceQuantity: Number(it.pieceQuantity) },
            };
          }
          return { productId: it.productId, quantity: Number(it.quantity), notes: it.notes || null };
        }),
      });
      if (res.transaction.status === "PENDING") {
        toast.success(`${res.transaction.referenceNumber} submitted for approval`);
      } else {
        toast.success(`${res.transaction.referenceNumber} completed — stock updated`);
      }
      setReason("");
      setSupervisorId("");
      setNotes("");
      setItems([emptyLine()]);
      loadRecent();
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit stock-out");
    } finally {
      setSubmitting(false);
    }
  }

  const requiresApproval = me && !me.permissions.canStockOutDirectly;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Stock Out</h1>
        <p className="text-sm text-slate-500 mt-1">Issue stock for use, and see exactly what remains before you submit.</p>
      </div>

      {me ? (
        <div
          className={`flex items-center gap-2 text-sm rounded-lg px-4 py-2.5 ${
            requiresApproval ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-emerald-50 text-emerald-800 border border-emerald-200"
          }`}
        >
          {requiresApproval ? <ShieldCheck className="h-4 w-4 shrink-0" /> : <Zap className="h-4 w-4 shrink-0" />}
          {requiresApproval
            ? "Your requests need manager/admin approval — stock won't be deducted until approved."
            : "You can issue stock directly — it will be deducted immediately, no approval needed."}
        </div>
      ) : null}

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">1. Which products, and how much?</label>
            {items.map((item, idx) => {
              const product = productFor(item.productId);
              const isCarton = product?.trackingMode === "CARTON";
              const qty = Number(item.quantity) || 0;
              const after = product ? product.quantity - qty : null;
              const insufficient = product && qty > product.quantity;

              const selectedTotal = (item.availableLots || [])
                .filter((l) => item.selectedLotIds.includes(l.id))
                .reduce((s, l) => s + l.remainingQuantity, 0);
              const fifo = item.availableLots ? previewFifo(item.availableLots, Number(item.pieceQuantity) || 0) : null;

              return (
                <div key={idx} className="border border-slate-200 rounded-lg p-3 space-y-3">
                  <div className="grid sm:grid-cols-12 gap-2 items-start">
                    <div className={isCarton ? "sm:col-span-6" : "sm:col-span-5"}>
                      <Select value={item.productId} onChange={(e) => selectProduct(idx, e.target.value)}>
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) — {p.quantity} {p.unit} available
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
                    <div className={isCarton ? "sm:col-span-4" : "sm:col-span-3"}>
                      <Input
                        placeholder="Notes (optional)"
                        value={item.notes}
                        onChange={(e) => updateItem(idx, { notes: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      {items.length > 1 ? (
                        <button type="button" onClick={() => removeItem(idx)} className="text-rose-500 text-xs font-medium hover:text-rose-600">
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {product && !isCarton && qty > 0 ? (
                    <div className={`text-sm rounded-md px-3 py-2 ${insufficient ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-700"}`}>
                      {product.quantity} {product.unit} → <span className="font-semibold">{after} {product.unit}</span>
                      {insufficient ? ` — only ${product.quantity} ${product.unit} available` : ""}
                    </div>
                  ) : null}

                  {isCarton ? (
                    <div className="bg-indigo-50/50 border border-indigo-100 rounded-lg p-3 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                          <Boxes className="h-3.5 w-3.5" /> Carton Selection
                        </div>
                        <div className="flex items-center gap-3 text-sm">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              checked={item.cartonUnit === "CARTON"}
                              onChange={() => updateItem(idx, { cartonUnit: "CARTON" })}
                            />
                            By carton
                          </label>
                          <label className="flex items-center gap-1.5">
                            <input
                              type="radio"
                              checked={item.cartonUnit === "PIECE"}
                              onChange={() => updateItem(idx, { cartonUnit: "PIECE" })}
                            />
                            By piece
                          </label>
                        </div>
                      </div>

                      {item.lotsLoading ? (
                        <div className="flex items-center gap-2 text-sm text-slate-400 py-2">
                          <Spinner /> Loading cartons...
                        </div>
                      ) : !item.availableLots || item.availableLots.length === 0 ? (
                        <p className="text-sm text-slate-400">No cartons with stock available for this product.</p>
                      ) : item.cartonUnit === "CARTON" ? (
                        <div className="space-y-1.5">
                          <div className="max-h-48 overflow-y-auto space-y-1">
                            {item.availableLots.map((lot) => (
                              <label
                                key={lot.id}
                                className="flex items-center justify-between gap-2 bg-white rounded-md border border-slate-200 px-3 py-2 text-sm cursor-pointer hover:border-indigo-300"
                              >
                                <span className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={item.selectedLotIds.includes(lot.id)}
                                    onChange={() => toggleLot(idx, lot.id)}
                                  />
                                  {lot.lotNumber}
                                </span>
                                <span className="flex items-center gap-2 text-slate-500">
                                  {formatCartonAmount(lot.remainingQuantity, lot.status === "FULL", product?.unit || "pcs")}
                                  {lot.status === "PARTIALLY_USED" ? <Badge tone="yellow">Partial</Badge> : null}
                                </span>
                              </label>
                            ))}
                          </div>
                          {item.selectedLotIds.length > 0 ? (
                            <div className="text-sm bg-white rounded-md px-3 py-2 border border-indigo-100">
                              Selected: <span className="font-semibold">{item.selectedLotIds.length}</span> carton(s) —{" "}
                              <span className="font-semibold">{selectedTotal.toLocaleString()}</span> {product?.unit}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <Field label="Quantity to Issue" hint={`Available: ${(item.availableLots || []).reduce((s, l) => s + l.remainingQuantity, 0).toLocaleString()} ${product?.unit}`}>
                            <Input
                              type="number"
                              min={1}
                              value={item.pieceQuantity}
                              onChange={(e) => updateItem(idx, { pieceQuantity: e.target.value })}
                            />
                          </Field>
                          {fifo && Number(item.pieceQuantity) > 0 ? (
                            <div
                              className={`text-sm rounded-md px-3 py-2 border ${
                                fifo.unmet > 0 ? "bg-rose-50 text-rose-700 border-rose-100" : "bg-white border-indigo-100 text-slate-700"
                              }`}
                            >
                              {fifo.unmet > 0 ? (
                                <p>Insufficient stock — {fifo.unmet} {product?.unit} short.</p>
                              ) : (
                                <>
                                  <p className="font-medium mb-1">Allocation preview (oldest cartons first):</p>
                                  {fifo.lines.map((l, li) => (
                                    <p key={li}>
                                      {l.lotNumber} → {formatCartonAmount(l.quantityTaken, l.isFullCarton, product?.unit || "pcs")}
                                    </p>
                                  ))}
                                </>
                              )}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <Button type="button" variant="secondary" size="sm" onClick={addItem}>
              <Plus className="h-3.5 w-3.5" /> Add another product
            </Button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="2. Reason for stock-out">
              <Input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Issued for office use" />
            </Field>
            <Field label="3. Supervisor">
              <Select required value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)}>
                <option value="">Select supervisor...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role})
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Notes" hint="Optional">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : requiresApproval ? "Submit for Approval" : "Issue Stock"}
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Your Recent Stock-Out Requests</h2>
        <Card>
          {loadingRecent ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Spinner className="mr-2" /> Loading...
            </div>
          ) : recent.length === 0 ? (
            <EmptyState title="No stock-out requests yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((t) => (
                <li key={t.id} className="px-5 py-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{t.referenceNumber}</span>
                    <div className="flex items-center gap-2">
                      {statusBadge(t.status)}
                      <span className="text-xs text-slate-400">{format(new Date(t.createdAt), "d MMM yyyy, HH:mm")}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Supervisor: {t.supervisor?.name || "—"} — Reason: {t.reason}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 flex flex-wrap gap-x-1 items-center">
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
