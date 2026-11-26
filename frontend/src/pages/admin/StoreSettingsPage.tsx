import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { PageLoader, Spinner } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { api, errorMessage } from "../../services/api";
import type { StoreSettings } from "../../types";

const FIELDS: { key: keyof StoreSettings; label: string; textarea?: boolean; type?: string }[] = [
  { key: "store_name", label: "Store name" },
  { key: "description", label: "Store description", textarea: true },
  { key: "currency", label: "Currency" },
  { key: "contact_email", label: "Contact email", type: "email" },
  { key: "contact_phone", label: "Contact phone" },
  { key: "address", label: "Store address" },
  { key: "delivery_info", label: "Delivery information", textarea: true },
];

export default function StoreSettingsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({ queryKey: ["admin-settings"], queryFn: async () => (await api.get<StoreSettings>("/admin/settings/")).data });
  const [form, setForm] = useState<Partial<StoreSettings>>({});
  const [logo, setLogo] = useState<File | null>(null);
  useEffect(() => { if (data) setForm(data); }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      FIELDS.forEach(({ key }) => fd.append(key, String(form[key] ?? "")));
      if (logo) fd.append("logo", logo);
      return (await api.patch<StoreSettings>("/admin/settings/", fd)).data;
    },
    onSuccess: (s) => {
      qc.setQueryData(["admin-settings"], s);
      qc.invalidateQueries({ queryKey: ["settings"] });
      setLogo(null);
      toast("success", "Settings saved");
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  if (isLoading) return <PageLoader />;
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Store settings</h1>
        <button className="btn-primary" disabled={save.isPending}>{save.isPending && <Spinner className="h-4 w-4 text-white" />} Save</button>
      </div>
      <div className="card space-y-4 p-6">
        <div>
          <span className="label">Logo</span>
          <div className="flex items-center gap-4">
            {(logo || data?.logo_url) ? (
              <img src={logo ? URL.createObjectURL(logo) : data!.logo_url!} alt="Logo" className="h-14 w-14 rounded-lg border object-cover" />
            ) : <div className="h-14 w-14 rounded-lg bg-gray-100" />}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(e) => setLogo(e.target.files?.[0] || null)} className="text-sm" />
          </div>
        </div>
        {FIELDS.map(({ key, label, textarea, type }) => (
          <div key={key}>
            <label className="label" htmlFor={key}>{label}</label>
            {textarea ? (
              <textarea id={key} rows={3} className="input" value={String(form[key] ?? "")} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            ) : (
              <input id={key} type={type || "text"} className="input" value={String(form[key] ?? "")} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            )}
          </div>
        ))}
      </div>
    </form>
  );
}
