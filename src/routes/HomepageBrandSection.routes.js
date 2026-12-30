
import express from "express";

import upload from "../middlewares/upload.js";

import {
  getPublicHomepageBrandSection,
  getAdminHomepageBrandSection,
  updateHomepageBrandSection,
  addHomepageBanner,
  updateHomepageBanner,
  reorderHomepageBanners,
  deleteHomepageBanner,
} from "../Controller/HomepageBrandSection.controller.js";

const HomeBrandrouter = express.Router();

// ==========================================
// PUBLIC
// ==========================================

HomeBrandrouter.get(
  "/getPublicHomepageBrandSection",
  getPublicHomepageBrandSection
);

// ==========================================
// ADMIN
// ==========================================

HomeBrandrouter.get(
  "/admin",
  getAdminHomepageBrandSection
);

HomeBrandrouter.put(
  "/admin/update",
  updateHomepageBrandSection
);

// BANNER MANAGEMENT

HomeBrandrouter.post(
  "/admin/banners",
  upload.single("image"),
  addHomepageBanner
);

HomeBrandrouter.put(
  "/admin/banners/:bannerId",
  upload.single("image"),
  updateHomepageBanner
);

HomeBrandrouter.patch(
  "/admin/banners/reorder",
  reorderHomepageBanners
);

HomeBrandrouter.delete(
  "/admin/banners/:bannerId",
  deleteHomepageBanner
);

export default HomeBrandrouter;
