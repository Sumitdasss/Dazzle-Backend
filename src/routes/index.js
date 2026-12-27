import express from "express";
import CategoryRouter from "./category.route.js";
import productRouter from "./product.route.js";
import AuthRouter from "./Auth.route.js";
import resetRouter from "./PasswordReset.route.js";
import giftvoucherRouter from "./GiftVoucher.route.js";
import couponRouter from "./Coupon.route.js";
import OrderRouter from "./Oder.route.js";
import flashsellRouter from "./flashSale.routes.js";

const router = express.Router();

router.use("/category", CategoryRouter);
router.use("/products", productRouter);
router.use("/auth", AuthRouter);
router.use("/reset-password", resetRouter);
router.use("/gift-voucher", giftvoucherRouter);
router.use("/coupons", couponRouter);
router.use("/order", OrderRouter);
router.use("/Flashsell", flashsellRouter);

export default router;
