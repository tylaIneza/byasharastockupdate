"use client";

import { Fragment, useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { FileDown, Mail, ChevronDown, ChevronRight, Boxes } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api-client";
import { generatePdfReport, getPdfReportBase64, type PdfReportOptions } from "@/lib/pdf";
import { formatCartonAmount } from "@/lib/carton-format";
import { useMe } from "@/lib/use-me";
import { EmailReportModal } from "@/components/EmailReportModal";
import { Button, Input, Select, Card, EmptyState, Spinner, statusBadge, Badge } from "@/components/ui";
import type { HistoryRow } from "@/lib/types/history";

interface CartonLine {
  lotNumber: string;
  quantity: number;
  isFullCarton: boolean;
}

interface UserOption {
  id: string;
  name: string;
}

export default function HistoryPage() {
  const { me } = useMe();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 25, total: 0, totalPages: 1 });
  const [users, setUsers] = useState<UserOption[]>([]);

  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [userId, setUserId] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cartonLines, setCartonLines] = useState<Record<string, CartonLine[]>>({});
  const [cartonUnits, setCartonUnits] = useState<Record<string, string>>({});
  const [cartonLoading, setCartonLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    if (userId) params.set("userId", userId);
    if (referenceNumber) params.set("referenceNumber", referenceNumber);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(page));
    const res = await apiGet<{ items: HistoryRow[]; pagination: typeof pagination }>(
      `/api/stock-history?${params.toString()}`
    );
    setRows(res.items);
    setPagination(res.pagination);
    setLoading(false);
  }, [type, status, userId, referenceNumber, from, to, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    apiGet<{ users: UserOption[] }>("/api/users").then((r) => setUsers(r.users));
  }, []);

  async function buildHistoryReport(): Promise<PdfReportOptions> {
    // Export the full filtered result set, not just the current page.
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (status) params.set("status", status);
    if (userId) params.set("userId", userId);
    if (referenceNumber) params.set("referenceNumber", referenceNumber);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("pageSize", "1000");

    const res = await apiGet<{ items: HistoryRow[] }>(`/api/stock-history?${params.toString()}`);

    return {
      title: "Stock Movement History",
      filters: [
        ...(type ? [{ label: "Type", value: type.replace("_", " ") }] : []),
        ...(status ? [{ label: "Status", value: status }] : []),
        ...(from ? [{ label: "From", value: from }] : []),
        ...(to ? [{ label: "To", value: to }] : []),
      ],
      columns: [
        { header: "Reference", key: "reference" },
        { header: "Type", key: "type" },
        { header: "Unit", key: "unit" },
        { header: "Product", key: "product" },
        { header: "Before", key: "before", align: "right" },
        { header: "Changed", key: "changed", align: "right" },
        { header: "After", key: "after", align: "right" },
        { header: "By", key: "by" },
        { header: "Supervisor", key: "supervisor" },
        { header: "Status", key: "status" },
        { header: "Date", key: "date" },
      ],
      rows: res.items.map((r) => ({
        reference: r.referenceNumber,
        type: r.transactionType.replace("_", " "),
        unit: r.unit ? r.unit.charAt(0) + r.unit.slice(1).toLowerCase() : "-",
        product: `${r.productName} (${r.sku})`,
        before: r.quantityBefore,
        changed: r.quantityChanged,
        after: r.quantityAfter,
        by: r.performedByName,
        supervisor: r.supervisorName || "-",
        status: r.status,
        date: format(new Date(r.createdAt), "d MMM yyyy HH:mm"),
      })),
    };
  }

  async function exportPdf() {
    setExporting(true);
    try {
      const options = await buildHistoryReport();
      generatePdfReport({ ...options, filename: `stock-history-${format(new Date(), "yyyyMMdd-HHmm")}.pdf` });
      toast.success("History report downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export report");
    } finally {
      setExporting(false);
    }
  }

  async function emailPdf(email: string) {
    const options = await buildHistoryReport();
    const pdfBase64 = getPdfReportBase64(options);
    await apiPost("/api/reports/email", {
      to: email,
      reportTitle: options.title,
      filename: `stock-history-${format(new Date(), "yyyyMMdd-HHmm")}.pdf`,
      pdfBase64,
    });
    toast.success(`History report emailed to ${email}`);
  }

  async function toggleExpand(row: HistoryRow) {
    if (expandedId === row.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(row.id);
    if (cartonLines[row.id]) return;
    setCartonLoading(row.id);
    try {
      const res = await apiGet<{ lines: CartonLine[]; unit: string }>(
        `/api/stock-history/cartons?transactionId=${row.transactionId}&productId=${row.productId}&type=${row.transactionType}`
      );
      setCartonLines((prev) => ({ ...prev, [row.id]: res.lines }));
      setCartonUnits((prev) => ({ ...prev, [row.id]: res.unit }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load carton details");
    } finally {
      setCartonLoading(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Stock Movement History</h1>
          <p className="text-sm text-slate-500 mt-1">Full audit trail of every stock change</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={exportPdf} disabled={exporting || pagination.total === 0}>
            <FileDown className="h-4 w-4" /> {exporting ? "Generating..." : "Export PDF"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setEmailModalOpen(true)}
            disabled={pagination.total === 0}
          >
            <Mail className="h-4 w-4" /> Email
          </Button>
        </div>
      </div>

      <Card className="p-4 space-y-3">
        <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Select value={type} onChange={(e) => { setPage(1); setType(e.target.value); }}>
            <option value="">All types</option>
            <option value="STOCK_IN">Stock In</option>
            <option value="STOCK_OUT">Stock Out</option>
            <option value="ADJUSTMENT">Adjustment</option>
          </Select>
          <Select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
          </Select>
          <Select value={userId} onChange={(e) => { setPage(1); setUserId(e.target.value); }}>
            <option value="">All users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
          <Input
            placeholder="Reference #"
            value={referenceNumber}
            onChange={(e) => { setPage(1); setReferenceNumber(e.target.value); }}
          />
          <Input type="date" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} />
          <Input type="date" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} />
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Spinner className="mr-2" /> Loading...
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title="No movements found" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                  <th className="px-4 py-3 w-8"></th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Before</th>
                  <th className="px-4 py-3 text-right">Changed</th>
                  <th className="px-4 py-3 text-right">After</th>
                  <th className="px-4 py-3">Performed By</th>
                  <th className="px-4 py-3">Supervisor</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const isCarton = r.unit === "CARTON";
                  const expanded = expandedId === r.id;
                  return (
                    <Fragment key={r.id}>
                      <tr
                        className={`hover:bg-slate-50 ${isCarton ? "cursor-pointer" : ""}`}
                        onClick={() => isCarton && toggleExpand(r)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {isCarton ? (expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />) : null}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <span className="inline-flex items-center gap-1.5">
                            {r.referenceNumber}
                            {isCarton ? <Boxes className="h-3.5 w-3.5 text-indigo-400" /> : null}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">{r.transactionType.replace("_", " ")}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {r.productName}
                          <span className="text-slate-400"> ({r.sku})</span>
                        </td>
                        <td className="px-4 py-3 text-right">{r.quantityBefore}</td>
                        <td className="px-4 py-3 text-right">{r.quantityChanged}</td>
                        <td className="px-4 py-3 text-right font-medium">{r.quantityAfter}</td>
                        <td className="px-4 py-3 text-slate-500">{r.performedByName}</td>
                        <td className="px-4 py-3 text-slate-500">{r.supervisorName || "—"}</td>
                        <td className="px-4 py-3">{statusBadge(r.status)}</td>
                        <td className="px-4 py-3 text-slate-500">{format(new Date(r.createdAt), "d MMM yyyy HH:mm")}</td>
                      </tr>
                      {expanded ? (
                        <tr className="bg-indigo-50/40">
                          <td></td>
                          <td colSpan={10} className="px-4 py-3">
                            {cartonLoading === r.id ? (
                              <div className="flex items-center gap-2 text-sm text-slate-400">
                                <Spinner /> Loading carton detail...
                              </div>
                            ) : cartonLines[r.id]?.length ? (
                              <div className="flex flex-wrap gap-2">
                                {cartonLines[r.id].map((c, ci) => (
                                  <Badge key={ci} tone="blue">
                                    {c.lotNumber} → {formatCartonAmount(c.quantity, c.isFullCarton, cartonUnits[r.id] || "pcs")}
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <p className="text-sm text-slate-400">No carton detail recorded.</p>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200">
            <p className="text-xs text-slate-500">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="space-x-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <EmailReportModal
        open={emailModalOpen}
        onClose={() => setEmailModalOpen(false)}
        reportLabel="Stock Movement History"
        defaultEmail={me?.user.email}
        onSend={emailPdf}
      />
    </div>
  );
}
