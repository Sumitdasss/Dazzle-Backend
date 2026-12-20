
import mongoose from "mongoose";

import {
  MainCategory,
  SubCategory,
  ChildCategory,
  SubChildCategory,
} from "../Model/Categori.model.js";

import Brand from "../Model/Brand.model.js";
import { clearCategoryCache } from "../Utils/categorycash.js";

/* ======================================================
   1. COMMON HELPERS
====================================================== */
export const getAllBrands = async (req, res) => {
  try {
    const brands = await Brand.find({
      isActive: true,
    })
      .select(
        "name slug brandImage mainCategory isActive sortOrder"
      )
      .populate({
        path: "mainCategory",
        select: "name slug",
      })
      .sort({
        sortOrder: 1,
        name: 1,
      })
      .lean();

    // ========================================
    // REMOVE DUPLICATE BRANDS
    // Same brand in different categories
    // will appear only once.
    // ========================================

    const uniqueBrandsMap = new Map();

    for (const brand of brands) {
      const key = (brand.slug || brand.name)
        .trim()
        .toLowerCase();

      if (!uniqueBrandsMap.has(key)) {
        uniqueBrandsMap.set(key, {
          _id: brand._id,
          name: brand.name,
          slug: brand.slug,
          brandImage: brand.brandImage,
          isActive: brand.isActive,
          sortOrder: brand.sortOrder,
          categories: [],
        });
      }

      const existingBrand = uniqueBrandsMap.get(key);

      // Collect all categories of this brand
      if (
        brand.mainCategory?._id &&
        !existingBrand.categories.some(
          (category) =>
            category._id.toString() ===
            brand.mainCategory._id.toString()
        )
      ) {
        existingBrand.categories.push({
          _id: brand.mainCategory._id,
          name: brand.mainCategory.name,
          slug: brand.mainCategory.slug,
        });
      }
    }

    const uniqueBrands = Array.from(
      uniqueBrandsMap.values()
    );

    return res.status(200).json({
      success: true,
      message: "Brands fetched successfully",
      totalBrands: uniqueBrands.length,
      brands: uniqueBrands,
    });
  } catch (error) {
    console.error("Get All Brands Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch brands",
      error: error.message,
    });
  }
};

// ============================================
// GET SINGLE BRAND BY SLUG
// ============================================

export const getBrandBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const brands = await Brand.find({
      slug: slug.toLowerCase(),
      isActive: true,
    })
      .populate({
        path: "mainCategory",
        select: "name slug",
      })
      .lean();

    if (!brands.length) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    // Merge same brand across categories
    const firstBrand = brands[0];

    const categories = brands
      .filter((brand) => brand.mainCategory)
      .map((brand) => ({
        _id: brand.mainCategory._id,
        name: brand.mainCategory.name,
        slug: brand.mainCategory.slug,
      }))
      .filter(
        (category, index, self) =>
          index ===
          self.findIndex(
            (item) =>
              item._id.toString() ===
              category._id.toString()
          )
      );

    return res.status(200).json({
      success: true,
      brand: {
        _id: firstBrand._id,
        name: firstBrand.name,
        slug: firstBrand.slug,
        brandImage: firstBrand.brandImage,
        banners: firstBrand.banners || [],
        description: firstBrand.description || "",
        categories,
      },
    });
  } catch (error) {
    console.error("Get Brand By Slug Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch brand",
      error: error.message,
    });
  }
};
const createSlug = (text = "") =>
  String(text)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const isValidObjectId = (id) =>
  typeof id === "string" &&
  mongoose.Types.ObjectId.isValid(id) &&
  new mongoose.Types.ObjectId(id).toString() === id;

const idOf = (id) => (id ? String(id) : "");

const categorySort = { sortOrder: 1, name: 1 };

const categoryFields =
  "_id name slug description image bannerImages sortOrder isActive subCategoryCount childCategoryCount subChildCategoryCount mainCategory subCategory childCategory";

const sendError = (res, message, error) => {
  console.error(message, error);

  return res.status(500).json({
    success: false,
    message,
    error: error.message,
  });
};

const getNameAndSlug = (name, slug) => {
  const cleanName = String(name || "").trim();

  return {
    name: cleanName,
    slug: createSlug(slug || cleanName),
  };
};

const validName = (name) =>
  typeof name === "string" && name.trim().length > 0;

const safeSortOrder = (value) => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const safeIsActive = (value) => {
  if (value === undefined) return true;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return true;
};

const clearCache = async () => {
  await clearCategoryCache();
};

const checkDuplicateSlug = async (Model, filter) =>
  Model.findOne(filter).select("_id").lean();

/* ======================================================
   2. MULTER / CLOUDINARY HELPERS
====================================================== */

const getUploadedFiles = (req, fieldName) => {
  const files = req.files;

  if (Array.isArray(files)) {
    return files.filter(
      (file) => file?.fieldname === fieldName
    );
  }

  if (files && Array.isArray(files[fieldName])) {
    return files[fieldName];
  }

  if (req.file?.fieldname === fieldName) {
    return [req.file];
  }

  return [];
};

