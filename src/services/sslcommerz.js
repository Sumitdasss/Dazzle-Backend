
const baseUrl = () =>
  process.env.SSL_IS_LIVE === "true"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

// Validate backend URL
const getBackendUrl = () => {
  const value = process.env.BACKEND_URL?.trim();

  if (!value) {
    throw new Error("BACKEND_URL is missing in environment variables");
  }

  try {
    const url = new URL(value);

    if (!["https:", "http:"].includes(url.protocol)) {
      throw new Error("Invalid protocol");
    }

    return url.origin;
  } catch {
    throw new Error(
      `Invalid BACKEND_URL: ${value}. Use a complete URL including https://`
    );
  }
};

export const createSslSession = async (order) => {
  const backendUrl = getBackendUrl();

  // তোমার route যদি /api/order দিয়ে mount করা থাকে
  const callback = `${backendUrl}/api/order/payment/sslcommerz`;

  const body = new URLSearchParams({
    store_id: process.env.SSL_STORE_ID,
    store_passwd: process.env.SSL_STORE_PASSWORD,

    total_amount: Number(order.paymentAmount).toFixed(2),
    currency: "BDT",
    tran_id: order.sslcommerzTranId,

    success_url: `${callback}/success`,
    fail_url: `${callback}/fail`,
    cancel_url: `${callback}/cancel`,
    ipn_url: `${callback}/ipn`,

    cus_name: order.customerName,
    cus_email: order.email || "noemail@example.com",
    cus_phone: order.phone,

    cus_add1: order.deliveryAddress || "Store Pickup",
    cus_city: order.district || "Dhaka",
    cus_country: "Bangladesh",

    shipping_method: "NO",
    product_name: order.products
      .map((p) => p.name)
      .join(", ")
      .slice(0, 250),

    product_category: "General",
    product_profile: "general",
  });

  const response = await fetch(
    `${baseUrl()}/gwprocess/v4/api.php`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(30000),
    }
  );

  const data = await response.json();

  if (!response.ok || data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new Error(
      data.failedreason || "SSLCommerz session initialization failed"
    );
  }

  return data.GatewayPageURL;
};

export const validateSslPayment = async (valId) => {
  const query = new URLSearchParams({
    val_id: valId,
    store_id: process.env.SSL_STORE_ID,
    store_passwd: process.env.SSL_STORE_PASSWORD,
    format: "json",
  });

  const response = await fetch(
    `${baseUrl()}/validator/api/validationserverAPI.php?${query}`,
    { signal: AbortSignal.timeout(30000) }
  );

  if (!response.ok) {
    throw new Error("SSLCommerz payment validation request failed");
  }

  return response.json();
};

export const querySslTransaction = async (tranId) => {
  const query = new URLSearchParams({
    tran_id: tranId,
    store_id: process.env.SSL_STORE_ID,
    store_passwd: process.env.SSL_STORE_PASSWORD,
    format: "json",
  });

  const response = await fetch(
    `${baseUrl()}/validator/api/merchantTransIDvalidationAPI.php?${query}`,
    { signal: AbortSignal.timeout(15000) }
  );

  if (!response.ok) {
    throw new Error("SSLCommerz transaction query failed");
  }

  return response.json();
};
