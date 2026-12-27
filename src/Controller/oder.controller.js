import crypto from "node:crypto";
import mongoose from "mongoose";
import MainOrder from "../Model/Oder.model.js";
import User from "../Model/User.model.js";
import Product from "../Model/Product.model.js";
import {
  PICKUP_STORES,
  getDeliveryServices,
  getPartialAmount,
} from "../Config/checkout.js";
import { HttpError, asyncHandler } from "../Utils/httpError.js";
import { buildOrderItems, reserveStock, releaseStock } from "../Utils/inventory.js";
import { createBkashPayment } from "../services/bkash.js";
import * as sslcommerz from "../services/sslcommerz.js";
import { applyCouponToOrder, redeemVoucher } from "../Utils/discount.js";
import { getUserId } from "../Utils/getUserId.js";
import { releaseStaleOrders } from "../Utils/staleOrders.js";

const text = (value) => (typeof value === "string" ? value.trim() : "");
const randomId = (prefix) =>
  `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(5).toString("hex")}`.toUpperCase();

export const getCheckoutConfig = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    services: getDeliveryServices(text(req.query.district)),
    stores: PICKUP_STORES,
  });
});

// checkout পেজের জন্য সর্বশেষ দাম, ভেরিয়েন্ট ও স্টক (costPrice পাঠানো হয় না)
export const getCartProducts = asyncHandler(async (req, res) => {
  const ids = (Array.isArray(req.body?.productIds) ? req.body.productIds : [])
    .filter((id) => mongoose.isValidObjectId(id))
    .slice(0, 50);

  const products = await Product.find({ _id: { $in: ids }, isActive: { $ne: false } })
    .select(
      "price discountPrice stock variants._id variants.sku variants.color " +
        "variants.ram variants.storage variants.variantName variants.region " +
        "variants.price variants.stock"
    )
    .lean();

  res.json({ success: true, products });
});

const sendCreated = (res, order, gatewayUrl) =>
  res.status(201).json({
    success: true,
    orderId: order.orderId,
    gatewayUrl: gatewayUrl || null,
  });

