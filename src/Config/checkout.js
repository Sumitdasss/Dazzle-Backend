// ⚠️ চার্জ ও দোকানের তথ্য উদাহরণ মাত্র। আপনার আসল তথ্য বসান।

export const DELIVERY_SERVICES = {
  inside_dhaka: { code: "inside_dhaka", name: "Inside Dhaka (1-2 days)", charge: 60 },
  outside_dhaka: { code: "outside_dhaka", name: "Outside Dhaka (3-5 days)", charge: 120 },
};

export const PICKUP_STORES = [
  { storeId: "store-1", name: "Store 1", address: "আপনার দোকানের ঠিকানা" },
];

// Partial payment: ডেলিভারি চার্জ অগ্রিম। চার্জ ০ হলে (pickup) মোট টাকার ১০%।
export const PARTIAL_FALLBACK_PERCENT = 10;

export const getDeliveryServices = (district) => {
  if (!district) return [];
  return district === "Dhaka"
    ? [DELIVERY_SERVICES.inside_dhaka]
    : [DELIVERY_SERVICES.outside_dhaka];
};

export const getPartialAmount = (total, deliveryCharge) =>
  Math.min(
    total,
    deliveryCharge > 0
      ? deliveryCharge
      : Math.ceil((total * PARTIAL_FALLBACK_PERCENT) / 100)
  );