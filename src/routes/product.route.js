import express from "express";

import {
  addProduct,
  updateProduct,
  getProductCostsForReport,
  getAllProduct,
  getProducts,
  getPublicCompareProducts,
  getProductById,
  getProductBySlug,
  deleteProduct,
  createReview,
  getProductReviews,
  getReviewSummary,
  getDesktopProducts,
} from "../Controller/productHandeler.js";

import upload from "../middlewares/upload.js";
import { searchProducts } from "../Controller/searchHandeler.js";

const productRouter = express.Router();

/* =========================================
   PRODUCT CREATE, UPDATE & DELETE
========================================= */

// Add Product
productRouter.post(
  "/addProduct",
  upload.fields([
    { name: "images", maxCount: 10 },
    { name: "colorImages", maxCount: 20 },
    { name: "descriptionSectionImages", maxCount: 20 },
  ]),
  addProduct
);

// Update Product
productRouter.put(
  "/:id",
  upload.fields([
    { name: "images", maxCount: 10 },
    { name: "colorImages", maxCount: 20 },
    { name: "descriptionSectionImages", maxCount: 20 },
  ]),
  updateProduct
);

// Delete Product
productRouter.delete("/:id", deleteProduct);

/* =========================================
   PRODUCT GET ROUTES
   (fixed paths first, "/:id" must stay last)
========================================= */

// Get all products with filters
productRouter.get("/all", getAllProduct);

// Get products with search and pagination
productRouter.get("/search", getProducts);

// Smart search
productRouter.get("/search/smart", searchProducts);

// Desktop products
productRouter.get("/desktop", getDesktopProducts);

// Public compare search
productRouter.get("/compare", getPublicCompareProducts);

// Product costs for profit report
productRouter.get("/costs/report", getProductCostsForReport);

// Single product by slug (storefront details page)
productRouter.get("/productslugs/:slug", getProductBySlug);

/* =========================================
   PRODUCT REVIEW ROUTES
========================================= */

// Create Product Review (up to 5 images, field name: "images")
productRouter.post(
  "/:productId/reviews",
  upload.array("images", 5),
  createReview
);

// Get Product Reviews
productRouter.get("/:productId/reviews", getProductReviews);

// Get Review Summary
productRouter.get("/:productId/reviews/summary", getReviewSummary);

// Single product by id (keep last, it matches any single segment)
productRouter.get("/:id", getProductById);

export default productRouter;