export const createOrder = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  const body = req.body || {};

  const checkoutKey = text(body.checkoutKey);
  if (!checkoutKey) throw new HttpError(400, "checkoutKey is required");

  const existing = await MainOrder.findOne({ customer: userId, checkoutKey })
    .select("+gatewayUrl");
  if (existing) {
    const waiting = existing.paymentStatus === "pending";
    if (existing.status === "cancelled" || (waiting && !existing.gatewayUrl)) {
      throw new HttpError(409, "Previous attempt failed or is processing. Check My Orders.");
    }
    return sendCreated(res, existing, waiting ? existing.gatewayUrl : null);
  }

  if (body.termsAgreed !== true) {
    throw new HttpError(400, "Please accept the Terms & Conditions");
  }

  const deliveryMethod = body.deliveryMethod;
  if (!["courier_service", "shop_pickup"].includes(deliveryMethod)) {
    throw new HttpError(400, "Invalid delivery method");
  }

  const customerName = text(body.customerName);
  const phone = text(body.phone);
  if (customerName.length < 2) throw new HttpError(400, "Full name is required");
  if (!/^01[3-9]\d{8}$/.test(phone)) {
    throw new HttpError(400, "Enter a valid 11 digit mobile number");
  }

  let delivery = {};
  let deliveryCharge = 0;

  if (deliveryMethod === "courier_service") {
    const district = text(body.district);
    const selectArea = text(body.area);
    const deliveryAddress = text(body.fullAddress);
    if (!district || !selectArea || !deliveryAddress) {
      throw new HttpError(400, "District, area and full address are required");
    }
    const service = getDeliveryServices(district).find(
      (s) => s.code === body.deliveryServiceCode
    );
    if (!service) throw new HttpError(400, "Select a delivery service");

    deliveryCharge = service.charge;
    delivery = {
      division: text(body.division),
      district,
      selectArea,
      deliveryAddress,
      deliveryService: { code: service.code, name: service.name },
    };
  } else {
    const store = PICKUP_STORES.find((s) => s.storeId === body.pickupStoreId);
    if (!store) throw new HttpError(400, "Select a pickup store");
    delivery = { pickupStore: store };
  }

  const { paymentMethod } = body;
  if (!["cash_on_delivery", "online_payment", "partial_payment"].includes(paymentMethod)) {
    throw new HttpError(400, "Invalid payment method");
  }
  const isOnline = paymentMethod !== "cash_on_delivery";
  const gateway = isOnline ? body.paymentGateway : "";
  if (isOnline && !["bkash", "sslcommerz"].includes(gateway)) {
    throw new HttpError(400, "Select a payment gateway");
  }

  await releaseStaleOrders().catch((e) => console.error(e.message));

  const session = await mongoose.startSession();
  let order;

  try {
    await session.withTransaction(async () => {
      const products = await buildOrderItems(body.items, session);
      const subTotal = products.reduce((sum, item) => sum + item.subtotal, 0);

      // আগে coupon, তারপর voucher। দুটোই শুধু product-এর দাম থেকে কাটে
      const couponCode = text(body.couponCode).toUpperCase();
      const discountAmount = couponCode
        ? await applyCouponToOrder(couponCode, subTotal, userId, session)
        : 0;

      const voucherCode = text(body.voucherCode).toUpperCase();
      const voucherDiscount = voucherCode
        ? await redeemVoucher(voucherCode, subTotal - discountAmount, userId, session)
        : 0;

      const totalAmount =
        subTotal - discountAmount - voucherDiscount + deliveryCharge;

      // ইউজার যে দাম দেখেছে তার সাথে না মিললে অর্ডার হবে না
      if (Number(body.expectedTotal) !== totalAmount) {
        throw new HttpError(
          409,
          `Price has changed. New total is ৳${totalAmount}. Please refresh and try again.`,
          { totalAmount }
        );
      }

      if (isOnline && totalAmount <= 0) {
        throw new HttpError(400, "Nothing to pay online. Select Cash on Delivery.");
      }

      const paymentAmount =
        paymentMethod === "online_payment"
          ? totalAmount
          : paymentMethod === "partial_payment"
            ? getPartialAmount(totalAmount, deliveryCharge)
            : 0;

      await reserveStock(products, session);

      [order] = await MainOrder.create(
        [
          {
            orderId: randomId("ORD"),
            customer: userId,
            customerName,
            phone,
            email: text(body.email),
            note: text(body.note),
            ipAddress: req.ip || "",
            userAgent: req.get("user-agent") || "",
            products,
            deliveryMethod,
            ...delivery,
            subTotal,
            couponCode,
            discountAmount,
            voucherCode,
            voucherDiscount,
            deliveryCharge,
            totalAmount,
            dueAmount: totalAmount,
            paymentMethod,
            paymentGateway: gateway,
            paymentStatus: isOnline ? "pending" : "unpaid",
            paymentAmount,
            sslcommerzTranId: gateway === "sslcommerz" ? randomId("TXN") : null,
            sslcommerzExpectedAmount: gateway === "sslcommerz" ? paymentAmount : null,
            termsAgreed: true,
            checkoutKey,
            stockReserved: true,
            statusHistory: [{ status: "pending", note: "Order placed", updatedBy: userId }],
          },
        ],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  if (!isOnline) return sendCreated(res, order);

  try {
    let url;
    if (gateway === "bkash") {
      const payment = await createBkashPayment(order);
      order.bkashPaymentId = payment.paymentId;
      url = payment.url;
    } else {
      url = await sslcommerz.createSslSession(order);
    }
    order.gatewayUrl = url;
    await order.save();
    return sendCreated(res, order, url);
  } catch (error) {
    console.error("Payment init failed:", error.message);
    await releaseStock(order._id);
    await MainOrder.updateOne(
      { _id: order._id },
      { status: "cancelled", paymentStatus: "failed" }
    );
    throw new HttpError(502, "Payment gateway is unavailable. Please try again.");
  }
});

export const getMyOrders = asyncHandler(async (req, res) => {
  const orders = await MainOrder.find({ customer: getUserId(req) })
    .select("-products.costPrice -ipAddress -userAgent")
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, orders });
});

