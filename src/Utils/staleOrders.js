import MainOrder from "../Model/Oder.model.js";
import { releaseStock } from "./inventory.js";
import { queryBkashPayment } from "../services/bkash.js";
import { querySslTransaction } from "../services/sslcommerz.js";

const TIMEOUT_MINUTES = 30;

// পেমেন্ট ছেড়ে দেওয়া অর্ডার বাতিল করে স্টক ফেরত দেয়।
// Vercel-এ background cron চলে না, তাই নতুন অর্ডারের সময় এটা চলে।
export const releaseStaleOrders = async (limit = 3) => {
  const orders = await MainOrder.find({
    paymentStatus: "pending",
    stockReserved: true,
    createdAt: { $lt: new Date(Date.now() - TIMEOUT_MINUTES * 60 * 1000) },
  })
    .sort({ createdAt: 1 })
    .limit(limit);

  for (const order of orders) {
    try {
      // টাকা কাটা হয়ে থাকতে পারে কি না আগে গেটওয়ে থেকে যাচাই
      let paid = false;
      if (order.paymentGateway === "bkash" && order.bkashPaymentId) {
        const data = await queryBkashPayment(order.bkashPaymentId);
        if (!data?.transactionStatus) continue;
        paid = data.transactionStatus === "Completed";
      } else if (order.paymentGateway === "sslcommerz") {
        const data = await querySslTransaction(order.sslcommerzTranId);
        if (data?.APIConnect !== "DONE") continue;
        paid = (data.element || []).some((t) =>
          ["VALID", "VALIDATED"].includes(t.status)
        );
      }

      const updated = await MainOrder.updateOne(
        { _id: order._id, paymentStatus: "pending" },
        paid
          ? { paymentStatus: "review" }
          : { paymentStatus: "cancelled", status: "cancelled" }
      );
      if (!paid && updated.modifiedCount) await releaseStock(order._id);
    } catch (error) {
      console.error("Stale order check failed:", order.orderId, error.message);
    }
  }
};