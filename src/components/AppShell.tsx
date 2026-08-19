"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { clsx } from "clsx";
import {
  LayoutDashboard,
  Package,
  Tags,
  Truck,
  PackagePlus,
  PackageMinus,
  SlidersHorizontal,
  ClipboardCheck,
  History,
  FileBarChart2,
  ShieldCheck,
  Users,
  Settings,
  LogOut,
  Boxes,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useMe } from "@/lib/use-me";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  always?: boolean;
  perm?: string;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, always: true }],
  },
  {
    label: "Catalog",
    items: [
      { href: "/products", label: "Inventory", icon: Package, always: true },
      { href: "/categories", label: "Categories", icon: Tags, perm: "canManageCategories" },
      { href: "/suppliers", label: "Suppliers", icon: Truck, perm: "canManageSuppliers" },
    ],
  },
  {
    label: "Stock Operations",
    items: [
      { href: "/stock-in", label: "Stock In", icon: PackagePlus, perm: "canReceiveStock" },
      { href: "/stock-out", label: "Stock Out", icon: PackageMinus, perm: "canRequestStockOut" },
      { href: "/adjustments", label: "Adjustments", icon: SlidersHorizontal, perm: "canCreateAdjustments" },
      { href: "/approvals", label: "Approvals", icon: ClipboardCheck, perm: "canApproveStockOut" },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/history", label: "History", icon: History, always: true },
      { href: "/reports", label: "Reports", icon: FileBarChart2, perm: "canViewReports" },
      { href: "/audit-logs", label: "Audit Logs", icon: ShieldCheck, perm: "canViewAuditLogs" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/users", label: "Users", icon: Users, perm: "canManageUsers" },
      { href: "/settings", label: "Settings", icon: Settings, perm: "canManageSettings" },
    ],
  },
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrator",
  MANAGER: "Manager",
  SUPERVISOR: "Supervisor",
  STAFF: "Staff",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { me, loading } = useMe();

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.always || (me && me.permissions[item.perm as keyof typeof me.permissions])),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-screen">
      <aside className="w-64 shrink-0 bg-slate-900 flex flex-col">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-indigo-500 flex items-center justify-center shrink-0">
            <Boxes className="h-4 w-4 text-white" strokeWidth={2.25} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white leading-tight truncate">Stock Manager</p>
            {me ? (
              <p className="text-xs text-slate-400 leading-tight">{ROLE_LABELS[me.user.role] || me.user.role}</p>
            ) : (
              <p className="text-xs text-slate-500 leading-tight">Loading…</p>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {loading
            ? null
            : groups.map((group) => (
                <div key={group.label}>
                  <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((item) => {
                      const active = pathname?.startsWith(item.href);
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={clsx(
                            "group flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium transition-colors",
                            active ? "bg-indigo-500 text-white shadow-sm shadow-indigo-900/40" : "text-slate-300 hover:bg-white/5 hover:text-white"
                          )}
                        >
                          <Icon className={clsx("h-4 w-4 shrink-0", active ? "text-white" : "text-slate-400 group-hover:text-slate-200")} />
                          <span className="flex-1">{item.label}</span>
                          {active ? <ChevronRight className="h-3.5 w-3.5 text-indigo-200" /> : null}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
        </nav>

        <div className="px-4 py-4 border-t border-white/10">
          {me ? (
            <div className="flex items-center gap-2.5 mb-3">
              <div className="h-8 w-8 rounded-full bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-400/30 flex items-center justify-center text-xs font-semibold shrink-0">
                {me.user.name
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-200 truncate">{me.user.name}</p>
                <p className="text-xs text-slate-500 truncate">{me.user.email}</p>
              </div>
            </div>
          ) : null}
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-8">{children}</div>
      </main>
    </div>
  );
}
