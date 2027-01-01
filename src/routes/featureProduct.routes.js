
import express from "express";

import {
  getPublicFeatureProducts,
  getAdminFeatureProducts,
  updateFeatureProducts,
  addFeatureBanner,
  updateFeatureBanner,
  reorderFeatureBanners,
  deleteFeatureBanner,
  updateFeatureBackground,
} from "../Controller/featureProduct.controller.js";

import upload from "../middlewares/upload.js";

const FeatureProductrouter = express.Router();

// ==========================================
// PUBLIC
// ==========================================

FeatureProductrouter.get(
  "/getPublicFeatureProducts",
  getPublicFeatureProducts
);

// ==========================================
// ADMIN: GET
// ==========================================

FeatureProductrouter.get(
  "/getAdminFeatureProducts",
  getAdminFeatureProducts
);

// ==========================================
// ADMIN: UPDATE SECTION + PRODUCTS
// ==========================================

FeatureProductrouter.put(
  "/updateFeatureProducts",
  updateFeatureProducts
);

// ==========================================
// ADMIN: UPDATE BACKGROUND
// ==========================================

FeatureProductrouter.put(
  "/admin/updateBackground",
  upload.single("image"),
  updateFeatureBackground
);

// ==========================================
// ADMIN: ADD BANNER
// ==========================================

FeatureProductrouter.post(
  "/admin/addBanner",
  upload.single("image"),
  addFeatureBanner
);

// ==========================================
// ADMIN: UPDATE BANNER
// ==========================================

FeatureProductrouter.put(
  "/admin/updateBanner/:bannerId",
  upload.single("image"),
  updateFeatureBanner
);

// ==========================================
// ADMIN: REORDER BANNERS
// ==========================================

FeatureProductrouter.put(
  "/admin/banners/order",
  reorderFeatureBanners
);

// ==========================================
// ADMIN: DELETE BANNER
// ==========================================

FeatureProductrouter.delete(
  "/admin/deleteBanner/:bannerId",
  deleteFeatureBanner
);

export default FeatureProductrouter;