const getUploadedFile = (req, fieldName) =>
  getUploadedFiles(req, fieldName)[0] || null;

const getUploadedImageUrl = (req, fieldName) => {
  const file = getUploadedFile(req, fieldName);

  if (file) {
    return (
      file.path ||
      file.secure_url ||
      file.url ||
      ""
    );
  }

  const bodyValue = req.body?.[fieldName];

  return typeof bodyValue === "string"
    ? bodyValue.trim()
    : "";
};

const getUploadedPublicId = (req, fieldName) => {
  const file = getUploadedFile(req, fieldName);

  if (file) {
    return (
      file.filename ||
      file.public_id ||
      file.publicId ||
      ""
    );
  }

  const value = req.body?.[`${fieldName}PublicId`];

  return typeof value === "string"
    ? value.trim()
    : "";
};

/* ---------- Banner images ---------- */

const getUploadedBannerImages = (req) =>
  getUploadedFiles(req, "bannerImages")
    .map((file) => ({
      url:
        file.path ||
        file.secure_url ||
        file.url ||
        "",
      public_id:
        file.filename ||
        file.public_id ||
        file.publicId ||
        "",
    }))
    .filter((item) => item.url && item.public_id);

const validateBannerImages = (req, res) => {
  const files = getUploadedFiles(req, "bannerImages");

  if (files.length > 5) {
    res.status(400).json({
      success: false,
      message: "Maximum 5 banner images allowed",
    });

    return false;
  }

  return true;
};

const getCategoryImageData = (req) => ({
  image: getUploadedImageUrl(req, "image"),
  bannerImages: getUploadedBannerImages(req),
});

/* ---------- Brand image ---------- */

const getUploadedBrandImage = (req) => {
  const file = getUploadedFile(req, "brandImage");

  if (file) {
    const url =
      file.path ||
      file.secure_url ||
      file.url ||
      "";

    const public_id =
      file.filename ||
      file.public_id ||
      file.publicId ||
      "";

    if (!url || !public_id) return null;

    return { url, public_id };
  }

  const url = req.body?.brandImageUrl;
  const public_id = req.body?.brandImagePublicId;

  if (
    typeof url === "string" &&
    url.trim() &&
    typeof public_id === "string" &&
    public_id.trim()
  ) {
    return {
      url: url.trim(),
      public_id: public_id.trim(),
    };
  }

  return null;
};


/* ---------- Brand banner images ---------- */

const getUploadedBrandBanners = (req) =>
  getUploadedFiles(req, "brandBanners")
    .map((file) => ({
      url:
        file.path ||
        file.secure_url ||
        file.url ||
        "",
      public_id:
        file.filename ||
        file.public_id ||
        file.publicId ||
        "",
    }))
    .filter((item) => item.url && item.public_id);

const validateBrandBanners = (req, res) => {
  const files = getUploadedFiles(req, "brandBanners");

  if (files.length > 5) {
    res.status(400).json({
      success: false,
      message: "Maximum 5 brand banners allowed",
    });

    return false;
  }

  return true;
};

/* ======================================================
   3. POPULATE HELPERS
====================================================== */

const populateSubCategories = {
  path: "subCategories",
  match: { isActive: true },
  options: { sort: categorySort },
  populate: {
    path: "childCategories",
    match: { isActive: true },
    options: { sort: categorySort },
    populate: {
      path: "subChildCategories",
      match: { isActive: true },
      options: { sort: categorySort },
    },
  },
};

/*
  Brand আলাদা Collection-এ আছে।
  তাই MainCategory-এর brands virtual populate
  ব্যবহার করা হচ্ছে না।
*/

const attachBrandsToMainCategories = async (categories) => {
  if (!categories.length) return [];

  const mainIds = categories.map((item) => item._id);

  const brands = await Brand.find({
    mainCategory: { $in: mainIds },
    isActive: true,
  })
    .sort(categorySort)
    .lean();

  const brandsByMain = new Map();

  for (const brand of brands) {
    const key = idOf(brand.mainCategory);

    if (!brandsByMain.has(key)) {
      brandsByMain.set(key, []);
    }

    brandsByMain.get(key).push(brand);
  }

  return categories.map((category) => {
    const mainBrands =
      brandsByMain.get(idOf(category._id)) || [];

    return {
      ...category,
      brands: mainBrands,
      counts: {
        ...(category.counts || {}),
        brands: mainBrands.length,
      },
    };
  });
};

/* ======================================================
   4. CATEGORY CONFIGURATION
====================================================== */

const CATEGORY_CONFIG = {
  main: {
    Model: MainCategory,
    label: "Main category",
  },
  sub: {
    Model: SubCategory,
    label: "Sub category",
  },
  child: {
    Model: ChildCategory,
    label: "Child category",
  },
  "sub-child": {
    Model: SubChildCategory,
    label: "Sub child category",
  },
};

