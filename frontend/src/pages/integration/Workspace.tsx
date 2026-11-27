import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Spinner } from "../../components/ui";
import { api, errorMessage } from "../../services/api";
import type { ApiTestResult, XerinEndpoint } from "../../types";
import { ModeNotice, ResultPanel } from "./shared";

const CATEGORIES = ["auth", "products", "customers", "orders", "inventory"];

// Example bodies taken from the official Xerin Universal Commerce API v1 docs.
const SAMPLE_BODIES: Record<string, string> = {
  "products.upsert": JSON.stringify({ external_id: "12345", name: "Samsung Galaxy A15", sku: "SG-A15-128", price: 320000, sale_price: 289000, currency: "TZS", stock: 40, category: "Phones", images: ["https://your-site.com/img/a15-front.jpg"] }, null, 2),
  "products.bulk": JSON.stringify([{ external_id: "12345", name: "Samsung Galaxy A15", price: 320000, stock: 40 }], null, 2),
  "products.update": JSON.stringify({ price: 310000 }, null, 2),
  "inventory.set": JSON.stringify({ external_id: "12345", stock: 38 }, null, 2),
  "inventory.bulk": JSON.stringify([{ external_id: "12345", stock: 38 }], null, 2),
  "orders.events": JSON.stringify({ order_id: "XRN-1001", event: "shipped" }, null, 2),
  "webhooks.create": JSON.stringify({ url: "https://your-backend.example.com/api/webhooks/xerin/" }, null, 2),
};

export default function Workspace() {
  const qc = useQueryClient();
  const { data: endpoints } = useQuery({ queryKey: ["xerin-endpoints"], queryFn: async () => (await api.get<XerinEndpoint[]>("/integration/endpoints/")).data });
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState("/products");
  const [headers, setHeaders] = useState("{}");
  const [body, setBody] = useState("");
  const [localError, setLocalError] = useState("");

  const send = useMutation({
    mutationFn: async () => {
      let h: Record<string, string> = {};
      try {
        h = headers.trim() ? JSON.parse(headers) : {};
      } catch {
        throw new Error("Headers must be valid JSON.");
      }
      return (await api.post<ApiTestResult>("/integration/request/", { method, path, headers: h, body })).data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["xerin-results"] }),
  });

  const pick = (e: XerinEndpoint) => {
    setMethod(e.method);
    setPath(e.path);
    setBody(SAMPLE_BODIES[e.key] ?? "");
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    setLocalError("");
    if (body.trim()) {
      try { JSON.parse(body); } catch { setLocalError("Body must be valid JSON."); return; }
    }
    send.mutate();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">API testing workspace</h1>
      <ModeNotice />
      <div className="grid gap-6 xl:grid-cols-[300px_1fr]">
        <div className="card p-4">
          <h2 className="px-2 text-sm font-semibold">Allowed endpoints</h2>
          <p className="px-2 text-xs text-gray-500">Only these paths can be called. No arbitrary URLs.</p>
          {CATEGORIES.map((cat) => {
            const items = endpoints?.filter((e) => e.category === cat) || [];
            if (!items.length) return null;
            return (
              <div key={cat} className="mt-4">
                <p className="px-2 text-xs font-semibold uppercase tracking-wider text-gray-400">{cat}</p>
                {items.map((e) => (
                  <button key={e.key} onClick={() => pick(e)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-gray-100">
                    <span className="w-14 font-mono text-xs font-semibold">{e.method}</span>
                    <span className="flex-1 truncate font-mono text-xs">{e.path}</span>
                    {!e.verified && <span className="badge bg-amber-100 text-amber-800" title="Not in the official Xerin docs">?</span>}
                  </button>
                ))}
              </div>
            );
          })}
        </div>

        <div className="space-y-6">
          <form onSubmit={submit} className="card space-y-4 p-6">
            <div className="flex flex-wrap gap-2">
              <select className="input w-28 font-mono" value={method} onChange={(e) => setMethod(e.target.value)} aria-label="HTTP method">
                {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => <option key={m}>{m}</option>)}
              </select>
              <input className="input min-w-60 flex-1 font-mono" value={path} onChange={(e) => setPath(e.target.value)} placeholder="/products" aria-label="Endpoint path" />
              <button className="btn-primary" disabled={send.isPending}>
                {send.isPending ? <Spinner className="h-4 w-4 text-white" /> : <Send className="h-4 w-4" />} Send
              </button>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <label className="label" htmlFor="hdr">Extra headers (JSON)</label>
                <textarea id="hdr" rows={6} className="input font-mono text-xs" value={headers} onChange={(e) => setHeaders(e.target.value)} />
                <p className="mt-1 text-xs text-gray-500">Authorization is added server-side and cannot be overridden.</p>
              </div>
              <div>
                <label className="label" htmlFor="body">Request body (JSON)</label>
                <textarea id="body" rows={6} className="input font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} placeholder="{}" />
              </div>
            </div>
            {(localError || send.isError) && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{localError || errorMessage(send.error)}</p>
            )}
          </form>
          <div className="card p-6">
            <h2 className="mb-4 font-semibold">Response</h2>
            {send.data ? <ResultPanel r={send.data} /> : <p className="text-sm text-gray-500">Send a request to see the status, headers, body and timing.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