export const getMyOrder = asyncHandler(async (req, res) => {
  const order = await MainOrder.findOne({
    orderId: req.params.orderId,
    customer: getUserId(req),
  })
    .select("-products.costPrice -ipAddress -userAgent")
    .lean();
  if (!order) throw new HttpError(404, "Order not found");
  res.json({ success: true, order });
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const userId = getUserId(req);
  // শুধু pending এবং টাকা পরিশোধ হয়নি এমন COD অর্ডার
  const order = await MainOrder.findOneAndUpdate(
    {
      orderId: req.params.orderId,
      customer: userId,
      status: "pending",
      paymentMethod: "cash_on_delivery",
    },
    {
      $set: { status: "cancelled", paymentStatus: "cancelled", deliveryStatus: "cancelled" },
      $push: {
        statusHistory: { status: "cancelled", note: "Cancelled by customer", updatedBy: userId },
      },
    },
    { returnDocument: "after" }
  );
  if (!order) throw new HttpError(400, "This order cannot be cancelled");

  await releaseStock(order._id);
  res.json({ success: true, message: "Order cancelled" });
});

// ---------- ADMIN ----------

export const requireRoles = (...roles) => async (req, res, next) => {
  try {
    const user = await User.findById(getUserId(req)).select("role status").lean();
    if (!user || user.status !== "active" || !roles.includes(user.role)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const getAllOrders = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const filter = {};
  if (text(req.query.status)) filter.status = text(req.query.status);
  if (text(req.query.paymentStatus)) filter.paymentStatus = text(req.query.paymentStatus);

  const [orders, total] = await Promise.all([
    MainOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    MainOrder.countDocuments(filter),
  ]);
  res.json({ success: true, orders, total, page, pages: Math.ceil(total / limit) });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const status = text(req.body?.status);
  if (!MainOrder.schema.path("status").enumValues.includes(status)) {
    throw new HttpError(400, "Invalid status");
  }

  const order = await MainOrder.findOne({ orderId: req.params.orderId });
  if (!order) throw new HttpError(404, "Order not found");
  if (["cancelled", "returned"].includes(order.status)) {
    throw new HttpError(400, "Cancelled/returned order cannot be changed");
  }

  order.status = status;
  if (status === "delivered") {
    order.deliveryStatus = "delivered";
    if (order.paymentMethod !== "online_payment" || order.paymentStatus === "paid") {
      // ডেলিভারিতে বাকি টাকা আদায় হয়েছে
      order.paidAmount = order.totalAmount;
      order.dueAmount = 0;
      order.paymentStatus = "paid";
      order.paidAt = order.paidAt || new Date();
    }
  }
  order.statusHistory.push({
    status,
    note: text(req.body?.note),
    updatedBy: getUserId(req),
  });
  await order.save();

  if (["cancelled", "returned"].includes(status)) await releaseStock(order._id);
  res.json({ success: true, order });
});


export const sslPaymentSuccess = async (req, res) => {
  try {
    const { val_id, tran_id } = req.body;

    if (!val_id || !tran_id) {
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment/failed`
      );
    }

    const validation = await sslcommerz.validateSslPayment(val_id);

    if (
      validation.status !== "VALID" &&
      validation.status !== "VALIDATED"
    ) {
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment/failed`
      );
    }

    const order = await MainOrder.findOne({ sslcommerzTranId: tran_id });

    if (
      !order ||
      validation.tran_id !== tran_id ||
      Number(validation.amount) !== order.sslcommerzExpectedAmount
    ) {
      return res.redirect(
        `${process.env.FRONTEND_URL}/payment/failed`
      );
    }

    if (order.paymentStatus === "pending") {
      const due = order.totalAmount - order.paymentAmount;

      order.paymentStatus =
        order.status === "cancelled"
          ? "review"
          : due > 0
            ? "partially_paid"
            : "paid";
      order.paidAmount = order.paymentAmount;
      order.dueAmount = due;
      order.paidAt = new Date();
      order.sslcommerzValidationId = val_id;

      await order.save();
    }

    return res.redirect(
      `${process.env.FRONTEND_URL}/order/success?tran_id=${encodeURIComponent(tran_id)}`
    );
  } catch (error) {
    console.error("SSL Payment Success Error:", error);

    return res.redirect(
      `${process.env.FRONTEND_URL}/payment/failed`
    );
  }
};