/* ======================================================
   5. CREATE MAIN CATEGORY
   POST /category/main
====================================================== */

export const createMainCategory = async (req, res) => {
  try {
    const {
      name,
      slug,
      description = "",
      sortOrder = 0,
      isActive = true,
    } = req.body;

    if (!validName(name)) {
      return res.status(400).json({
        success: false,
        message: "Main category name is required",
      });
    }

    if (!validateBannerImages(req, res)) return;

    const values = getNameAndSlug(name, slug);

    if (!values.slug) {
      return res.status(400).json({
        success: false,
        message: "A valid category slug is required",
      });
    }

    const existing = await checkDuplicateSlug(
      MainCategory,
      { slug: values.slug }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Main category with this slug already exists",
      });
    }

    const { image, bannerImages } =
      getCategoryImageData(req);

    const category = await MainCategory.create({
      ...values,
      description,
      image,
      bannerImages,
      sortOrder: safeSortOrder(sortOrder),
      isActive: safeIsActive(isActive),
      subCategoryCount: 0,
    });

    await clearCache();

    return res.status(201).json({
      success: true,
      message: "Main category created successfully",
      category,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Main category already exists",
      });
    }

    return sendError(
      res,
      "Failed to create main category",
      error
    );
  }
};

/* ======================================================
   6. GET MAIN CATEGORIES
   GET /category/main
====================================================== */

export const getMainCategories = async (req, res) => {
  try {
    const categories = await MainCategory.find({
      isActive: true,
    })
      .select(categoryFields)
      .sort(categorySort)
      .populate(populateSubCategories)
      .lean();

    const result =
      await attachBrandsToMainCategories(categories);

    return res.status(200).json({
      success: true,
      count: result.length,
      categories: result,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get main categories",
      error
    );
  }
};

/* ======================================================
   7. GET MAIN CATEGORY BY ID
   GET /category/main/:id
====================================================== */

export const getMainCategoryById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main category ID",
      });
    }

    const category = await MainCategory.findById(id)
      .select(categoryFields)
      .populate(populateSubCategories)
      .lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Main category not found",
      });
    }

    const result =
      await attachBrandsToMainCategories([category]);

    return res.status(200).json({
      success: true,
      category: result[0],
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get main category",
      error
    );
  }
};

/* ======================================================
   8. CREATE SUB CATEGORY
   POST /category/sub
====================================================== */

export const createSubCategory = async (req, res) => {
  try {
    const {
      name,
      slug,
      mainCategory,
      description = "",
      sortOrder = 0,
      isActive = true,
    } = req.body;

    if (!validName(name)) {
      return res.status(400).json({
        success: false,
        message: "Sub category name is required",
      });
    }

    if (!isValidObjectId(mainCategory)) {
      return res.status(400).json({
        success: false,
        message: "Valid mainCategory ID is required",
      });
    }

    if (!validateBannerImages(req, res)) return;

    const parent = await MainCategory.findById(mainCategory)
      .select("_id")
      .lean();

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Main category not found",
      });
    }

    const values = getNameAndSlug(name, slug);

    if (!values.slug) {
      return res.status(400).json({
        success: false,
        message: "A valid sub category slug is required",
      });
    }

    const existing = await checkDuplicateSlug(
      SubCategory,
      { mainCategory, slug: values.slug }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Sub category already exists under this Main Category",
      });
    }

    const { image, bannerImages } =
      getCategoryImageData(req);

    const category = await SubCategory.create({
      ...values,
      mainCategory,
      description,
      image,
      bannerImages,
      sortOrder: safeSortOrder(sortOrder),
      isActive: safeIsActive(isActive),
      childCategoryCount: 0,
    });

    await MainCategory.findByIdAndUpdate(mainCategory, {
      $inc: { subCategoryCount: 1 },
    });

    await clearCache();

    return res.status(201).json({
      success: true,
      message: "Sub category created successfully",
      category,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Sub category already exists",
      });
    }

    return sendError(
      res,
      "Failed to create sub category",
      error
    );
  }
};

/* ======================================================
   9. GET SUB CATEGORIES BY MAIN CATEGORY
   GET /category/sub/:mainCategoryId
====================================================== */

export const getSubCategoriesByMain = async (req, res) => {
  try {
    const { mainCategoryId } = req.params;

    if (!isValidObjectId(mainCategoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main category ID",
      });
    }

    const categories = await SubCategory.find({
      mainCategory: mainCategoryId,
      isActive: true,
    })
      .select(categoryFields)
      .sort(categorySort)
      .populate(
        "mainCategory",
        "name slug description image bannerImages"
      )
      .populate({
        path: "childCategories",
        match: { isActive: true },
        options: { sort: categorySort },
        populate: {
          path: "subChildCategories",
          match: { isActive: true },
          options: { sort: categorySort },
        },
      })
      .lean();

    return res.status(200).json({
      success: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get sub categories",
      error
    );
  }
};

