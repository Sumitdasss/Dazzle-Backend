
import { Router } from "express";

import {
  getActiveFlashSale,
  getFlashSaleBySlug,
  getAllFlashSales,
  createFlashSale,
  updateFlashSale,
  deleteFlashSale,
} from "../Controller/flashSale.controller.js";

const flashsellRouter = Router();

// Get active flash sale
flashsellRouter.get("/active", getActiveFlashSale);

// Get all flash sales
flashsellRouter.get("/getAllFlashSales", getAllFlashSales);

// Get flash sale by slug
flashsellRouter.get(
  "/getFlashSaleBySlug/:slug",
  getFlashSaleBySlug
);

// Create flash sale
flashsellRouter.post(
  "/createFlashSale",
  createFlashSale
);

// Update flash sale
flashsellRouter.put(
  "/updateFlashSale/:id",
  updateFlashSale
);

// Delete flash sale
flashsellRouter.delete(
  "/deleteFlashSale/:id",
  deleteFlashSale
);

export default flashsellRouter;
