import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`h-5 w-5 animate-spin text-gray-400 ${className}`} />;
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="h-8 w-8" />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-gray-300 px-6 py-14 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-gray-500">{children}</div>}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  published: "bg-green-50 text-green-700 ring-1 ring-green-200",
  draft: "bg-gray-100 text-gray-700 ring-1 ring-gray-200",
  archived: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  pending: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  confirmed: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  shipped: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
  completed: "bg-green-50 text-green-700 ring-1 ring-green-200",
  cancelled: "bg-red-50 text-red-700 ring-1 ring-red-200",
  synced: "bg-green-50 text-green-700 ring-1 ring-green-200",
  failed: "bg-red-50 text-red-700 ring-1 ring-red-200",
  not_configured: "bg-gray-100 text-gray-600 ring-1 ring-gray-200",
  not_synced: "bg-gray-100 text-gray-600 ring-1 ring-gray-200",
  PASSED: "bg-green-50 text-green-700 ring-1 ring-green-200",
  FAILED: "bg-red-50 text-red-700 ring-1 ring-red-200",
  PENDING: "bg-amber-50 text-amber-700 ring-1 ring-amber-200",
  "NOT CONFIGURED": "bg-gray-100 text-gray-600 ring-1 ring-gray-200",
  UNSUPPORTED: "bg-purple-50 text-purple-700 ring-1 ring-purple-200",
  MOCK: "bg-purple-50 text-purple-700 ring-1 ring-purple-200",
  LIVE_SANDBOX: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  LIVE_PRODUCTION: "bg-red-50 text-red-700 ring-1 ring-red-200",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`badge ${STATUS_STYLES[status] || "bg-gray-100 text-gray-700"}`}>
      {status.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}
    </span>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
  busy,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div className="card w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-2 text-sm text-gray-600">{message}</p>
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn-danger" onClick={onConfirm} disabled={busy}>
            {busy && <Spinner className="h-4 w-4 text-white" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between text-sm text-gray-500">
        {label}
        {icon}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}
