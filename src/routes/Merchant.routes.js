
import express from "express";

import {
  applyMerchant,
  getMyApplication,
  getAllApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
} from "../Controller/Merchant.controller.js";

import {
  merchantLogoUpload,
} from "../middlewares/upload.js";

import {
  protect,
} from "../middlewares/Auth.middleware.js";

const Merchantrouter = express.Router();

// ==========================================
// CUSTOMER ROUTES
// ==========================================

// Apply for merchant with shop logo
Merchantrouter.post(
  "/apply",
  protect,
  merchantLogoUpload.single("storeLogo"),
  applyMerchant
);

// Get own merchant application
Merchantrouter.get(
  "/my-application",
  protect,
  getMyApplication
);

// ==========================================
// ADMIN ROUTES
// ==========================================

// Get all applications
Merchantrouter.get(
  "/applications",
  protect,
  getAllApplications
);

// Get application details
Merchantrouter.get(
  "/application/:id",
  protect,
  getApplicationById
);

// Approve merchant
Merchantrouter.patch(
  "/approve/:id",
  protect,
  approveApplication
);

// Reject merchant
Merchantrouter.patch(
  "/reject/:id",
  protect,
  rejectApplication
);

export default Merchantrouter;
