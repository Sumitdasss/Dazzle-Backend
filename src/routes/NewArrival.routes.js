
import express from "express";

import {
  getPublicNewArrivals,
  getAdminNewArrivals,
  updateNewArrivals,
  updateBackground,
  addBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
} from "../Controller/newArrival.controller.js";

// তোমার Upload Middleware-এর প্রকৃত Path অনুযায়ী Import Path ঠিক করবে।
import upload from "../middlewares/upload.js";

const NewArrivalrouter = express.Router();

// ==========================================
// PUBLIC
// ==========================================

NewArrivalrouter.get(
  "/getPublicNewArrivals",
  getPublicNewArrivals
);

// ==========================================
// ADMIN: GET
// ==========================================

NewArrivalrouter.get(
  "/getAdminNewArrivals",
  getAdminNewArrivals
);

// ==========================================
// ADMIN: UPDATE SECTION + PRODUCTS
// ==========================================

NewArrivalrouter.put(
  "/updateNewArrivals",
  updateNewArrivals
);

// ==========================================
// ADMIN: UPDATE BACKGROUND
// ==========================================

NewArrivalrouter.put(
  "/admin/updateBackground",
  upload.single("image"),
  updateBackground
);

// ==========================================
// ADMIN: BANNERS
// ==========================================

NewArrivalrouter.post(
  "/admin/addBanner",
  upload.single("image"),
  addBanner
);

NewArrivalrouter.put(
  "/admin/updateBanner/:bannerId",
  upload.single("image"),
  updateBanner
);

NewArrivalrouter.put(
  "/admin/banners/order",
  reorderBanners
);

NewArrivalrouter.delete(
  "/admin/deleteBanner/:bannerId",
  deleteBanner
);

export default NewArrivalrouter;