/* ======================================================
   10. CREATE CHILD CATEGORY
   POST /category/child
====================================================== */

export const createChildCategory = async (req, res) => {
  try {
    const {
      name,
      slug,
      subCategory,
      description = "",
      sortOrder = 0,
      isActive = true,
    } = req.body;

    if (!validName(name)) {
      return res.status(400).json({
        success: false,
        message: "Child category name is required",
      });
    }

    if (!isValidObjectId(subCategory)) {
      return res.status(400).json({
        success: false,
        message: "Valid subCategory ID is required",
      });
    }

    if (!validateBannerImages(req, res)) return;

    const parent = await SubCategory.findById(subCategory)
      .select("_id mainCategory")
      .lean();

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Sub category not found",
      });
    }

    const values = getNameAndSlug(name, slug);

    if (!values.slug) {
      return res.status(400).json({
        success: false,
        message: "A valid child category slug is required",
      });
    }

    const existing = await checkDuplicateSlug(
      ChildCategory,
      { subCategory, slug: values.slug }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Child category already exists under this Sub Category",
      });
    }

    const { image, bannerImages } =
      getCategoryImageData(req);

    const category = await ChildCategory.create({
      ...values,
      subCategory,
      description,
      image,
      bannerImages,
      sortOrder: safeSortOrder(sortOrder),
      isActive: safeIsActive(isActive),
      subChildCategoryCount: 0,
    });

    await SubCategory.findByIdAndUpdate(subCategory, {
      $inc: { childCategoryCount: 1 },
    });

    await clearCache();

    return res.status(201).json({
      success: true,
      message: "Child category created successfully",
      category,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Child category already exists",
      });
    }

    return sendError(
      res,
      "Failed to create child category",
      error
    );
  }
};

/* ======================================================
   11. GET CHILD CATEGORIES BY SUB CATEGORY
   GET /category/child/:subCategoryId
====================================================== */

export const getChildCategoriesBySub = async (req, res) => {
  try {
    const { subCategoryId } = req.params;

    if (!isValidObjectId(subCategoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sub category ID",
      });
    }

    const categories = await ChildCategory.find({
      subCategory: subCategoryId,
      isActive: true,
    })
      .select(categoryFields)
      .sort(categorySort)
      .populate(
        "subCategory",
        "name slug description image bannerImages"
      )
      .populate({
        path: "subChildCategories",
        match: { isActive: true },
        options: { sort: categorySort },
      })
      .lean();

    return res.status(200).json({
      success: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get child categories",
      error
    );
  }
};

/* ======================================================
   12. CREATE SUB CHILD CATEGORY
   POST /category/sub-child
====================================================== */

export const createSubChildCategory = async (req, res) => {
  try {
    const {
      name,
      slug,
      childCategory,
      description = "",
      sortOrder = 0,
      isActive = true,
    } = req.body;

    if (!validName(name)) {
      return res.status(400).json({
        success: false,
        message: "Sub Child category name is required",
      });
    }

    if (!isValidObjectId(childCategory)) {
      return res.status(400).json({
        success: false,
        message: "Valid childCategory ID is required",
      });
    }

    if (!validateBannerImages(req, res)) return;

    const parent = await ChildCategory.findById(childCategory)
      .select("_id subCategory")
      .lean();

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Child category not found",
      });
    }

    const values = getNameAndSlug(name, slug);

    if (!values.slug) {
      return res.status(400).json({
        success: false,
        message: "A valid sub child category slug is required",
      });
    }

    const existing = await checkDuplicateSlug(
      SubChildCategory,
      { childCategory, slug: values.slug }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Sub Child category already exists",
      });
    }

    const { image, bannerImages } =
      getCategoryImageData(req);

    const category = await SubChildCategory.create({
      ...values,
      childCategory,
      description,
      image,
      bannerImages,
      sortOrder: safeSortOrder(sortOrder),
      isActive: safeIsActive(isActive),
    });

    await ChildCategory.findByIdAndUpdate(childCategory, {
      $inc: { subChildCategoryCount: 1 },
    });

    await clearCache();

    return res.status(201).json({
      success: true,
      message: "Sub Child category created successfully",
      category,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Sub Child category already exists",
      });
    }

    return sendError(
      res,
      "Failed to create sub child category",
      error
    );
  }
};

/* ======================================================
   13. GET SUB CHILD CATEGORIES BY CHILD CATEGORY
   GET /category/sub-child/:childCategoryId
====================================================== */

export const getSubChildCategoriesByChild = async (req, res) => {
  try {
    const { childCategoryId } = req.params;

    if (!isValidObjectId(childCategoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid child category ID",
      });
    }

    const categories = await SubChildCategory.find({
      childCategory: childCategoryId,
      isActive: true,
    })
      .select(categoryFields)
      .sort(categorySort)
      .populate(
        "childCategory",
        "name slug description image bannerImages"
      )
      .lean();

    return res.status(200).json({
      success: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get sub child categories",
      error
    );
  }
};

