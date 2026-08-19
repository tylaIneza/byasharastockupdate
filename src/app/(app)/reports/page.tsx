"use client";

import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { apiGet, apiPost } from "@/lib/api-client";
import { generatePdfReport, getPdfReportBase64, type PdfReportOptions } from "@/lib/pdf";
import { useMe } from "@/lib/use-me";
import { EmailReportModal } from "@/components/EmailReportModal";
import { Button, Card, Field, Input } from "@/components/ui";
import { FileDown, Mail } from "lucide-react";
import type { HistoryRow } from "@/lib/types/history";

interface Product {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  minStockLevel: number;
  status: string;
  category: { name: string } | null;
  supplier: { name: string } | null;
}

interface ReportDef {
  key: string;
  label: string;
  description: string;
  build: () => Promise<{ options: PdfReportOptions; filenamePrefix: string }>;
}

export default function ReportsPage() {
  const { me } = useMe();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [emailTarget, setEmailTarget] = useState<ReportDef | null>(null);

  async function buildCurrentInventory() {
    const res = await apiGet<{ items: Product[] }>("/api/products?pageSize=1000");
    return {
      filenamePrefix: "inventory",
      options: {
        title: "Current Inventory Report",
        columns: [
          { header: "Product", key: "name" },
          { header: "SKU", key: "sku" },
          { header: "Category", key: "category" },
          { header: "Supplier", key: "supplier" },
          { header: "Quantity", key: "quantity", align: "right" as const },
          { header: "Min Stock", key: "minStock", align: "right" as const },
          { header: "Status", key: "stockStatus" },
        ],
        rows: res.items.map((p) => ({
          name: p.name,
          sku: p.sku,
          category: p.category?.name || "-",
          supplier: p.supplier?.name || "-",
          quantity: `${p.quantity} ${p.unit}`,
          minStock: `${p.minStockLevel} ${p.unit}`,
          stockStatus: p.quantity <= 0 ? "Out of Stock" : p.quantity <= p.minStockLevel ? "Low Stock" : "In Stock",
        })),
      },
    };
  }

  function buildStockStatus(stockStatus: "LOW_STOCK" | "OUT_OF_STOCK") {
    return async () => {
      const res = await apiGet<{ items: Product[] }>(`/api/products?pageSize=1000&stockStatus=${stockStatus}`);
      return {
        filenamePrefix: stockStatus.toLowerCase(),
        options: {
          title: stockStatus === "LOW_STOCK" ? "Low Stock Report" : "Out of Stock Report",
          columns: [
            { header: "Product", key: "name" },
            { header: "SKU", key: "sku" },
            { header: "Quantity", key: "quantity", align: "right" as const },
            { header: "Min Stock", key: "minStock", align: "right" as const },
          ],
          rows: res.items.map((p) => ({
            name: p.name,
            sku: p.sku,
            quantity: `${p.quantity} ${p.unit}`,
            minStock: `${p.minStockLevel} ${p.unit}`,
          })),
        },
      };
    };
  }

  function buildMovement(type: "STOCK_IN" | "STOCK_OUT" | "ADJUSTMENT" | "") {
    return async () => {
      const params = new URLSearchParams({ pageSize: "1000" });
      if (type) params.set("type", type);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await apiGet<{ items: HistoryRow[] }>(`/api/stock-history?${params.toString()}`);
      const label =
        type === "STOCK_IN" ? "Stock Received Report" : type === "STOCK_OUT" ? "Stock Issued Report" : type === "ADJUSTMENT" ? "Adjustments Report" : "All Stock Movements Report";
      return {
        filenamePrefix: `${(type || "movement").toLowerCase()}-report`,
        options: {
          title: label,
          filters: [
            ...(from ? [{ label: "From", value: from }] : []),
            ...(to ? [{ label: "To", value: to }] : []),
          ],
          columns: [
            { header: "Reference", key: "reference" },
            { header: "Type", key: "type" },
            { header: "Unit", key: "unit" },
            { header: "Product", key: "product" },
            { header: "Before", key: "before", align: "right" as const },
            { header: "Changed", key: "changed", align: "right" as const },
            { header: "After", key: "after", align: "right" as const },
            { header: "By", key: "by" },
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
            status: r.status,
            date: format(new Date(r.createdAt), "d MMM yyyy HH:mm"),
          })),
        },
      };
    };
  }

  async function buildUserActivity() {
    const params = new URLSearchParams({ pageSize: "200" });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const res = await apiGet<{ items: { userName: string; action: string; entityType: string; entityId: string | null; createdAt: string }[] }>(
      `/api/audit-logs?${params.toString()}`
    );
    return {
      filenamePrefix: "user-activity",
      options: {
        title: "User Activity Report",
        filters: [
          ...(from ? [{ label: "From", value: from }] : []),
          ...(to ? [{ label: "To", value: to }] : []),
        ],
        columns: [
          { header: "User", key: "user" },
          { header: "Action", key: "action" },
          { header: "Entity", key: "entity" },
          { header: "Date", key: "date" },
        ],
        rows: res.items.map((a) => ({
          user: a.userName,
          action: a.action,
          entity: a.entityType + (a.entityId ? ` #${a.entityId.slice(0, 8)}` : ""),
          date: format(new Date(a.createdAt), "d MMM yyyy HH:mm"),
        })),
      },
    };
  }

  const inventoryReports: ReportDef[] = [
    { key: "inventory", label: "Current Inventory", description: "Every active product with its stock level right now.", build: buildCurrentInventory },
    { key: "LOW_STOCK", label: "Low Stock", description: "Products at or below their minimum stock level.", build: buildStockStatus("LOW_STOCK") },
    { key: "OUT_OF_STOCK", label: "Out of Stock", description: "Products with zero units remaining.", build: buildStockStatus("OUT_OF_STOCK") },
  ];

  const movementReports: ReportDef[] = [
    { key: "STOCK_IN", label: "Stock Received", description: "Every stock-in transaction.", build: buildMovement("STOCK_IN") },
    { key: "STOCK_OUT", label: "Stock Issued", description: "Every stock-out transaction, including pending/rejected.", build: buildMovement("STOCK_OUT") },
    { key: "ADJUSTMENT", label: "Adjustments", description: "Damaged, lost, expired, returned, and corrected stock.", build: buildMovement("ADJUSTMENT") },
    { key: "all", label: "All Movements", description: "Stock-in, stock-out, and adjustments combined.", build: buildMovement("") },
    { key: "activity", label: "User Activity", description: "Who did what and when (admin/manager only).", build: buildUserActivity },
  ];

  async function handleDownload(def: ReportDef) {
    setLoading(def.key);
    try {
      const { options, filenamePrefix } = await def.build();
      generatePdfReport({ ...options, filename: `${filenamePrefix}-${format(new Date(), "yyyyMMdd")}.pdf` });
      toast.success(`${def.label} downloaded`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate report");
    } finally {
      setLoading(null);
    }
  }

  async function handleEmail(def: ReportDef, email: string) {
    const { options, filenamePrefix } = await def.build();
    const pdfBase64 = getPdfReportBase64(options);
    await apiPost("/api/reports/email", {
      to: email,
      reportTitle: options.title,
      filename: `${filenamePrefix}-${format(new Date(), "yyyyMMdd")}.pdf`,
      pdfBase64,
    });
    toast.success(`${def.label} emailed to ${email}`);
  }

  function ReportCard({ def }: { def: ReportDef }) {
    return (
      <Card className="p-5 flex flex-col justify-between">
        <div>
          <p className="text-sm font-semibold text-slate-900">{def.label}</p>
          <p className="text-xs text-slate-500 mt-1">{def.description}</p>
        </div>
        <div className="flex items-center gap-2 mt-4">
          <Button size="sm" variant="secondary" disabled={loading === def.key} onClick={() => handleDownload(def)}>
            <FileDown className="h-3.5 w-3.5" /> {loading === def.key ? "Generating..." : "Download"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEmailTarget(def)}>
            <Mail className="h-3.5 w-3.5" /> Email
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Download a report as PDF, or send it straight to an email address.</p>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-slate-900 mb-1">Inventory Snapshot</h2>
        <p className="text-xs text-slate-400 mb-3">Shows the current state — no date range needed.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {inventoryReports.map((r) => (
            <ReportCard key={r.key} def={r} />
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-sm font-semibold text-slate-900">Activity Over Time</h2>
        </div>
        <p className="text-xs text-slate-400 mb-3">
          Optionally narrow these to a date range below — leave blank for all-time.
        </p>
        <Card className="p-4 mb-4">
          <div className="grid sm:grid-cols-2 gap-4 max-w-md">
            <Field label="From date">
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To date">
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        </Card>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {movementReports.map((r) => (
            <ReportCard key={r.key} def={r} />
          ))}
        </div>
      </div>

      <EmailReportModal
        open={!!emailTarget}
        onClose={() => setEmailTarget(null)}
        reportLabel={emailTarget?.label || ""}
        defaultEmail={me?.user.email}
        onSend={(email) => handleEmail(emailTarget!, email)}
      />
    </div>
  );
}
