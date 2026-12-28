import express from "express";
import { createBrand, createChildCategory, createMainCategory, createSubCategory, createSubChildCategory, deleteBrand, deleteChildCategory, deleteMainCategory, deleteSubCategory, deleteSubChildCategory, getAllBrands, getBrandById, getBrandBySlug, getBrandsByMainCategory, getChildCategoriesBySub, getFullCategoryTree, getMainCategories, getMainCategoryById, getSubCategoriesByMain, getSubChildCategoriesByChild, updateBrand, updateBrandBanners, updateChildCategory, updateMainCategory, updateSubCategory, updateSubChildCategory } from "../Controller/categoryHandeler.js";
import upload from "../middlewares/upload.js";
const CategoryRouter = express.Router();

const categoryUpload = upload.fields([
  { name: "image", maxCount: 1 },
  { name: "bannerImages", maxCount: 8 },
  { name: "brandImage", maxCount: 1 },
]);



// GET CATEGORY DATA
CategoryRouter.get("/tree", getFullCategoryTree);

CategoryRouter.get("/main", getMainCategories);
CategoryRouter.get("/main/:id", getMainCategoryById);

CategoryRouter.get("/sub/:mainCategoryId", getSubCategoriesByMain);

CategoryRouter.get("/child/:subCategoryId", getChildCategoriesBySub);

CategoryRouter.get(
  "/sub-child/:childCategoryId",
  getSubChildCategoriesByChild
);
CategoryRouter.post("/main",  categoryUpload, createMainCategory);
CategoryRouter.post("/sub",  categoryUpload, createSubCategory);
CategoryRouter.post("/child",  categoryUpload, createChildCategory);
CategoryRouter.post("/sub-child",  categoryUpload, createSubChildCategory);

// ---------- UPDATE ----------
CategoryRouter.put("/main/:id",  categoryUpload, updateMainCategory);
CategoryRouter.put("/sub/:id",  categoryUpload, updateSubCategory);
CategoryRouter.put("/child/:id",  categoryUpload, updateChildCategory);
CategoryRouter.put("/sub-child/:id",  categoryUpload, updateSubChildCategory);

// ---------- DELETE (ভেতরের সব category সহ) ----------
CategoryRouter.delete("/main/:id",  deleteMainCategory);
CategoryRouter.delete("/sub/:id",  deleteSubCategory);
CategoryRouter.delete("/child/:id",  deleteChildCategory);
CategoryRouter.delete("/sub-child/:id",  deleteSubChildCategory);

// ========================================
// CREATE BRAND
// POST /brand
// ========================================

CategoryRouter.post(
  "/createBrand",
  upload.fields([
    { name: "brandImage", maxCount: 1 },
    { name: "brandBanners", maxCount: 8 },
  ]),
  createBrand
);

// ========================================
// GET ALL BRANDS OF A MAIN CATEGORY
// GET /brand/:mainCategoryId
// ========================================

CategoryRouter.get(
  "/getBrandsByMainCategory/:mainCategoryId",
  getBrandsByMainCategory
);

// ========================================
// GET SINGLE BRAND
// GET /brand/single/:id
// ========================================
CategoryRouter.get("/allBrands", getAllBrands);

// GET SINGLE BRAND
CategoryRouter.get("/getBrandBySlug/:slug", getBrandBySlug);

CategoryRouter.get(
  "/getBrandById/single/:id",
  getBrandById
);

// ========================================
// UPDATE BRAND
// PATCH /brand/:id
// ========================================

CategoryRouter.patch(
  "/brand/:id",
  upload.fields([
    { name: "brandImage", maxCount: 1 },
    { name: "brandBanners", maxCount: 8 },
  ]),
  updateBrand
);

// ========================================
// UPDATE BRAND BANNERS ONLY
// PATCH /brand/:id/banner
// ========================================

CategoryRouter.patch(
  "/brand/:id/banner",
  upload.fields([
    { name: "brandBanners", maxCount: 8 },
  ]),
  updateBrandBanners
);

// ========================================
// DELETE BRAND
// DELETE /brand/:id
// ========================================

CategoryRouter.delete(
  "/brand/:id",
  deleteBrand
);
export default CategoryRouter;