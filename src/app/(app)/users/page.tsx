"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiGet, apiPost, apiPatch } from "@/lib/api-client";
import { Plus, Mail } from "lucide-react";
import { Button, Input, Select, Field, Modal, Card, EmptyState, Spinner, Badge } from "@/components/ui";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  receiveStockNotifications: boolean;
  otpEnabled: boolean;
}

const ROLES = ["ADMIN", "MANAGER", "SUPERVISOR", "STAFF"];

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: "STAFF",
  receiveStockNotifications: true,
  isActive: true,
  otpEnabled: false,
};

export default function UsersPage() {
  const [items, setItems] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await apiGet<{ users: UserRow[] }>("/api/users");
      setItems(res.users);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(u: UserRow) {
    setEditing(u);
    setForm({
      name: u.name,
      email: u.email,
      password: "",
      role: u.role,
      receiveStockNotifications: u.receiveStockNotifications,
      isActive: u.isActive,
      otpEnabled: u.otpEnabled,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await apiPatch(`/api/users/${editing.id}`, {
          name: form.name,
          role: form.role,
          isActive: form.isActive,
          receiveStockNotifications: form.receiveStockNotifications,
          otpEnabled: form.otpEnabled,
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success("User updated");
      } else {
        await apiPost("/api/users", {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          receiveStockNotifications: form.receiveStockNotifications,
          otpEnabled: form.otpEnabled,
        });
        toast.success("User created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save user");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
          <p className="text-sm text-slate-500 mt-1">Manage user accounts, roles, and login security</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Add User
        </Button>
      </div>

      <Card>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Spinner className="mr-2" /> Loading...
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="No users yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Email</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Email OTP</th>
                <th className="px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{u.name}</td>
                  <td className="px-5 py-3 text-slate-500">{u.email}</td>
                  <td className="px-5 py-3">
                    <Badge tone="purple">{u.role}</Badge>
                  </td>
                  <td className="px-5 py-3">
                    <Badge tone={u.isActive ? "green" : "gray"}>{u.isActive ? "Active" : "Inactive"}</Badge>
                  </td>
                  <td className="px-5 py-3">
                    {u.otpEnabled ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 text-xs font-medium">
                        <Mail className="h-3.5 w-3.5" /> Enabled
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs">Off</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <button onClick={() => openEdit(u)} className="text-indigo-600 text-xs font-medium">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit User" : "Add User"}>
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Name">
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              required
              disabled={!!editing}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label={editing ? "New Password" : "Password"} hint={editing ? "Leave blank to keep current password" : "Minimum 8 characters"}>
            <Input
              type="password"
              required={!editing}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>
          </Field>

          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.otpEnabled}
              onChange={(e) => setForm({ ...form, otpEnabled: e.target.checked })}
            />
            <span>
              Require an email verification code at login (2FA)
              <span className="block text-xs text-slate-400">A 6-digit code is emailed to this user each time they sign in</span>
            </span>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.receiveStockNotifications}
              onChange={(e) => setForm({ ...form, receiveStockNotifications: e.target.checked })}
            />
            Receive stock notification emails (if Admin/Manager)
          </label>
          {editing ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              />
              Account active
            </label>
          ) : null}
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
