"use client";

import { useEffect, useState } from "react";
import { api, type ApiError, type Pricing } from "@/lib/api";
import type { Line } from "@/components/storefront/cart-provider";

type Result = { key: string; pricing: Pricing | null; error: ApiError | null };

/** Asks the server to re-price the cart. `error` is set when the server is unreachable or rejects an item. */
export function usePricing(lines: Line[]) {
  const [result, setResult] = useState<Result | null>(null);
  const key = JSON.stringify(lines.map((l) => [l.product.slug, l.quantity]));
  useEffect(() => {
    if (!lines.length) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      api.validateCart(lines.map((l) => ({ slug: l.product.slug, quantity: l.quantity })))
        .then(({ pricing }) => { if (!cancelled) setResult({ key, pricing, error: null }); })
        .catch((error: ApiError) => { if (!cancelled) setResult({ key, pricing: null, error }); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(t); };
    // `key` fully describes `lines`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = result?.key === key;
  return {
    pricing: lines.length && fresh ? result?.pricing ?? null : null,
    error: lines.length && fresh ? result?.error ?? null : null,
    loading: lines.length > 0 && !fresh,
  };
}
