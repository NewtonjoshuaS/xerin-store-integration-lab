import { useQuery } from "@tanstack/react-query";
import { api } from "../services/api";
import type { Category, Paginated, Product, StoreSettings } from "../types";

export function useStoreSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: async () => (await api.get<StoreSettings>("/settings/")).data,
    staleTime: 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: async () => (await api.get<Category[]>("/categories/")).data,
    staleTime: 60_000,
  });
}

export function useProducts(params: Record<string, string | undefined>) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
  return useQuery({
    queryKey: ["products", clean],
    queryFn: async () => (await api.get<Paginated<Product>>("/products/", { params: clean })).data,
  });
}
