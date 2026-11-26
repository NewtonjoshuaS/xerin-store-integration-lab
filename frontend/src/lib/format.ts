export function formatTZS(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? parseFloat(value) : value ?? 0;
  return `TZS ${Math.round(n || 0).toLocaleString("en-US")}`;
}

export function formatDate(iso: string | null | undefined, withTime = true): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export const PLACEHOLDER_IMG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#f3f4f6"/><path d="M150 240l40-50 30 35 20-25 40 40z" fill="#d1d5db"/><circle cx="170" cy="160" r="18" fill="#d1d5db"/></svg>',
  );

export function discountPercent(price: string, compare: string | null): number | null {
  if (!compare) return null;
  const p = parseFloat(price);
  const c = parseFloat(compare);
  return c > p ? Math.round(((c - p) / c) * 100) : null;
}
