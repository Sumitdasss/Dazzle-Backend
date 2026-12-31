
import express from "express";

import {
  getPublicMostPopular,
  getAdminMostPopular,
  updateMostPopular,
  updateMostPopularBanner,
  deleteMostPopularBanner,
} from "../Controller/mostPopular.controller.js";

import upload from "../middlewares/upload.js";

const MostPopularrouter = express.Router();

// Public section
MostPopularrouter.get("/public", getPublicMostPopular);

// Admin section
MostPopularrouter.get("/getAdminMostPopular", getAdminMostPopular);

MostPopularrouter.put("/admin/updateMostPopular", updateMostPopular);

// Update one of the 3 banner slots
MostPopularrouter.put(
  "/admin/updateMostPopularBanner/:slot",
  upload.single("image"),
  updateMostPopularBanner
);

// Delete banner image (slot remains)
MostPopularrouter.delete(
  "/admin/deleteMostPopularBanner/:slot",
  deleteMostPopularBanner
);

export default MostPopularrouter;
