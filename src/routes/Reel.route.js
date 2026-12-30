import express from "express";

import {
  getPublicReels,
  getAdminReels,
  searchReelProducts,
  addReel,
  updateReel,
  reorderReels,
  deleteReel,
} from "../Controller/reel.Controller.js";

import { reelUpload } from "../middlewares/upload.js";
import {searchProducts} from "../Controller/searchHandeler.js"
const reelRouter = express.Router();

const multerUpload = reelUpload.fields([
  { name: "video", maxCount: 1 },
  { name: "thumbnail", maxCount: 1 },
]);

const reelFiles = (req, res, next) =>
  multerUpload(req, res, (err) =>
    err
      ? res.status(400).json({ success: false, message: err.message })
      : next()
  );

/* =========================================
   PUBLIC ROUTES
========================================= */

reelRouter.get("/getPublicReels", getPublicReels);

/* =========================================
   ADMIN ROUTES
   (fixed paths first, "/:id" must stay last)
   TODO: admin auth middleware বসান
========================================= */

reelRouter.get("/admin/getAdminReels", getAdminReels);
reelRouter.get("/admin/search", searchProducts);
reelRouter.post("/admin/addReel", reelFiles, addReel);
reelRouter.put("/admin/order", reorderReels);
reelRouter.put("/updateReel/:id", reelFiles, updateReel);
reelRouter.delete("/deleteReel/:id", deleteReel);

export default reelRouter;