/* ======================================================
   14. FULL CATEGORY TREE
   Main -> Brands + Sub -> Child -> SubChild
   GET /category/tree
====================================================== */

export const getFullCategoryTree = async (req, res) => {
  try {
    const [
      mainCategories,
      subCategories,
      childCategories,
      subChildCategories,
      brands,
    ] = await Promise.all([
      MainCategory.find({ isActive: true })
        .select(categoryFields)
        .sort(categorySort)
        .lean(),

      SubCategory.find({ isActive: true })
        .select(categoryFields)
        .sort(categorySort)
        .lean(),

      ChildCategory.find({ isActive: true })
        .select(categoryFields)
        .sort(categorySort)
        .lean(),

      SubChildCategory.find({ isActive: true })
        .select(categoryFields)
        .sort(categorySort)
        .lean(),

      Brand.find({ isActive: true })
        .sort(categorySort)
        .lean(),
    ]);

    const subsByMain = new Map();
    const childrenBySub = new Map();
    const subChildrenByChild = new Map();
    const brandsByMain = new Map();

    const addToGroup = (map, parentId, item) => {
      const key = idOf(parentId);

      if (!key) return;

      if (!map.has(key)) {
        map.set(key, []);
      }

      map.get(key).push(item);
    };

    // Main -> Sub
    for (const sub of subCategories) {
      addToGroup(
        subsByMain,
        sub.mainCategory,
        sub
      );
    }

    // Sub -> Child
    for (const child of childCategories) {
      addToGroup(
        childrenBySub,
        child.subCategory,
        child
      );
    }

    // Child -> SubChild
    for (const subChild of subChildCategories) {
      addToGroup(
        subChildrenByChild,
        subChild.childCategory,
        subChild
      );
    }

    // Main -> Brands
    for (const brand of brands) {
      addToGroup(
        brandsByMain,
        brand.mainCategory,
        brand
      );
    }

    // Build complete tree
    const tree = mainCategories.map((main) => {
      const subs = (
        subsByMain.get(idOf(main._id)) || []
      ).map((sub) => {
        const children = (
          childrenBySub.get(idOf(sub._id)) || []
        ).map((child) => {
          const subChildren =
            subChildrenByChild.get(idOf(child._id)) || [];

          return {
            ...child,
            subChildCategories: subChildren,
            counts: {
              subChildCategories: subChildren.length,
              total: subChildren.length,
            },
          };
        });

        const subChildCount = children.reduce(
          (total, child) =>
            total + child.subChildCategories.length,
          0
        );

        return {
          ...sub,
          childCategories: children,
          counts: {
            childCategories: children.length,
            subChildCategories: subChildCount,
            total: children.length + subChildCount,
          },
        };
      });

      const childCount = subs.reduce(
        (total, sub) =>
          total + sub.childCategories.length,
        0
      );

      const subChildCount = subs.reduce(
        (total, sub) =>
          total + sub.counts.subChildCategories,
        0
      );

      const mainBrands =
        brandsByMain.get(idOf(main._id)) || [];

      return {
        ...main,
        brands: mainBrands,
        subCategories: subs,
        counts: {
          subCategories: subs.length,
          childCategories: childCount,
          subChildCategories: subChildCount,
          brands: mainBrands.length,
          total: subs.length + childCount + subChildCount,
        },
      };
    });

    return res.status(200).json({
      success: true,
      message: "Complete category tree fetched successfully",
      count: tree.length,
      categories: tree,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to fetch complete category tree",
      error
    );
  }
};

/* ======================================================
   15. COUNT REFRESH HELPERS
====================================================== */

const refreshChildCounts = async (childId) => {
  if (!childId) return;

  const subChildCount =
    await SubChildCategory.countDocuments({
      childCategory: childId,
    });

  await ChildCategory.findByIdAndUpdate(childId, {
    $set: {
      subChildCategoryCount: subChildCount,
    },
  });
};

const refreshSubCounts = async (subId) => {
  if (!subId) return;

  const childCount =
    await ChildCategory.countDocuments({
      subCategory: subId,
    });

  await SubCategory.findByIdAndUpdate(subId, {
    $set: {
      childCategoryCount: childCount,
    },
  });
};

const refreshMainCounts = async (mainId) => {
  if (!mainId) return;

  const subCount =
    await SubCategory.countDocuments({
      mainCategory: mainId,
    });

  await MainCategory.findByIdAndUpdate(mainId, {
    $set: {
      subCategoryCount: subCount,
    },
  });
};

/* ======================================================
   16. DELETE SUB CHILD CATEGORY
   DELETE /category/sub-child/:id
====================================================== */

export const deleteSubChildCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sub child category ID",
      });
    }

    const category = await SubChildCategory.findById(id).lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Sub child category not found",
      });
    }

    await SubChildCategory.findByIdAndDelete(id);

    await refreshChildCounts(category.childCategory);
    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Sub child category deleted successfully",
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to delete sub child category",
      error
    );
  }
};

