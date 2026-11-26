import axios, { AxiosError } from "axios";

const TOKEN_KEY = "xl_admin_token";

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "/api" });

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

api.interceptors.request.use((config) => {
  const t = tokenStore.get();
  if (t) config.headers.Authorization = `Token ${t}`;
  return config;
});

/** Flatten DRF error payloads into one readable message. */
export function errorMessage(err: unknown): string {
  const e = err as AxiosError<any>;
  const data = e?.response?.data;
  if (!data) return e?.message || "Something went wrong.";
  if (typeof data === "string") return data.slice(0, 200);
  if (data.detail) return String(data.detail);
  const parts: string[] = [];
  const walk = (v: any, prefix = "") => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, prefix));
    else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, k === "non_field_errors" ? "" : `${k}: `));
    else parts.push(`${prefix}${v}`);
  };
  walk(data);
  return parts.join(" · ") || "Request failed.";
}
