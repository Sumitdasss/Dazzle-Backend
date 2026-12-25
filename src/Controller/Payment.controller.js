import MainOrder from "../Model/Oder.model.js";
import { releaseStock } from "../utils/inventory.js";
import { executeBkashPayment, queryBkashPayment } from "../services/bkash.js";
import { validateSslPayment } from "../services/sslcommerz.js";

const redirect = (res, status, order) => {
  const query = new URLSearchParams({ status, orderId: order?.orderId || "" });
  res.redirect(303, `${process.env.FRONTEND_URL}/order-status?${query}`);
};

const markPaid = async (order, extra) => {
  const cancelled = order.status === "cancelled";
  const due = Math.max(order.totalAmount - order.paymentAmount, 0);

  // একই পেমেন্ট দুইবার (callback + IPN) প্রসেস হবে না
  await MainOrder.updateOne(
    { _id: order._id, paymentStatus: { $in: ["pending", "failed", "cancelled"] } },
    {
      $set: {
        // বাতিল অর্ডারে টাকা এলে admin দেখে refund/চালু করবেন
        paymentStatus: cancelled ? "review" : due > 0 ? "partially_paid" : "paid",
        paidAmount: order.paymentAmount,
        dueAmount: due,
        paidAt: new Date(),
        ...extra,
      },
    }
  );
  return cancelled ? "review" : "success";
};

const markFailed = async (order, paymentStatus) => {
  const updated = await MainOrder.findOneAndUpdate(
    { _id: order._id, paymentStatus: "pending" },
    { $set: { paymentStatus, status: "cancelled" } }
  );
  if (updated) await releaseStock(order._id);
};

// ---------- bKash ----------
export const bkashCallback = async (req, res) => {
  let order;
  try {
    const { paymentID, status } = req.query;
    if (typeof paymentID !== "string") return redirect(res, "failed");

    order = await MainOrder.findOne({ bkashPaymentId: paymentID });
    if (!order) return redirect(res, "failed");
    if (["paid", "partially_paid"].includes(order.paymentStatus)) {
      return redirect(res, "success", order);
    }
    // বাতিল অর্ডারে execute করা হবে না, তাই টাকা কাটবে না
    if (order.status === "cancelled") return redirect(res, "failed", order);

    let result;
    if (status === "success") {
      try {
        result = await executeBkashPayment(paymentID);
      } catch {
        result = null;
      }
    }
    // execute-এর উত্তর অস্পষ্ট হলে বা status success না হলে bKash থেকে যাচাই
    if (result?.transactionStatus !== "Completed") {
      result = await queryBkashPayment(paymentID);
      // অবস্থা জানা না গেলে failed ধরা হবে না, review-তে যাবে
      if (!result?.transactionStatus) throw new Error("Unknown bKash status");
    }

    if (
      result.transactionStatus === "Completed" &&
      Number(result.amount) === order.paymentAmount
    ) {
      const state = await markPaid(order, { bankTransactionId: result.trxID });
      return redirect(res, state, order);
    }

    await markFailed(order, status === "cancel" ? "cancelled" : "failed");
    return redirect(res, status === "cancel" ? "cancelled" : "failed", order);
  } catch (error) {
    console.error("bKash callback:", error.message);
    if (order) {
      await MainOrder.updateOne(
        { _id: order._id, paymentStatus: "pending" },
        { paymentStatus: "review" }
      );
    }
    return redirect(res, "review", order);
  }
};

// ---------- SSLCommerz ----------
const verifySsl = async (body = {}) => {
  const { tran_id: tranId, val_id: valId } = body;
  if (typeof tranId !== "string" || typeof valId !== "string") return {};

  const order = await MainOrder.findOne({ sslcommerzTranId: tranId });
  if (!order) return {};

  const data = await validateSslPayment(valId);
  const valid =
    ["VALID", "VALIDATED"].includes(data.status) &&
    data.tran_id === tranId &&
    data.currency_type === "BDT" &&
    Number(data.currency_amount) === order.sslcommerzExpectedAmount;

  if (!valid) return { order };

  const state = await markPaid(order, {
    sslcommerzValidationId: valId,
    bankTransactionId: data.bank_tran_id || null,
  });
  return { order, state };
};

export const sslSuccess = async (req, res) => {
  try {
    const { order, state } = await verifySsl(req.body);
    redirect(res, state || "review", order);
  } catch (error) {
    console.error("SSL success:", error.message);
    redirect(res, "review");
  }
};

export const sslIpn = async (req, res) => {
  try {
    await verifySsl(req.body);
    res.sendStatus(200);
  } catch (error) {
    console.error("SSL IPN:", error.message);
    res.sendStatus(500);
  }
};

const sslFailure = (paymentStatus) => async (req, res) => {
  try {
    const tranId = req.body?.tran_id;
    const order =
      typeof tranId === "string"
        ? await MainOrder.findOne({ sslcommerzTranId: tranId })
        : null;
    if (order) await markFailed(order, paymentStatus);
    redirect(res, paymentStatus, order);
  } catch (error) {
    console.error("SSL failure:", error.message);
    redirect(res, "review");
  }
};

export const sslFail = sslFailure("failed");
export const sslCancel = sslFailure("cancelled");