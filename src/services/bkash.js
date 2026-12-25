// bKash Tokenized Checkout
const call = async (path, headers, body) => {
  const response = await fetch(`${process.env.BKASH_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  return response.json();
};

let cached = { token: null, expiresAt: 0 };

const getToken = async () => {
  if (cached.token && Date.now() < cached.expiresAt) return cached.token;

  const data = await call(
    "/tokenized/checkout/token/grant",
    { username: process.env.BKASH_USERNAME, password: process.env.BKASH_PASSWORD },
    { app_key: process.env.BKASH_APP_KEY, app_secret: process.env.BKASH_APP_SECRET }
  );
  if (!data.id_token) throw new Error(data.statusMessage || "bKash token failed");

  cached = { token: data.id_token, expiresAt: Date.now() + 50 * 60 * 1000 };
  return cached.token;
};

const authHeaders = async () => ({
  Authorization: await getToken(),
  "X-APP-Key": process.env.BKASH_APP_KEY,
});

export const createBkashPayment = async (order) => {
  const data = await call("/tokenized/checkout/create", await authHeaders(), {
    mode: "0011",
    payerReference: order.phone,
    callbackURL: `${process.env.BACKEND_URL}/api/orders/payment/bkash/callback`,
    amount: order.paymentAmount.toFixed(2),
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: order.orderId,
  });

  if (!data.paymentID || !data.bkashURL) {
    throw new Error(data.statusMessage || "bKash payment create failed");
  }
  return { paymentId: data.paymentID, url: data.bkashURL };
};

export const executeBkashPayment = async (paymentID) =>
  call("/tokenized/checkout/execute", await authHeaders(), { paymentID });

export const queryBkashPayment = async (paymentID) =>
  call("/tokenized/checkout/payment/status", await authHeaders(), { paymentID });