import type { OrderView } from "@/lib/api";

export const fulfillmentLabel: Record<NonNullable<OrderView["fulfillmentStatus"]>, string> = {
  unfulfilled: "Awaiting dispatch",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
};
