
import express from "express";

import {
  createCoupon,
  getAllCoupons,
  getCouponById,
  updateCoupon,
  deleteCoupon,
  applyCoupon,
  removeCoupon,
} from "../Controller/Coupon.controller.js";



const couponRouter = express.Router();

// Customer
couponRouter.post("/apply",  applyCoupon);
couponRouter.post("/remove",  removeCoupon);

// Admin
couponRouter.post(
  "/createCoupon/create",

  createCoupon
);

couponRouter.get(
  "/getAllCoupons/allCoupons",

  getAllCoupons
);

couponRouter.get(
  "/getCouponById/:id",

  getCouponById
);

couponRouter.patch(
  "/updateCoupon/:id",

  updateCoupon
);

couponRouter.delete(
  "/deleteCoupon/:id",

  deleteCoupon
);

export default couponRouter;
