
import express from "express";

import {
  createGiftVoucher,
  getAllGiftVouchers,
  getGiftVoucherById,
  updateGiftVoucher,
  deleteGiftVoucher,
  applyGiftVoucher,
  redeemGiftVoucher,
} from "../Controller/GiftVoucher.controller.js";



const giftvoucherRouter = express.Router();

// Customer
giftvoucherRouter.post("/apply",  applyGiftVoucher);
giftvoucherRouter.post("/redeem", redeemGiftVoucher);

// Admin
giftvoucherRouter.post(
  "/createGiftVoucher/create",

  createGiftVoucher
);

giftvoucherRouter.get(
  "/getAllGiftVouchers/allGiftVouchers",

  getAllGiftVouchers
);

giftvoucherRouter.get(
  "/getGiftVoucherById/:id",

  getGiftVoucherById
);

giftvoucherRouter.patch(
  "/updateGiftVoucher/:id",

  updateGiftVoucher
);

giftvoucherRouter.delete(
  "/deleteGiftVoucher/:id",
 deleteGiftVoucher
);

export default giftvoucherRouter;
