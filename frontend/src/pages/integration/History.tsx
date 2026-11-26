import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { EmptyState, PageLoader, StatusBadge } from "../../components/ui";
import { formatDate } from "../../lib/format";
import { api } from "../../services/api";
import type { ApiTestResult, Paginated } from "../../types";
import { ResultPanel } from "./shared";

export default function History() {
  const [f, setF] = useState({ search: "", result: "", mode: "", category: "" });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["xerin-results", f, page],
    queryFn: async () => (await api.get<Paginated<ApiTestResult>>("/integration/results/", { params: { ...f, page } })).data,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const pages = Math.max(1, Math.ceil((data?.count || 0) / 25));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">API test history</h1>
      <div className="card">
        <div className="grid gap-3 border-b border-gray-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input className="input pl-9" placeholder="Search name, endpoint, error" value={f.search} onChange={set("search")} />
          </div>
          <select className="input" value={f.result} onChange={set("result")}>
            <option value="">All results</option>
            {["PASSED", "FAILED", "PENDING", "NOT CONFIGURED", "UNSUPPORTED"].map((r) => <option key={r}>{r}</option>)}
          </select>
          <select className="input" value={f.mode} onChange={set("mode")}>
            <option value="">All modes</option>
            <option value="MOCK">Mock</option>
            <option value="LIVE_SANDBOX">Live sandbox</option>
            <option value="LIVE_PRODUCTION">Live production</option>
          </select>
          <select className="input" value={f.category} onChange={set("category")}>
            <option value="">All categories</option>
            {["auth", "products", "customers", "orders", "inventory", "webhooks", "workspace"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {isLoading ? <PageLoader /> : !data?.results.length ? (
          <div className="p-6"><EmptyState title="No API tests recorded yet" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="w-8" /><th className="px-4 py-3">Test</th><th className="px-4 py-3">Endpoint</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Result</th><th className="px-4 py-3">HTTP</th><th className="px-4 py-3">Time</th><th className="px-4 py-3">When</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.results.map((r) => (
                  <Fragment key={r.id}>
                    <tr className="cursor-pointer hover:bg-gray-50" onClick={() => setOpen(open === r.id ? null : r.id)}>
                      <td className="pl-3">{open === r.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</td>
                      <td className="px-4 py-3 font-medium">{r.name}<p className="text-xs font-normal text-gray-500">{r.category}</p></td>
                      <td className="px-4 py-3 font-mono text-xs">{r.method} {r.endpoint}</td>
                      <td className="px-4 py-3"><StatusBadge status={r.mode} /></td>
                      <td className="px-4 py-3"><StatusBadge status={r.result} /></td>
                      <td className="px-4 py-3">{r.http_status ?? "—"}</td>
                      <td className="px-4 py-3">{r.duration_ms != null ? `${r.duration_ms} ms` : "—"}</td>
                      <td className="px-4 py-3 text-gray-600">{formatDate(r.created_at)}</td>
                    </tr>
                    {open === r.id && (
                      <tr><td colSpan={8} className="bg-gray-50 px-6 py-4"><ResultPanel r={r} /></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-200 p-4 text-sm">
            <span className="text-gray-500">Page {page} of {pages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button className="btn-secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