/* ======================================================
   17. DELETE CHILD CATEGORY
   DELETE /category/child/:id
====================================================== */

export const deleteChildCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid child category ID",
      });
    }

    const category = await ChildCategory.findById(id).lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Child category not found",
      });
    }

    const subChildCount =
      await SubChildCategory.countDocuments({
        childCategory: id,
      });

    await SubChildCategory.deleteMany({
      childCategory: id,
    });

    await ChildCategory.findByIdAndDelete(id);

    await refreshSubCounts(category.subCategory);
    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Child category deleted successfully",
      deleted: {
        childCategories: 1,
        subChildCategories: subChildCount,
      },
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to delete child category",
      error
    );
  }
};

/* ======================================================
   18. DELETE SUB CATEGORY
   DELETE /category/sub/:id
====================================================== */

export const deleteSubCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid sub category ID",
      });
    }

    const category = await SubCategory.findById(id).lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Sub category not found",
      });
    }

    const children = await ChildCategory.find({
      subCategory: id,
    })
      .select("_id")
      .lean();

    const childIds = children.map((item) => item._id);

    const subChildCount =
      await SubChildCategory.countDocuments({
        childCategory: { $in: childIds },
      });

    await SubChildCategory.deleteMany({
      childCategory: { $in: childIds },
    });

    await ChildCategory.deleteMany({
      subCategory: id,
    });

    await SubCategory.findByIdAndDelete(id);

    await refreshMainCounts(category.mainCategory);
    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Sub category deleted successfully",
      deleted: {
        subCategories: 1,
        childCategories: childIds.length,
        subChildCategories: subChildCount,
      },
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to delete sub category",
      error
    );
  }
};

/* ======================================================
   19. DELETE MAIN CATEGORY
   Deletes nested categories and related brands
   DELETE /category/main/:id
====================================================== */

export const deleteMainCategory = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main category ID",
      });
    }

    const category = await MainCategory.findById(id).lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Main category not found",
      });
    }

    const subs = await SubCategory.find({
      mainCategory: id,
    })
      .select("_id")
      .lean();

    const subIds = subs.map((item) => item._id);

    const children = await ChildCategory.find({
      subCategory: { $in: subIds },
    })
      .select("_id")
      .lean();

    const childIds = children.map((item) => item._id);

    const [subChildCount, brandCount] =
      await Promise.all([
        SubChildCategory.countDocuments({
          childCategory: { $in: childIds },
        }),

        Brand.countDocuments({
          mainCategory: id,
        }),
      ]);

    await Promise.all([
      SubChildCategory.deleteMany({
        childCategory: { $in: childIds },
      }),

      ChildCategory.deleteMany({
        subCategory: { $in: subIds },
      }),

      SubCategory.deleteMany({
        mainCategory: id,
      }),

      Brand.deleteMany({
        mainCategory: id,
      }),

      MainCategory.findByIdAndDelete(id),
    ]);

    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Main category and related data deleted successfully",
      deleted: {
        mainCategories: 1,
        subCategories: subIds.length,
        childCategories: childIds.length,
        subChildCategories: subChildCount,
        brands: brandCount,
      },
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to delete main category",
      error
    );
  }
};

/* ======================================================
   20. UPDATE CATEGORY BANNERS
   PATCH /category/:type/:id/banner
====================================================== */

export const updateCategoryBanner = async (req, res) => {
  try {
    const { type, id } = req.params;

    const config = CATEGORY_CONFIG[type];

    if (!config) {
      return res.status(400).json({
        success: false,
        message: "Invalid category type",
      });
    }

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID",
      });
    }

    if (!validateBannerImages(req, res)) return;

    const bannerImages = getUploadedBannerImages(req);

    if (bannerImages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload at least one banner image",
      });
    }

    const category = await config.Model.findByIdAndUpdate(
      id,
      { $set: { bannerImages } },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Category banners updated successfully",
      category,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to update category banners",
      error
    );
  }
};

/* ======================================================
   21. UPDATE CATEGORY HANDLER
====================================================== */

const UPDATE_CONFIG = {
  main: {
    Model: MainCategory,
    label: "Main category",
    scopeField: null,
  },
  sub: {
    Model: SubCategory,
    label: "Sub category",
    scopeField: "mainCategory",
  },
  child: {
    Model: ChildCategory,
    label: "Child category",
    scopeField: "subCategory",
  },
  "sub-child": {
    Model: SubChildCategory,
    label: "Sub child category",
    scopeField: "childCategory",
  },
};

const hasUploadedFile = (req, fieldName) =>
  Boolean(getUploadedFile(req, fieldName));

