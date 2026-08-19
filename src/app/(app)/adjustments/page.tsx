"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPost } from "@/lib/api-client";
import { Button, Input, Select, Textarea, Field, Card, EmptyState, Spinner, statusBadge, Badge } from "@/components/ui";

interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
}
interface UserOption {
  id: string;
  name: string;
  role: string;
}
interface AdjustmentTx {
  id: string;
  referenceNumber: string;
  adjustmentType: string;
  status: string;
  reason: string;
  adjustmentQty: number;
  previousQuantity: number;
  newQuantity: number;
  createdAt: string;
  performedBy: { name: string };
  product: { name: string; unit: string };
}

// "direction" is fixed for most types so the user doesn't have to think
// about it — only Transfer/Correction/Other can genuinely go either way,
// so that's the only case where we ask.
const ADJUSTMENT_TYPES: {
  value: string;
  label: string;
  description: string;
  direction: "INCREASE" | "DECREASE" | null;
}[] = [
  { value: "DAMAGED", label: "Damaged", description: "Stock is broken or unusable", direction: "DECREASE" },
  { value: "LOST", label: "Lost / Missing", description: "Stock is missing, e.g. after a count", direction: "DECREASE" },
  { value: "EXPIRED", label: "Expired", description: "Stock passed its expiry date", direction: "DECREASE" },
  { value: "STOCK_OUT", label: "Manual Stock Out", description: "Remove stock outside the normal stock-out flow", direction: "DECREASE" },
  { value: "RETURN", label: "Return", description: "Stock came back and should be added again", direction: "INCREASE" },
  { value: "STOCK_IN", label: "Manual Stock In", description: "Add stock outside the normal stock-in flow", direction: "INCREASE" },
  { value: "TRANSFER", label: "Transfer", description: "Moved to/from another location", direction: null },
  { value: "CORRECTION", label: "Correction", description: "Fix a counting or data-entry mistake", direction: null },
  { value: "OTHER", label: "Other", description: "Any other reason", direction: null },
];

export default function AdjustmentsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [recent, setRecent] = useState<AdjustmentTx[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);

  const [productId, setProductId] = useState("");
  const [adjustmentType, setAdjustmentType] = useState("CORRECTION");
  const [manualDirection, setManualDirection] = useState<"INCREASE" | "DECREASE">("DECREASE");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [supervisorId, setSupervisorId] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadRecent() {
    setLoadingRecent(true);
    const res = await apiGet<{ items: AdjustmentTx[] }>("/api/adjustments?pageSize=10");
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

  const typeInfo = useMemo(
    () => ADJUSTMENT_TYPES.find((t) => t.value === adjustmentType) || ADJUSTMENT_TYPES[0],
    [adjustmentType]
  );
  const direction = typeInfo.direction ?? manualDirection;

  const product = products.find((p) => p.id === productId);
  const qty = Number(quantity) || 0;
  const after = product ? (direction === "INCREASE" ? product.quantity + qty : product.quantity - qty) : null;
  const insufficient = Boolean(direction === "DECREASE" && product && qty > product.quantity);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!productId) {
      setError("Select a product.");
      return;
    }
    if (qty <= 0) {
      setError("Enter a quantity greater than zero.");
      return;
    }
    if (insufficient && product) {
      setError(`Only ${product.quantity} ${product.unit} available — cannot decrease by ${qty}.`);
      return;
    }
    if (!reason.trim()) {
      setError("Enter a reason for this adjustment.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiPost<{ adjustment: { status: string; referenceNumber: string } }>("/api/adjustments", {
        productId,
        adjustmentType,
        direction,
        quantity: qty,
        reason,
        supervisorId: supervisorId || null,
        notes: notes || null,
      });
      toast.success(
        res.adjustment.status === "PENDING"
          ? `${res.adjustment.referenceNumber} submitted for approval`
          : `${res.adjustment.referenceNumber} completed`
      );
      setProductId("");
      setQuantity("");
      setReason("");
      setSupervisorId("");
      setNotes("");
      loadRecent();
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit adjustment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Stock Adjustments</h1>
        <p className="text-sm text-slate-500 mt-1">
          Use this for corrections outside the normal stock-in / stock-out flow — damaged, lost, expired, returned,
          transferred, or miscounted stock.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <Field label="1. Which product?">
            <Select required value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — {p.quantity} {p.unit} in stock
                </option>
              ))}
            </Select>
          </Field>

          <Field label="2. What happened?">
            <div className="grid sm:grid-cols-3 gap-2">
              {ADJUSTMENT_TYPES.map((t) => (
                <button
                  type="button"
                  key={t.value}
                  onClick={() => setAdjustmentType(t.value)}
                  className={`text-left rounded-lg border px-3 py-2 transition ${
                    adjustmentType === t.value
                      ? "border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900">{t.label}</p>
                  <p className="text-xs text-slate-500">{t.description}</p>
                </button>
              ))}
            </div>
          </Field>

          {typeInfo.direction === null ? (
            <Field label="3. Does this increase or decrease stock?">
              <Select value={manualDirection} onChange={(e) => setManualDirection(e.target.value as "INCREASE" | "DECREASE")}>
                <option value="DECREASE">Decrease stock (remove units)</option>
                <option value="INCREASE">Increase stock (add units)</option>
              </Select>
            </Field>
          ) : (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-1">3. This will:</p>
              <Badge tone={direction === "INCREASE" ? "green" : "red"}>
                {direction === "INCREASE" ? "Increase stock" : "Decrease stock"}
              </Badge>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <Field label="4. How many units?">
              <Input type="number" min={1} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </Field>
            {product && qty > 0 ? (
              <div className={`text-sm rounded-md px-3 py-2 ${insufficient ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-700"}`}>
                {product.quantity} {product.unit} → <span className="font-semibold">{after} {product.unit}</span>
                {insufficient ? ` — only ${product.quantity} ${product.unit} available` : ""}
              </div>
            ) : null}
          </div>

          <Field label="5. Reason">
            <Input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Box damaged during delivery" />
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Supervisor" hint="Optional">
              <Select value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)}>
                <option value="">None</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Notes" hint="Optional">
              <Textarea rows={1} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>

          {error ? <p className="text-sm text-rose-600">{error}</p> : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Adjustment"}
            </Button>
          </div>
        </form>
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Recent Adjustments</h2>
        <Card>
          {loadingRecent ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Spinner className="mr-2" /> Loading...
            </div>
          ) : recent.length === 0 ? (
            <EmptyState title="No adjustments yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((a) => (
                <li key={a.id} className="px-5 py-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-slate-900">{a.referenceNumber}</span>
                    <div className="flex items-center gap-2">
                      {statusBadge(a.status)}
                      <span className="text-xs text-slate-400">{format(new Date(a.createdAt), "d MMM yyyy, HH:mm")}</span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {ADJUSTMENT_TYPES.find((t) => t.value === a.adjustmentType)?.label || a.adjustmentType} by{" "}
                    {a.performedBy.name} — {a.reason}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {a.product.name}: {a.previousQuantity} → {a.newQuantity} {a.product.unit}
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
