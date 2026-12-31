
import express from "express";

import {
  getPublicNewArrivals,
  getAdminNewArrivals,
  updateNewArrivals,
  addBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
} from "../Controller/newArrival.controller.js";

import upload from "../middlewares/upload.js";

const NewArrivalsrouter = express.Router();

// ==========================================
// PUBLIC
// ==========================================

NewArrivalsrouter.get(
  "/getPublicNewArrivals",
  getPublicNewArrivals
);

// ==========================================
// ADMIN
// ==========================================

NewArrivalsrouter.get(
  "/getAdminNewArrivals",
  getAdminNewArrivals
);

NewArrivalsrouter.put(
  "/updateNewArrivals",
  updateNewArrivals
);

// ==========================================
// ADMIN BANNERS
// ==========================================

NewArrivalsrouter.post(
  "/admin/addBanner",
  upload.single("image"),
  addBanner
);

NewArrivalsrouter.put(
  "/admin/banners/order",
  reorderBanners
);

NewArrivalsrouter.put(
  "/admin/updateBanner/:bannerId",
  upload.single("image"),
  updateBanner
);

NewArrivalsrouter.delete(
  "/admin/deleteBanner/:bannerId",
  deleteBanner
);

export default NewArrivalsrouter;
