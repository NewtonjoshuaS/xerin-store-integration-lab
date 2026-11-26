import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ProductImg } from "../../components/ProductCard";
import { PageLoader, Spinner, StatusBadge } from "../../components/ui";
import { useToast } from "../../contexts/ToastContext";
import { formatDate } from "../../lib/format";
import { api, errorMessage } from "../../services/api";
import type { Category, Product } from "../../types";

const EMPTY = {
  sku: "", name: "", description: "", price: "", compare_at_price: "", quantity: "0", category_id: "",
  status: "draft", is_featured: false, is_bestseller: false,
};

export default function ProductForm() {
  const { id } = useParams();
  const isNew = !id || id === "new";
  const nav = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [specs, setSpecs] = useState<[string, string][]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [newCat, setNewCat] = useState("");

  const product = useQuery({
    queryKey: ["admin-product", id],
    queryFn: async () => (await api.get<Product>(`/admin/products/${id}/`)).data,
    enabled: !isNew,
  });
  const cats = useQuery({ queryKey: ["admin-categories"], queryFn: async () => (await api.get<Category[]>("/admin/categories/")).data });

  useEffect(() => {
    const p = product.data;
    if (!p) return;
    setForm({
      sku: p.sku, name: p.name, description: p.description, price: p.price, compare_at_price: p.compare_at_price || "",
      quantity: String(p.quantity), category_id: p.category ? String(p.category.id) : "", status: p.status,
      is_featured: p.is_featured, is_bestseller: p.is_bestseller,
    });
    setSpecs(Object.entries(p.specifications || {}));
  }, [product.data]);

  const save = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append("sku", form.sku);
      fd.append("name", form.name);
      fd.append("description", form.description);
      fd.append("price", form.price);
      if (form.compare_at_price) fd.append("compare_at_price", form.compare_at_price);
      else if (!isNew) fd.append("compare_at_price", "");
      fd.append("quantity", form.quantity || "0");
      fd.append("category_id", form.category_id);
      fd.append("status", form.status);
      fd.append("is_featured", String(form.is_featured));
      fd.append("is_bestseller", String(form.is_bestseller));
      fd.append("specifications", JSON.stringify(Object.fromEntries(specs.filter(([k]) => k.trim()))));
      files.forEach((f) => fd.append("images", f));
      const r = isNew ? await api.post<Product>("/admin/products/", fd) : await api.patch<Product>(`/admin/products/${id}/`, fd);
      return r.data;
    },
    onSuccess: (p) => {
      toast("success", isNew ? "Product created" : "Product saved");
      setFiles([]);
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.setQueryData(["admin-product", String(p.id)], p);
      if (isNew) nav(`/admin/products/${p.id}`, { replace: true });
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  const delImage = useMutation({
    mutationFn: (imageId: number) => api.delete(`/admin/products/${id}/images/${imageId}/`),
    onSuccess: () => { toast("success", "Image removed"); product.refetch(); },
  });

  const addCat = useMutation({
    mutationFn: async () => (await api.post<Category>("/admin/categories/", { name: newCat })).data,
    onSuccess: (c) => {
      setNewCat("");
      setForm((f) => ({ ...f, category_id: String(c.id) }));
      qc.invalidateQueries({ queryKey: ["admin-categories"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (e) => toast("error", errorMessage(e)),
  });

  if (!isNew && product.isLoading) return <PageLoader />;

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const onSubmit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  const sync = product.data?.sync;

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{isNew ? "Add product" : form.name}</h1>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary" onClick={() => nav("/admin/products")}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending}>{save.isPending && <Spinner className="h-4 w-4 text-white" />} Save product</button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div className="card space-y-4 p-6">
            <div>
              <label className="label" htmlFor="name">Name</label>
              <input id="name" className="input" required value={form.name} onChange={set("name")} />
            </div>
            <div>
              <label className="label" htmlFor="desc">Description</label>
              <textarea id="desc" className="input" rows={6} value={form.description} onChange={set("description")} />
            </div>
          </div>

          <div className="card p-6">
            <h2 className="font-semibold">Images</h2>
            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
              {product.data?.images.map((img) => (
                <div key={img.id} className="group relative">
                  <ProductImg src={img.url} alt="" className="aspect-square w-full rounded-lg bg-gray-100 object-cover" />
                  <button type="button" onClick={() => delImage.mutate(img.id)} className="absolute right-1 top-1 rounded-full bg-white p-1 shadow" aria-label="Remove image">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {files.map((f, i) => (
                <div key={i} className="relative">
                  <img src={URL.createObjectURL(f)} alt="" className="aspect-square w-full rounded-lg object-cover opacity-70" />
                  <span className="absolute bottom-1 left-1 badge bg-white text-gray-700">New</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-white p-1 shadow" aria-label="Remove">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-xs text-gray-500 hover:border-gray-400">
                <ImagePlus className="mb-1 h-5 w-5" /> Add images
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    const tooBig = picked.filter((f) => f.size > 5 * 1024 * 1024);
                    if (tooBig.length) toast("error", "Images must be 5 MB or smaller.");
                    setFiles([...files, ...picked.filter((f) => f.size <= 5 * 1024 * 1024)]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-gray-500">JPEG, PNG, WEBP or GIF up to 5 MB. New images upload when you save.</p>
          </div>

          <div className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Specifications</h2>
              <button type="button" className="btn-secondary py-1.5" onClick={() => setSpecs([...specs, ["", ""]])}><Plus className="h-4 w-4" /> Add</button>
            </div>
            <div className="mt-4 space-y-2">
              {specs.length === 0 && <p className="text-sm text-gray-500">No specifications yet.</p>}
              {specs.map(([k, v], i) => (
                <div key={i} className="flex gap-2">
                  <input className="input" placeholder="Name (e.g. Weight)" value={k} onChange={(e) => setSpecs(specs.map((s, j) => (j === i ? [e.target.value, s[1]] : s)))} />
                  <input className="input" placeholder="Value" value={v} onChange={(e) => setSpecs(specs.map((s, j) => (j === i ? [s[0], e.target.value] : s)))} />
                  <button type="button" className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => setSpecs(specs.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card space-y-4 p-6">
            <div>
              <label className="label" htmlFor="status">Status / visibility</label>
              <select id="status" className="input" value={form.status} onChange={set("status")}>
                <option value="draft">Draft (hidden)</option>
                <option value="published">Published (visible in store)</option>
                <option value="archived">Archived (hidden)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_featured} onChange={(e) => setForm({ ...form, is_featured: e.target.checked })} /> Featured on homepage</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_bestseller} onChange={(e) => setForm({ ...form, is_bestseller: e.target.checked })} /> Best seller</label>
          </div>
          <div className="card space-y-4 p-6">
            <div>
              <label className="label" htmlFor="sku">SKU</label>
              <input id="sku" className="input" required value={form.sku} onChange={set("sku")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="price">Price (TZS)</label>
                <input id="price" type="number" min="0" step="0.01" className="input" required value={form.price} onChange={set("price")} />
              </div>
              <div>
                <label className="label" htmlFor="cap">Previous price</label>
                <input id="cap" type="number" min="0" step="0.01" className="input" value={form.compare_at_price} onChange={set("compare_at_price")} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="qty">Quantity in stock</label>
              <input id="qty" type="number" min="0" className="input" required value={form.quantity} onChange={set("quantity")} />
            </div>
          </div>
          <div className="card space-y-3 p-6">
            <label className="label" htmlFor="cat">Category</label>
            <select id="cat" className="input" value={form.category_id} onChange={set("category_id")}>
              <option value="">Uncategorised</option>
              {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="flex gap-2">
              <input className="input" placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
              <button type="button" className="btn-secondary" disabled={!newCat.trim() || addCat.isPending} onClick={() => addCat.mutate()}>Add</button>
            </div>
          </div>
          {!isNew && (
            <div className="card space-y-2 p-6 text-sm">
              <h2 className="font-semibold">Xerin sync</h2>
              <div className="flex justify-between"><span className="text-gray-500">Status</span><StatusBadge status={sync?.status || "not_synced"} /></div>
              <div className="flex justify-between"><span className="text-gray-500">Xerin ID</span><span>{sync?.xerin_id || "—"}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Last synced</span><span>{formatDate(sync?.last_synced_at)}</span></div>
              {sync?.last_error && <p className="rounded bg-red-50 p-2 text-xs text-red-700">{sync.last_error}</p>}
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
