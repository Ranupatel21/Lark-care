"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "lark-care-wishlist";
const EVENT_NAME = "lark-care-wishlist-change";
const EMPTY: string[] = [];
let cachedValue = "";
let cachedItems: string[] = EMPTY;

function getSnapshot() {
  if (typeof window === "undefined") return EMPTY;
  const value = window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  if (value !== cachedValue) {
    cachedValue = value;
    try {
      const parsed = JSON.parse(value) as unknown;
      cachedItems = Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : EMPTY;
    } catch {
      cachedItems = EMPTY;
    }
  }
  return cachedItems;
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useWishlist(productId: string) {
  const savedIds = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  return {
    saved: savedIds.includes(productId),
    toggle: () => {
      const current = getSnapshot();
      const next = current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId];
      cachedItems = next;
      cachedValue = JSON.stringify(next);
      window.localStorage.setItem(STORAGE_KEY, cachedValue);
      window.dispatchEvent(new Event(EVENT_NAME));
    },
  };
}
