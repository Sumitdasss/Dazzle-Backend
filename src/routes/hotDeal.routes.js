
import express from "express";

import {
  getPublicHotDeal,
  getAdminHotDeal,
  updateHotDeal,
} from "../Controller/hotDeal.controller.js";

const HotDealrouter = express.Router();

// ==========================================
// PUBLIC ROUTE
// ==========================================

HotDealrouter.get(
  "/getPublicHotDeal",
  getPublicHotDeal
);

// ==========================================
// ADMIN ROUTES
// ==========================================

HotDealrouter.get(
  "/getAdminHotDeal",
  getAdminHotDeal
);

HotDealrouter.put(
  "/admin/updateHotDeal",
  updateHotDeal
);

export default HotDealrouter;
