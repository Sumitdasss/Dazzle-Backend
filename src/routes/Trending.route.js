
import express from "express";

import {
  getPublicTrending,
  getAdminTrending,

  updateTrending,
  addBanner,
  updateBanner,
  reorderBanners,
  deleteBanner,
} from "../Controller/Trending.controller.js";
import {searchProducts} from "../Controller/searchHandeler.js"
import upload from "../middlewares/upload.js";

const trendingRouter = express.Router();

// ==========================================
// PUBLIC ROUTES
// ==========================================

trendingRouter.get("/getPublicTrending", getPublicTrending);

// ==========================================
// ADMIN: TRENDING PRODUCTS
// ==========================================

// Get all trending products and banners
trendingRouter.get("/admin/getTrending", getAdminTrending);

// Update trending settings and products
trendingRouter.put("/admin/updateTrending", updateTrending);

trendingRouter.get("/search/smart", searchProducts)

// ==========================================
// ADMIN: BANNERS
// ==========================================

// Add banner
trendingRouter.post(
  "/admin/banners",
  upload.single("image"),
  addBanner
);

// Reorder banners
trendingRouter.put(
  "/admin/banners/order",
  reorderBanners
);

// Update banner
trendingRouter.put(
  "/admin/banners/:bannerId",
  upload.single("image"),
  updateBanner
);

// Delete banner
trendingRouter.delete(
  "/admin/banners/:bannerId",
  deleteBanner
);

export default trendingRouter;
