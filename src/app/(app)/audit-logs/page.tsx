"use client";

import { useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { apiGet } from "@/lib/api-client";
import { Input, Card, EmptyState, Spinner, Button } from "@/components/ui";

interface AuditLogItem {
  id: string;
  userName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export default function AuditLogsPage() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 50, total: 0, totalPages: 1 });
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (action) params.set("action", action);
    if (entityType) params.set("entityType", entityType);
    params.set("page", String(page));
    try {
      const res = await apiGet<{ items: AuditLogItem[]; pagination: typeof pagination }>(
        `/api/audit-logs?${params.toString()}`
      );
      setItems(res.items);
      setPagination(res.pagination);
    } finally {
      setLoading(false);
    }
  }, [action, entityType, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Audit Logs</h1>
        <p className="text-sm text-slate-500 mt-1">Immutable record of every sensitive action in the system</p>
      </div>

      <Card className="p-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Input placeholder="Filter by action (e.g. CREATE_PRODUCT)" value={action} onChange={(e) => { setPage(1); setAction(e.target.value); }} />
          <Input placeholder="Filter by entity type (e.g. Product)" value={entityType} onChange={(e) => { setPage(1); setEntityType(e.target.value); }} />
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Spinner className="mr-2" /> Loading...
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="No audit log entries found" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{log.userName}</td>
                  <td className="px-4 py-3 text-slate-600">{log.action}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {log.entityType}
                    {log.entityId ? <span className="text-slate-400"> #{log.entityId.slice(0, 8)}</span> : null}
                  </td>
                  <td className="px-4 py-3 text-slate-400">{log.ipAddress || "—"}</td>
                  <td className="px-4 py-3 text-slate-500">{format(new Date(log.createdAt), "d MMM yyyy HH:mm:ss")}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
              <Button variant="secondary" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
