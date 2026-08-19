"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPatch, apiPost } from "@/lib/api-client";
import { Button, Input, Card, Field, Badge, Spinner, EmptyState } from "@/components/ui";

interface RolePermission {
  id: string;
  role: string;
  canManageUsers: boolean;
  canManageProducts: boolean;
  canManageCategories: boolean;
  canManageSuppliers: boolean;
  canReceiveStock: boolean;
  canRequestStockOut: boolean;
  canStockOutDirectly: boolean;
  canApproveStockOut: boolean;
  canCreateAdjustments: boolean;
  canApproveAdjustments: boolean;
  canViewReports: boolean;
  canViewAuditLogs: boolean;
  canManageSettings: boolean;
}

const PERMISSION_KEYS: { key: keyof RolePermission; label: string }[] = [
  { key: "canManageProducts", label: "Manage products" },
  { key: "canManageCategories", label: "Manage categories" },
  { key: "canManageSuppliers", label: "Manage suppliers" },
  { key: "canReceiveStock", label: "Receive stock (stock-in)" },
  { key: "canRequestStockOut", label: "Request stock-out" },
  { key: "canStockOutDirectly", label: "Stock-out without approval" },
  { key: "canApproveStockOut", label: "Approve/reject stock-out" },
  { key: "canCreateAdjustments", label: "Create adjustments" },
  { key: "canApproveAdjustments", label: "Approve adjustments without review" },
  { key: "canViewReports", label: "View reports" },
  { key: "canViewAuditLogs", label: "View audit logs" },
  { key: "canManageUsers", label: "Manage users" },
  { key: "canManageSettings", label: "Manage settings" },
];

interface NotificationRecord {
  id: string;
  type: string;
  recipientEmail: string;
  subject: string;
  status: string;
  error: string | null;
  attempts: number;
  createdAt: string;
}

export default function SettingsPage() {
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [savingCompany, setSavingCompany] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [perms, company, notifs] = await Promise.all([
        apiGet<{ permissions: RolePermission[] }>("/api/settings/role-permissions"),
        apiGet<{ companyName: string }>("/api/settings/company"),
        apiGet<{ items: NotificationRecord[] }>("/api/notifications?pageSize=20"),
      ]);
      setPermissions(perms.permissions);
      setCompanyName(company.companyName);
      setNotifications(notifs.items);
    } catch {
      toast.error("You don't have permission to view settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function togglePermission(perm: RolePermission, key: keyof RolePermission) {
    if (perm.role === "ADMIN") return;
    const updated = { ...perm, [key]: !perm[key] };
    setPermissions((prev) => prev.map((p) => (p.role === perm.role ? updated : p)));
    try {
      await apiPatch("/api/settings/role-permissions", updated);
      toast.success(`Updated ${perm.role} permissions`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update permission");
      load();
    }
  }

  async function saveCompanyName() {
    setSavingCompany(true);
    try {
      await apiPatch("/api/settings/company", { companyName });
      toast.success("Company name updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update company name");
    } finally {
      setSavingCompany(false);
    }
  }

  async function retry(id: string) {
    setRetrying(id);
    try {
      await apiPost(`/api/notifications/${id}/retry`);
      toast.success("Notification re-sent");
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setRetrying(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Spinner className="mr-2" /> Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500 mt-1">Company info, role permissions, and email delivery status</p>
      </div>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Company Info</h2>
        <div className="flex items-end gap-3 max-w-md">
          <Field label="Company Name" >
            <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          </Field>
          <Button onClick={saveCompanyName} disabled={savingCompany}>
            {savingCompany ? "Saving..." : "Save"}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-1">Role Permissions</h2>
        <p className="text-xs text-slate-500 mb-4">Admin always has full access and cannot be changed here.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="py-2 pr-4">Permission</th>
                {permissions.map((p) => (
                  <th key={p.role} className="py-2 px-3 text-center">
                    {p.role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_KEYS.map(({ key, label }) => (
                <tr key={key}>
                  <td className="py-2 pr-4 text-slate-700">{label}</td>
                  {permissions.map((p) => (
                    <td key={p.role} className="py-2 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={p.role === "ADMIN" ? true : Boolean(p[key])}
                        disabled={p.role === "ADMIN"}
                        onChange={() => togglePermission(p, key)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Recent Email Notifications</h2>
        {notifications.length === 0 ? (
          <EmptyState title="No notifications sent yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="py-2 pr-4">Subject</th>
                <th className="py-2 pr-4">Recipient</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Attempts</th>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <tr key={n.id}>
                  <td className="py-2 pr-4 text-slate-900">{n.subject}</td>
                  <td className="py-2 pr-4 text-slate-500">{n.recipientEmail}</td>
                  <td className="py-2 pr-4">
                    <Badge tone={n.status === "SENT" ? "green" : n.status === "FAILED" ? "red" : "yellow"}>
                      {n.status}
                    </Badge>
                    {n.error ? <p className="text-xs text-rose-500 mt-0.5 max-w-xs">{n.error}</p> : null}
                  </td>
                  <td className="py-2 pr-4 text-slate-500">{n.attempts}</td>
                  <td className="py-2 pr-4 text-slate-500">{format(new Date(n.createdAt), "d MMM yyyy HH:mm")}</td>
                  <td className="py-2 pr-4">
                    {n.status === "FAILED" ? (
                      <button
                        onClick={() => retry(n.id)}
                        disabled={retrying === n.id}
                        className="text-indigo-600 text-xs font-medium"
                      >
                        {retrying === n.id ? "Retrying..." : "Retry"}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
