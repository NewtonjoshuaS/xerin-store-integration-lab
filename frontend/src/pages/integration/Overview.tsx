import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleSlash, Download, FlaskConical, PlugZap } from "lucide-react";
import { useState } from "react";
import { PageLoader, Spinner, StatCard, StatusBadge } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { formatDate } from "../../lib/format";
import { api, errorMessage } from "../../services/api";
import type { ApiTestResult } from "../../types";
import { ModeNotice, ResultPanel } from "./shared";

interface Status {
  config: Record<string, any>;
  stats: { total: number; passed: number; failed: number; avg_ms: number; last_sync: string | null; last_connection: ApiTestResult | null };
  webhooks_received: number;
}

function ConfigRow({ label, ok, value }: { label: string; ok: boolean; value?: string }) {
  return (
    <div className="flex items-center justify-between py-2 text-sm">
      <span className="text-gray-600">{label}</span>
      <span className="flex items-center gap-1.5">
        {value && <span className="font-mono text-xs">{value}</span>}
        {ok ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <CircleSlash className="h-4 w-4 text-gray-400" />}
      </span>
    </div>
  );
}

export default function Overview() {
  const qc = useQueryClient();
  const toast = useToast();
  const [last, setLast] = useState<ApiTestResult[] | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["xerin-status"], queryFn: async () => (await api.get<Status>("/integration/status/")).data });
  const webhooks = useQuery({ queryKey: ["xerin-webhooks"], queryFn: async () => (await api.get<any[]>("/integration/webhooks/")).data });

  const useRun = (url: string) =>
    useMutation({
      mutationFn: async () => (await api.post(url)).data,
      onSuccess: (r: ApiTestResult | ApiTestResult[]) => {
        setLast(Array.isArray(r) ? r : [r]);
        qc.invalidateQueries({ queryKey: ["xerin-status"] });
        qc.invalidateQueries({ queryKey: ["xerin-results"] });
      },
      onError: (e) => toast("error", errorMessage(e)),
    });
  const conn = useRun("/integration/test-connection/");
  const fetchP = useRun("/integration/products/status/");
  const mock = useRun("/integration/mock-suite/");

  if (isLoading || !data) return <PageLoader />;
  const c = data.config;
  const lc = data.stats.last_connection;
  const connStatus = !c.base_url_set ? "NOT CONFIGURED" : lc ? lc.result : "PENDING";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Xerin Market integration</h1>
        <p className="text-sm text-gray-500">Environment: <span className="font-medium">{c.environment}</span>{c.base_url && <> · <span className="font-mono">{c.base_url}</span></>}</p>
      </div>
      <ModeNotice />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Connection status" value={<StatusBadge status={connStatus} />} hint={lc ? `Last checked ${formatDate(lc.created_at)}` : "Not tested yet"} />
        <StatCard label="Live requests" value={data.stats.total} hint={`${data.stats.passed} passed · ${data.stats.failed} failed`} />
        <StatCard label="Avg response time" value={`${data.stats.avg_ms} ms`} hint="Live requests only" />
        <StatCard label="Last product sync" value={<span className="text-base">{formatDate(data.stats.last_sync)}</span>} hint={`${data.webhooks_received} webhooks received`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="font-semibold">Configuration</h2>
            <p className="mt-1 text-xs text-gray-500">Read from server environment variables. Secrets are never sent to the browser.</p>
            <div className="mt-3 divide-y divide-gray-100">
              <ConfigRow label="XERIN_BASE_URL" ok={c.base_url_set} />
              <ConfigRow label="XERIN_API_KEY" ok={c.api_key_set} />
              <ConfigRow label="XERIN_API_SECRET" ok={c.api_secret_set} />
              <ConfigRow label="Partner OAuth (optional)" ok={c.client_credentials_set} />
              <ConfigRow label="Auth method" ok={!!c.auth_method} value={c.auth_method ?? "none"} />
              <ConfigRow label="Webhook secret" ok={c.webhook_secret_set} />
              <ConfigRow label="Public media URL (uploaded images)" ok={c.public_media_base_url_set} />
              <ConfigRow label="Production allowed" ok={c.production_allowed} />
            </div>
          </div>
          <div className="card space-y-3 p-6">
            <h2 className="font-semibold">Quick tests</h2>
            <button className="btn-primary w-full" onClick={() => conn.mutate()} disabled={conn.isPending}>
              {conn.isPending ? <Spinner className="h-4 w-4 text-white" /> : <PlugZap className="h-4 w-4" />} Ping Xerin (GET /ping)
            </button>
            <button className="btn-secondary w-full" onClick={() => fetchP.mutate()} disabled={fetchP.isPending}>
              {fetchP.isPending ? <Spinner className="h-4 w-4" /> : <Download className="h-4 w-4" />} Check pushed products' sync status
            </button>
            <button className="btn-secondary w-full" onClick={() => mock.mutate()} disabled={mock.isPending}>
              {mock.isPending ? <Spinner className="h-4 w-4" /> : <FlaskConical className="h-4 w-4" />} Run MOCK adapter suite
            </button>
            <p className="text-xs text-gray-500">Push individual products from Admin → Products (sync icon).</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-6">
            <h2 className="font-semibold">Latest result</h2>
            <div className="mt-4 space-y-6">
              {!last && <p className="text-sm text-gray-500">Run a test to see the request and response here.</p>}
              {last?.map((r) => <ResultPanel key={r.id} r={r} />)}
            </div>
          </div>
          <div className="card p-6">
            <h2 className="font-semibold">Webhook events</h2>
            <p className="mt-1 text-xs text-gray-500">Endpoint: <span className="font-mono">POST /api/webhooks/xerin/</span> · HMAC-SHA256 of raw body in X-Xerin-Signature · register this URL via POST /webhooks</p>
            <ul className="mt-3 divide-y divide-gray-100 text-sm">
              {!webhooks.data?.length && <li className="py-3 text-gray-500">No webhook events received.</li>}
              {webhooks.data?.map((w) => (
                <li key={w.id} className="flex justify-between py-2">
                  <span><span className="font-mono text-xs">{w.event_id}</span> · {w.event_type || "unknown"}</span>
                  <span className="text-xs text-gray-500">{formatDate(w.received_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
