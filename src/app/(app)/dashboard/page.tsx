"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { apiGet } from "@/lib/api-client";
import { Card, Spinner, statusBadge } from "@/components/ui";
import { useMe } from "@/lib/use-me";
import { format } from "date-fns";
import {
  Boxes,
  Package,
  Package2,
  AlertTriangle,
  XCircle,
  PackagePlus,
  PackageMinus,
  Clock,
  SlidersHorizontal,
  ArrowDownToLine,
  ArrowUpFromLine,
  Sparkles,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

interface DashboardData {
  totalProducts: number;
  totalStockQuantity: number;
  outOfStockCount: number;
  lowStockCount: number;
  stockInToday: number;
  stockOutToday: number;
  pendingStockOut: number;
  pendingAdjustments: number;
  recentTransactions: {
    id: string;
    referenceNumber: string;
    type: string;
    status: string;
    createdAt: string;
    performedBy: { name: string };
    items: { changeQuantity: number; product: { name: string; unit: string } }[];
  }[];
  recentAdjustments: {
    id: string;
    referenceNumber: string;
    adjustmentType: string;
    status: string;
    createdAt: string;
    performedBy: { name: string };
    product: { name: string; unit: string };
    adjustmentQty: number;
  }[];
  lowStockProducts: { id: string; name: string; sku: string; quantity: number; minStockLevel: number; unit: string; imageUrl: string | null }[];
  topStockProducts: { id: string; name: string; sku: string; quantity: number; minStockLevel: number; unit: string; imageUrl: string | null }[];
}

interface TrendDay {
  date: string;
  label: string;
  stockIn: number;
  stockOut: number;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function Thumb({ url, size = "sm" }: { url: string | null; size?: "sm" | "md" }) {
  const dim = size === "md" ? "h-10 w-10" : "h-8 w-8";
  return (
    <div className={`${dim} rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        <Package2 className="h-3.5 w-3.5 text-slate-300" />
      )}
    </div>
  );
}

const GRADIENT_TONES = {
  indigo: "from-indigo-500 via-indigo-600 to-violet-600",
  emerald: "from-emerald-500 via-emerald-600 to-teal-600",
  amber: "from-amber-400 via-orange-500 to-amber-600",
  rose: "from-rose-500 via-red-500 to-rose-600",
} as const;

function GradientStatCard({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  tone: keyof typeof GRADIENT_TONES;
  icon: ReactNode;
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${GRADIENT_TONES[tone]} p-5 text-white shadow-lg shadow-slate-900/10`}
    >
      <div className="absolute -right-4 -top-8 h-28 w-28 rounded-full bg-white/10 blur-xl" />
      <div className="absolute -right-2 bottom-0 h-16 w-16 rounded-full bg-white/10" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-white/80">{label}</p>
          <p className="text-2xl font-bold mt-1.5">{value}</p>
        </div>
        <div className="h-10 w-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { me } = useMe();
  const [data, setData] = useState<DashboardData | null>(null);
  const [trend, setTrend] = useState<TrendDay[] | null>(null);

  useEffect(() => {
    apiGet<DashboardData>("/api/dashboard").then(setData);
    apiGet<{ days: TrendDay[] }>("/api/dashboard/trend").then((r) => setTrend(r.days));
  }, []);

  if (!data) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Spinner className="mr-2" /> Loading dashboard...
      </div>
    );
  }

  const firstName = me?.user.name?.split(" ")[0];
  const hasChartData = trend?.some((d) => d.stockIn > 0 || d.stockOut > 0);

  return (
    <div className="relative isolate -mx-6 -my-8 px-6 py-8 overflow-hidden">
      <div
        className="absolute inset-0 -z-10 bg-cover bg-center scale-110 blur-md opacity-25"
        style={{ backgroundImage: "url(/branding/dashboard-bg.jpg)" }}
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-50/70 via-slate-50/90 to-slate-50" />
      <div className="space-y-8">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 px-6 py-7 sm:px-8 sm:py-9 shadow-xl">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="absolute -left-10 bottom-0 h-48 w-48 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute right-6 top-6 hidden sm:block text-white/10">
          <Boxes className="h-28 w-28" strokeWidth={1} />
        </div>
        <div className="relative flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 mb-2">
              <Sparkles className="h-3.5 w-3.5" /> Byashara Stock
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold text-white">
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h1>
            <p className="text-sm text-indigo-200/80 mt-1.5">
              {format(new Date(), "EEEE, d MMMM yyyy")} — here&apos;s what&apos;s happening in your inventory
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/stock-in"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 bg-white rounded-lg px-3.5 py-2 shadow-sm hover:bg-slate-100"
            >
              <ArrowDownToLine className="h-4 w-4 text-emerald-600" /> Receive Stock
            </Link>
            <Link
              href="/stock-out"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-white bg-white/10 border border-white/20 backdrop-blur-sm rounded-lg px-3.5 py-2 hover:bg-white/20"
            >
              <ArrowUpFromLine className="h-4 w-4" /> Issue Stock
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <GradientStatCard label="Total Products" value={data.totalProducts} tone="indigo" icon={<Boxes className="h-5 w-5" />} />
        <GradientStatCard
          label="Total Stock Quantity"
          value={data.totalStockQuantity.toLocaleString()}
          tone="emerald"
          icon={<Package className="h-5 w-5" />}
        />
        <GradientStatCard
          label="Low Stock"
          value={data.lowStockCount}
          tone="amber"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <GradientStatCard
          label="Out of Stock"
          value={data.outOfStockCount}
          tone="rose"
          icon={<XCircle className="h-5 w-5" />}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Stock Movement — Last 7 Days</h2>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Received
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" /> Issued
              </span>
            </div>
          </div>
          {!trend ? (
            <div className="h-56 flex items-center justify-center text-slate-400">
              <Spinner className="mr-2" /> Loading chart...
            </div>
          ) : !hasChartData ? (
            <div className="h-56 flex items-center justify-center text-sm text-slate-400">
              No stock movements in the last 7 days yet.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} barGap={4}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#94a3b8", fontSize: 12 }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "#94a3b8", fontSize: 12 }} width={28} />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    contentStyle={{ borderRadius: 8, borderColor: "#e2e8f0", fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ display: "none" }} />
                  <Bar dataKey="stockIn" name="Received" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="stockOut" name="Issued" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Today &amp; Pending</h2>
          <ul className="space-y-3">
            <li className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600">
                <PackagePlus className="h-4 w-4 text-emerald-600" /> Received today
              </span>
              <span className="font-semibold text-slate-900">{data.stockInToday}</span>
            </li>
            <li className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600">
                <PackageMinus className="h-4 w-4 text-sky-600" /> Issued today
              </span>
              <span className="font-semibold text-slate-900">{data.stockOutToday}</span>
            </li>
            <li className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600">
                <Clock className="h-4 w-4 text-amber-600" /> Pending stock-out
              </span>
              <Link href="/approvals" className="font-semibold text-amber-700 hover:text-amber-800">
                {data.pendingStockOut}
              </Link>
            </li>
            <li className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-slate-600">
                <SlidersHorizontal className="h-4 w-4 text-amber-600" /> Pending adjustments
              </span>
              <Link href="/approvals" className="font-semibold text-amber-700 hover:text-amber-800">
                {data.pendingAdjustments}
              </Link>
            </li>
          </ul>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Package className="h-4 w-4 text-indigo-500" />
              Stock by Product
            </h2>
            <Link href="/products" className="text-xs text-indigo-600 font-medium hover:text-indigo-700">
              View all
            </Link>
          </div>
          {data.topStockProducts.length === 0 ? (
            <p className="text-sm text-slate-400">No products yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.topStockProducts.map((p) => (
                <li key={p.id} className="py-2 flex items-center gap-3 text-sm">
                  <Thumb url={p.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <span className="text-slate-400 ml-2">{p.sku}</span>
                  </div>
                  <span className="text-slate-700 font-semibold shrink-0 ml-3">
                    {p.quantity.toLocaleString()} {p.unit}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {data.lowStockProducts.length > 0 ? (
          <Card className="p-5 border-amber-200 bg-amber-50/40">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                Products Running Low
              </h2>
              <Link href="/products?stockStatus=LOW_STOCK" className="text-xs text-indigo-600 font-medium hover:text-indigo-700">
                View all
              </Link>
            </div>
            <ul className="divide-y divide-amber-100">
              {data.lowStockProducts.map((p) => (
                <li key={p.id} className="py-2 flex items-center gap-3 text-sm">
                  <Thumb url={p.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <span className="text-slate-400 ml-2">{p.sku}</span>
                  </div>
                  <span className="text-amber-700 font-medium shrink-0 ml-3">
                    {p.quantity} {p.unit} left (min {p.minStockLevel})
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Recent Stock Movements</h2>
          {data.recentTransactions.length === 0 ? (
            <p className="text-sm text-slate-400">No stock movements yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentTransactions.map((t) => {
                const isIn = t.type === "STOCK_IN";
                return (
                  <li key={t.id} className="py-2.5 flex gap-3 text-sm">
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        isIn ? "bg-emerald-50 text-emerald-600" : "bg-sky-50 text-sky-600"
                      }`}
                    >
                      {isIn ? <ArrowDownToLine className="h-3.5 w-3.5" /> : <ArrowUpFromLine className="h-3.5 w-3.5" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{t.referenceNumber}</span>
                        {statusBadge(t.status)}
                      </div>
                      <p className="text-slate-500 text-xs mt-0.5">
                        {isIn ? "Received" : "Issued"} by {t.performedBy.name} —{" "}
                        {format(new Date(t.createdAt), "d MMM yyyy, HH:mm")}
                      </p>
                      <p className="text-slate-600 text-xs mt-0.5">
                        {t.items.map((i) => `${i.product.name} (${i.changeQuantity} ${i.product.unit})`).join(", ")}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Recent Adjustments</h2>
          {data.recentAdjustments.length === 0 ? (
            <p className="text-sm text-slate-400">No adjustments yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentAdjustments.map((a) => {
                const positive = a.adjustmentQty > 0;
                return (
                  <li key={a.id} className="py-2.5 flex gap-3 text-sm">
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                        positive ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{a.referenceNumber}</span>
                        {statusBadge(a.status)}
                      </div>
                      <p className="text-slate-500 text-xs mt-0.5">
                        {a.adjustmentType} by {a.performedBy.name} — {format(new Date(a.createdAt), "d MMM yyyy, HH:mm")}
                      </p>
                      <p className="text-slate-600 text-xs mt-0.5">
                        {a.product.name}: {positive ? "+" : ""}
                        {a.adjustmentQty} {a.product.unit}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      </div>
    </div>
  );
}