const makeUpdateHandler = (type) => async (req, res) => {
  try {
    const { Model, label, scopeField } =
      UPDATE_CONFIG[type];

    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${label.toLowerCase()} ID`,
      });
    }

    if (!validateBannerImages(req, res)) return;

    const category = await Model.findById(id).lean();

    if (!category) {
      return res.status(404).json({
        success: false,
        message: `${label} not found`,
      });
    }

    const updates = {};

    // Name
    if (req.body.name !== undefined) {
      if (!validName(req.body.name)) {
        return res.status(400).json({
          success: false,
          message: `${label} name is required`,
        });
      }

      updates.name = req.body.name.trim();
    }

    // Slug
    if (req.body.slug !== undefined) {
      const slug = createSlug(req.body.slug);

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "A valid category slug is required",
        });
      }

      updates.slug = slug;
    }

    // Duplicate slug
    if (updates.slug && updates.slug !== category.slug) {
      const duplicateFilter = {
        _id: { $ne: id },
        slug: updates.slug,
      };

      if (scopeField) {
        duplicateFilter[scopeField] = category[scopeField];
      }

      const existing = await checkDuplicateSlug(
        Model,
        duplicateFilter
      );

      if (existing) {
        return res.status(409).json({
          success: false,
          message: `${label} with this slug already exists`,
        });
      }
    }

    if (req.body.description !== undefined) {
      updates.description = String(req.body.description);
    }

    if (req.body.sortOrder !== undefined) {
      updates.sortOrder = safeSortOrder(req.body.sortOrder);
    }

    if (req.body.isActive !== undefined) {
      updates.isActive = safeIsActive(req.body.isActive);
    }

    if (hasUploadedFile(req, "image")) {
      updates.image = getUploadedImageUrl(req, "image");
    }

    const newBannerImages = getUploadedBannerImages(req);

    if (newBannerImages.length > 0) {
      updates.bannerImages = newBannerImages;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Nothing to update",
      });
    }

    const updated = await Model.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    await clearCache();

    return res.status(200).json({
      success: true,
      message: `${label} updated successfully`,
      category: updated,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A category with this slug already exists",
      });
    }

    return sendError(
      res,
      "Failed to update category",
      error
    );
  }
};

/* ======================================================
   22. EXPORT CATEGORY UPDATE CONTROLLERS
====================================================== */

export const updateMainCategory =
  makeUpdateHandler("main");

export const updateSubCategory =
  makeUpdateHandler("sub");

export const updateChildCategory =
  makeUpdateHandler("child");

export const updateSubChildCategory =
  makeUpdateHandler("sub-child");

/* ======================================================
   23. CREATE BRAND
   POST /category/brand
====================================================== */

/* ======================================================
   23. CREATE BRAND
   POST /category/brand

   Fields:
   - brandImage: Single image
   - brandBanners: Maximum 5 images
====================================================== */

export const createBrand = async (req, res) => {
  try {
    if (!validateBrandBanners(req, res)) return;

    const {
      name,
      slug,
      mainCategory,
      description = "",
      sortOrder = 0,
      isActive = true,
    } = req.body;

    if (!validName(name)) {
      return res.status(400).json({
        success: false,
        message: "Brand name is required",
      });
    }

    if (!isValidObjectId(mainCategory)) {
      return res.status(400).json({
        success: false,
        message: "Valid mainCategory ID is required",
      });
    }

    const parent = await MainCategory.findById(mainCategory)
      .select("_id")
      .lean();

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Main category not found",
      });
    }

    const values = getNameAndSlug(name, slug);

    if (!values.slug) {
      return res.status(400).json({
        success: false,
        message: "A valid brand slug is required",
      });
    }

    const existing = await checkDuplicateSlug(
      Brand,
      {
        mainCategory,
        slug: values.slug,
      }
    );

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "This brand already exists under this category",
      });
    }

    // Main brand image
    const brandImage = getUploadedBrandImage(req);

    if (!brandImage) {
      return res.status(400).json({
        success: false,
        message: "Brand image is required",
      });
    }

    // Brand banners (maximum 5)
const banners = getUploadedBrandBanners(req);

const brand = await Brand.create({
  ...values,
  mainCategory,
  description,
  brandImage,
  banners,
  sortOrder: safeSortOrder(sortOrder),
  isActive: safeIsActive(isActive),
});
    await clearCache();

    return res.status(201).json({
      success: true,
      message: "Brand created successfully",
      brand,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This brand already exists under this category",
      });
    }

    return sendError(
      res,
      "Failed to create brand",
      error
    );
  }
};

/* ======================================================
   24. GET BRANDS BY MAIN CATEGORY
   GET /category/brand/:mainCategoryId
====================================================== */

export const getBrandsByMainCategory = async (req, res) => {
  try {
    const { mainCategoryId } = req.params;

    if (!isValidObjectId(mainCategoryId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid main category ID",
      });
    }

    const parent = await MainCategory.findById(mainCategoryId)
      .select("_id name slug")
      .lean();

    if (!parent) {
      return res.status(404).json({
        success: false,
        message: "Main category not found",
      });
    }

    const brands = await Brand.find({
      mainCategory: mainCategoryId,
      isActive: true,
    })
      .sort(categorySort)
      .lean();

    return res.status(200).json({
      success: true,
      count: brands.length,
      mainCategory: parent,
      brands,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get brands",
      error
    );
  }
};

/* ======================================================
   25. GET SINGLE BRAND
   GET /category/brand/single/:id
====================================================== */

export const getBrandById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid brand ID",
      });
    }

    const brand = await Brand.findById(id)
      .populate(
        "mainCategory",
        "name slug description image bannerImages"
      )
      .lean();

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    return res.status(200).json({
      success: true,
      brand,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to get brand",
      error
    );
  }
};

/* ======================================================
   26. UPDATE BRAND
   PATCH /category/brand/:id

   New brandBanners upload করলে পুরোনো Banner replace হবে।
====================================================== */

export const updateBrand = async (req, res) => {
  try {
    if (!validateBrandBanners(req, res)) return;

    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid brand ID",
      });
    }

    const current = await Brand.findById(id).lean();

    if (!current) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    const updates = {};

    // Name
    if (req.body.name !== undefined) {
      if (!validName(req.body.name)) {
        return res.status(400).json({
          success: false,
          message: "Brand name is required",
        });
      }

      updates.name = req.body.name.trim();
    }

    // Slug
    if (
      req.body.slug !== undefined ||
      req.body.name !== undefined
    ) {
      const slug = createSlug(
        req.body.slug !== undefined
          ? req.body.slug
          : updates.name || current.name
      );

      if (!slug) {
        return res.status(400).json({
          success: false,
          message: "A valid brand slug is required",
        });
      }

      updates.slug = slug;
    }

    // Main category
    if (req.body.mainCategory !== undefined) {
      const mainCategory = String(
        req.body.mainCategory
      ).trim();

      if (!isValidObjectId(mainCategory)) {
        return res.status(400).json({
          success: false,
          message: "Invalid mainCategory ID",
        });
      }

      const parent = await MainCategory.findById(
        mainCategory
      )
        .select("_id")
        .lean();

      if (!parent) {
        return res.status(404).json({
          success: false,
          message: "Main category not found",
        });
      }

      updates.mainCategory = mainCategory;
    }

    // Duplicate validation
    if (updates.slug || updates.mainCategory) {
      const duplicate = await Brand.findOne({
        _id: { $ne: id },
        slug: updates.slug || current.slug,
        mainCategory:
          updates.mainCategory || current.mainCategory,
      })
        .select("_id")
        .lean();

      if (duplicate) {
        return res.status(409).json({
          success: false,
          message:
            "This brand already exists under this category",
        });
      }
    }

    // Description
    if (req.body.description !== undefined) {
      updates.description = String(
        req.body.description
      );
    }

    // Sort order
    if (req.body.sortOrder !== undefined) {
      updates.sortOrder = safeSortOrder(
        req.body.sortOrder
      );
    }

    // Active status
    if (req.body.isActive !== undefined) {
      updates.isActive = safeIsActive(
        req.body.isActive
      );
    }

    // Main brand image
    const newBrandImage = getUploadedBrandImage(req);

    if (getUploadedFile(req, "brandImage")) {
      updates.brandImage = newBrandImage;
    } else if (req.body.brandImageUrl !== undefined) {
      if (
        !newBrandImage?.url ||
        !newBrandImage?.public_id
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Valid brandImageUrl and brandImagePublicId are required",
        });
      }

      updates.brandImage = newBrandImage;
    }
const newBanners = getUploadedBrandBanners(req);

if (newBanners.length > 0) {
  updates.banners = newBanners;
}

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Nothing to update",
      });
    }

    const brand = await Brand.findByIdAndUpdate(
      id,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Brand updated successfully",
      brand,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This brand already exists under this category",
      });
    }

    return sendError(
      res,
      "Failed to update brand",
      error
    );
  }
};

/* ======================================================
   27. UPDATE BRAND BANNERS ONLY
   PATCH /category/brand/:id/banner

   Send 1–5 files using field name: brandBanners
====================================================== */

export const updateBrandBanners = async (req, res) => {
  try {
    if (!validateBrandBanners(req, res)) return;

    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid brand ID",
      });
    }

    const banners = getUploadedBrandBanners(req);

    if (banners.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please upload at least one brand banner",
      });
    }

    const brand = await Brand.findByIdAndUpdate(
      id,
      { $set: { banners } },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Brand banners updated successfully",
      brand,
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to update brand banners",
      error
    );
  }
};

/* ======================================================
   28. DELETE BRAND
   DELETE /category/brand/:id
====================================================== */

export const deleteBrand = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid brand ID",
      });
    }

    const brand = await Brand.findById(id);

    if (!brand) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    await Brand.findByIdAndDelete(id);

    await clearCache();

    return res.status(200).json({
      success: true,
      message: "Brand deleted successfully",
    });
  } catch (error) {
    return sendError(
      res,
      "Failed to delete brand",
      error
    );
  }
};