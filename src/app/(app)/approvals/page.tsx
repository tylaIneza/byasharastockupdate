"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPost } from "@/lib/api-client";
import { Button, Card, EmptyState, Spinner, Modal, Textarea, Field } from "@/components/ui";

interface StockOutTx {
  id: string;
  referenceNumber: string;
  reason: string | null;
  notes: string | null;
  createdAt: string;
  performedBy: { name: string };
  supervisor: { name: string } | null;
  items: { productId: string; changeQuantity: number; previousQuantity: number; product: { name: string; unit: string; quantity: number } }[];
}
interface Adjustment {
  id: string;
  referenceNumber: string;
  adjustmentType: string;
  reason: string;
  createdAt: string;
  adjustmentQty: number;
  performedBy: { name: string };
  product: { name: string; unit: string; quantity: number };
}

export default function ApprovalsPage() {
  const [stockOuts, setStockOuts] = useState<StockOutTx[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectTarget, setRejectTarget] = useState<{ type: "stockOut" | "adjustment"; id: string; ref: string } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const [so, adj] = await Promise.all([
      apiGet<{ items: StockOutTx[] }>("/api/stock-out?status=PENDING&pageSize=100"),
      apiGet<{ items: Adjustment[] }>("/api/adjustments?status=PENDING&pageSize=100"),
    ]);
    setStockOuts(so.items);
    setAdjustments(adj.items);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(type: "stockOut" | "adjustment", id: string, decision: "APPROVED" | "REJECTED", reason?: string) {
    setBusy(id);
    try {
      const url =
        type === "stockOut" ? `/api/stock-out/${id}/decision` : `/api/adjustments/${id}/decision`;
      await apiPost(url, { decision, rejectionReason: reason });
      toast.success(decision === "APPROVED" ? "Approved and stock updated" : "Rejected");
      setRejectTarget(null);
      setRejectionReason("");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to process decision");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Spinner className="mr-2" /> Loading approvals...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Approvals</h1>
        <p className="text-sm text-slate-500 mt-1">Pending stock-out requests and adjustments awaiting your decision</p>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Pending Stock-Out Requests ({stockOuts.length})</h2>
        {stockOuts.length === 0 ? (
          <Card>
            <EmptyState title="No pending stock-out requests" />
          </Card>
        ) : (
          <div className="space-y-3">
            {stockOuts.map((t) => (
              <Card key={t.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{t.referenceNumber}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Requested by {t.performedBy.name} — {format(new Date(t.createdAt), "d MMM yyyy, HH:mm")}
                    </p>
                    <p className="text-xs text-slate-500">
                      Supervisor: {t.supervisor?.name || "—"} — Reason: {t.reason}
                    </p>
                    <ul className="mt-2 space-y-1">
                      {t.items.map((i, idx) => {
                        const insufficient = i.product.quantity < i.changeQuantity;
                        return (
                          <li key={idx} className={`text-xs ${insufficient ? "text-rose-600 font-medium" : "text-slate-600"}`}>
                            {i.product.name}: currently {i.product.quantity} {i.product.unit}, requesting{" "}
                            {i.changeQuantity} {i.product.unit}
                            {insufficient ? " — insufficient stock" : ""}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      disabled={busy === t.id}
                      onClick={() => decide("stockOut", t.id, "APPROVED")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy === t.id}
                      onClick={() => setRejectTarget({ type: "stockOut", id: t.id, ref: t.referenceNumber })}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Pending Adjustments ({adjustments.length})</h2>
        {adjustments.length === 0 ? (
          <Card>
            <EmptyState title="No pending adjustments" />
          </Card>
        ) : (
          <div className="space-y-3">
            {adjustments.map((a) => (
              <Card key={a.id} className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900">{a.referenceNumber}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {a.adjustmentType} by {a.performedBy.name} — {format(new Date(a.createdAt), "d MMM yyyy, HH:mm")}
                    </p>
                    <p className="text-xs text-slate-500">Reason: {a.reason}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {a.product.name}: currently {a.product.quantity} {a.product.unit}, adjustment{" "}
                      {a.adjustmentQty > 0 ? "+" : ""}
                      {a.adjustmentQty} {a.product.unit}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" disabled={busy === a.id} onClick={() => decide("adjustment", a.id, "APPROVED")}>
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy === a.id}
                      onClick={() => setRejectTarget({ type: "adjustment", id: a.id, ref: a.referenceNumber })}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        title={`Reject ${rejectTarget?.ref || ""}`}
      >
        <div className="space-y-4">
          <Field label="Rejection Reason" hint="Optional but recommended">
            <Textarea rows={3} value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() =>
                rejectTarget && decide(rejectTarget.type, rejectTarget.id, "REJECTED", rejectionReason || undefined)
              }
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
