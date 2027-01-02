import express from "express";

import {
  applyMerchant,
  getMyApplication,
  getAllApplications,
  getApplicationById,
  approveApplication,
  rejectApplication,
} from "../Controller/Merchant.controller.js";

import { merchantLogoUpload } from "../middlewares/upload.js";

import {
  protect,
  adminAndSubadmin,
} from "../middlewares/Auth.middleware.js";

const Merchantrouter = express.Router();

// Merchant application
Merchantrouter.post(
  "/apply",
  protect,
  merchantLogoUpload.single("storeLogo"),
  applyMerchant
);

// Current user's application + Reviewer information
Merchantrouter.get(
  "/my-application",
  protect,
  getMyApplication
);

// Admin / Subadmin: all applications
Merchantrouter.get(
  "/applications",
  protect,
  adminAndSubadmin,
  getAllApplications
);

// Admin / Subadmin: application details
Merchantrouter.get(
  "/application/:id",
  protect,
  adminAndSubadmin,
  getApplicationById
);

// Admin / Subadmin: approve
Merchantrouter.patch(
  "/approve/:id",
  protect,
  adminAndSubadmin,
  approveApplication
);

// Admin / Subadmin: reject
Merchantrouter.patch(
  "/reject/:id",
  protect,
  adminAndSubadmin,
  rejectApplication
);

export default Merchantrouter;