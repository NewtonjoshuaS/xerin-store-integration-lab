import { StatusBadge } from "../../components/ui";
import { formatDate } from "../../lib/format";
import type { ApiTestResult } from "../../types";

export function ModeNotice() {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <strong>Unverified API surface.</strong> The Xerin documentation URLs provided for this project returned HTTP 404 when
      checked, so every endpoint path, auth flow and payload below is a configurable assumption. A result is only{" "}
      <em>PASSED</em> when the real Xerin server returned a 2xx response. <span className="badge ml-1 bg-purple-100 text-purple-800">MOCK</span>{" "}
      results test local code only and never count as live Xerin traffic.
    </div>
  );
}

export function ResultPanel({ r }: { r: ApiTestResult }) {
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={r.result} />
        <StatusBadge status={r.mode} />
        <span className="font-mono text-xs">{r.method} {r.endpoint}</span>
        {r.http_status != null && <span className="badge bg-gray-100 text-gray-700">HTTP {r.http_status}</span>}
        {r.duration_ms != null && <span className="badge bg-gray-100 text-gray-700">{r.duration_ms} ms</span>}
        <span className="text-xs text-gray-500">{formatDate(r.created_at)}</span>
      </div>
      {r.error && <p className="rounded bg-red-50 p-2 text-red-700">{r.error}</p>}
      {r.request_payload != null && (
        <details>
          <summary className="cursor-pointer text-gray-600">Request payload (redacted)</summary>
          <pre className="mt-2 max-h-60 overflow-auto rounded bg-gray-900 p-3 text-xs text-gray-100">{JSON.stringify(r.request_payload, null, 2)}</pre>
        </details>
      )}
      {r.response_headers && (
        <details>
          <summary className="cursor-pointer text-gray-600">Response headers</summary>
          <pre className="mt-2 max-h-60 overflow-auto rounded bg-gray-900 p-3 text-xs text-gray-100">{JSON.stringify(r.response_headers, null, 2)}</pre>
        </details>
      )}
      {r.response_body && (
        <div>
          <p className="mb-1 text-gray-600">Response body (redacted)</p>
          <pre className="max-h-96 overflow-auto rounded bg-gray-900 p-3 text-xs text-gray-100">{r.response_body}</pre>
        </div>
      )}
    </div>
  );
}
