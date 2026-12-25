import { cache } from "react";
import { API_URL } from "@/lib/api";
import { applyProductChanges, type ProductChange } from "@/lib/catalog";

export const loadProductChanges = cache(async (): Promise<ProductChange[]> => {
  try {
    const response = await fetch(`${API_URL}/api/storefront/overrides`, { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (!response.ok) return [];
    return (await response.json() as { products: ProductChange[] }).products;
  } catch {
    return [];
  }
});

export const loadProducts = cache(async () => applyProductChanges(await loadProductChanges()));
