"use client";

import { type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ReactNode, useEffect } from "react";
import { clsx } from "clsx";
import { Inbox } from "lucide-react";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
}) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed",
        size === "sm" ? "text-xs px-2.5 py-1.5" : "text-sm px-4 py-2",
        variant === "primary" &&
          "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:ring-indigo-500",
        variant === "secondary" &&
          "bg-white text-slate-700 border border-slate-300 shadow-sm hover:bg-slate-50 focus-visible:ring-indigo-500",
        variant === "danger" &&
          "bg-rose-600 text-white shadow-sm hover:bg-rose-700 focus-visible:ring-rose-500",
        variant === "ghost" && "text-slate-600 hover:bg-slate-100 focus-visible:ring-indigo-500",
        className
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={clsx(
        "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-shadow focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white transition-shadow focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 disabled:bg-slate-100 disabled:text-slate-400",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      {children}
      {hint ? <p className="text-xs text-slate-400 mt-1">{hint}</p> : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "gray",
}: {
  children: ReactNode;
  tone?: "gray" | "green" | "yellow" | "red" | "blue" | "purple";
}) {
  const tones: Record<string, string> = {
    gray: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/10",
    green: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20",
    yellow: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20",
    red: "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20",
    blue: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20",
    purple: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20",
  };
  return (
    <span className={clsx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("bg-white border border-slate-200 rounded-xl shadow-sm", className)}>{children}</div>;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    if (open) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div
        className={clsx(
          "w-full bg-white rounded-2xl shadow-xl ring-1 ring-slate-900/5 my-8",
          wide ? "max-w-2xl" : "max-w-md"
        )}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="text-slate-400 hover:text-slate-600 text-xl leading-none rounded-md hover:bg-slate-100 h-7 w-7 flex items-center justify-center"
          >
            &times;
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={clsx("animate-spin h-4 w-4", className)} viewBox="0 0 24 24" fill="none">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="text-center py-14 px-4">
      <div className="mx-auto h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
        <Inbox className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {description ? <p className="text-sm text-slate-400 mt-1">{description}</p> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  tone = "gray",
  icon,
}: {
  label: string;
  value: ReactNode;
  tone?: "gray" | "green" | "yellow" | "red" | "blue";
  icon?: ReactNode;
}) {
  const tones: Record<string, string> = {
    gray: "text-slate-900",
    green: "text-emerald-600",
    yellow: "text-amber-600",
    red: "text-rose-600",
    blue: "text-sky-600",
  };
  const chipTones: Record<string, string> = {
    gray: "bg-slate-100 text-slate-500",
    green: "bg-emerald-50 text-emerald-600",
    yellow: "bg-amber-50 text-amber-600",
    red: "bg-rose-50 text-rose-600",
    blue: "bg-sky-50 text-sky-600",
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
          <p className={clsx("text-2xl font-semibold mt-1.5", tones[tone])}>{value}</p>
        </div>
        {icon ? (
          <div className={clsx("h-9 w-9 rounded-lg flex items-center justify-center shrink-0", chipTones[tone])}>
            {icon}
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function stockStatusBadge(quantity: number, minStockLevel: number) {
  if (quantity <= 0) return <Badge tone="red">Out of Stock</Badge>;
  if (quantity <= minStockLevel) return <Badge tone="yellow">Low Stock</Badge>;
  return <Badge tone="green">In Stock</Badge>;
}

export function statusBadge(status: string) {
  const map: Record<string, { tone: "gray" | "green" | "yellow" | "red" | "blue" | "purple"; label: string }> = {
    PENDING: { tone: "yellow", label: "Pending" },
    APPROVED: { tone: "blue", label: "Approved" },
    REJECTED: { tone: "red", label: "Rejected" },
    COMPLETED: { tone: "green", label: "Completed" },
  };
  const cfg = map[status] || { tone: "gray", label: status };
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
