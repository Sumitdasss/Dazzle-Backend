import express from "express";
import { rateLimit } from "express-rate-limit";
import { getUserId } from "../Utils/getUserId.js";
// ⚠️ আপনার auth middleware-এর path বসান
import { isAuthenticated } from "../middlewares/Auth.middleware.js";
import {
  getCheckoutConfig,
  getCartProducts,
  createOrder,
  getMyOrders,
  getMyOrder,
  cancelMyOrder,
  requireRoles,
  getAllOrders,
  updateOrderStatus,
} from "../Controller/oder.controller.js";
import {
  bkashCallback,
  sslSuccess,
  sslFail,
  sslCancel,
  sslIpn,
} from "../Controller/Payment.controller.js";

const OrderRouter = express.Router();
const form = express.urlencoded({ extended: false });
const staff = requireRoles("admin", "subadmin", "order_manager");

// একজন ইউজার ১৫ মিনিটে সর্বোচ্চ ১০ বার অর্ডার দিতে পারবে
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => String(getUserId(req)),
  message: { success: false, message: "Too many attempts. Try again later." },
});

// গেটওয়ে থেকে আসে, তাই এগুলোতে login লাগে না
OrderRouter.get("/payment/bkash/callback", bkashCallback);
OrderRouter.post("/payment/sslcommerz/success", form, sslSuccess);
OrderRouter.post("/payment/sslcommerz/fail", form, sslFail);
OrderRouter.post("/payment/sslcommerz/cancel", form, sslCancel);
OrderRouter.post("/payment/sslcommerz/ipn", form, sslIpn);

OrderRouter.get("/checkout-config", getCheckoutConfig);
OrderRouter.post("/cart-products", getCartProducts);

OrderRouter.post("/", isAuthenticated, orderLimiter, createOrder);
OrderRouter.get("/my-orders", isAuthenticated, getMyOrders);
OrderRouter.get("/my-orders/:orderId", isAuthenticated, getMyOrder);
OrderRouter.patch("/my-orders/:orderId/cancel", isAuthenticated, cancelMyOrder);

OrderRouter.get("/admin", isAuthenticated, staff, getAllOrders);
OrderRouter.patch("/admin/:orderId/status", isAuthenticated, staff, updateOrderStatus);

export default OrderRouter;