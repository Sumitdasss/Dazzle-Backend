import express from "express";

import {
  addProduct,
  updateProduct,
  getProductCostsForReport,
  getAllProduct,
  getProducts,
  getPublicCompareProducts,
  getProductById,
  deleteProduct,
  createReview,
  getProductReviews,
  getReviewSummary,
  getDesktopProducts,
} from "../Controller/productHandeler.js";

import upload from "../middlewares/upload.js"; // Import your existing upload middleware
import { searchProducts } from "../Controller/searchHandeler.js";

// তোমার existing upload middleware এখানে import করবে
// import upload from "../Middleware/productUpload.js";

const productRouter = express.Router();

/* =========================================
   PRODUCT CREATE & UPDATE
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
========================================= */

// Get all products with filters
productRouter.get("/all", getAllProduct);

// Get products with search and pagination
productRouter.get("/search", getProducts);

// Desktop products
productRouter.get("/desktop", getDesktopProducts);

// Public compare search
productRouter.get("/compare", getPublicCompareProducts);

// Product costs for profit report
productRouter.get("/costs/report", getProductCostsForReport);

// Get single product
productRouter.get("/:id", getProductById);


/* =========================================
   PRODUCT REVIEW ROUTES
========================================= */

// Create Review
productRouter.post("/:productId/reviews", createReview);

// Get Product Reviews
productRouter.get("/:productId/reviews", getProductReviews);

// Get Review Summary
productRouter.get("/:productId/reviews/summary", getReviewSummary);
productRouter.get("/search/smart", searchProducts); // নতুন


export default productRouter;