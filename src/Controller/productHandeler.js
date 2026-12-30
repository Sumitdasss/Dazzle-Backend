import mongoose from "mongoose";
import Product from "../Model/Product.model.js";
import Brand from "../Model/Brand.model.js";
import Review from "../Model/Reviwe.model.js";
import cloudinary from "../Config/cloudinary.js";
import {
  MainCategory,
  SubCategory,
  ChildCategory,
  SubChildCategory,
} from "../Model/Categori.model.js";

import {
  getProductCache,
  setProductCache,
  clearProductCache,
} from "../Utils/productCache.js";

/* =====================================================
   1. REDIS CACHE HELPERS
===================================================== */

const getCachedResponse = async (res, key) => {
  const cached = await getProductCache(key);

  if (cached !== null) {
    res.set("X-Cache", "HIT");
    return { hit: true, data: cached };
  }

  return { hit: false, data: null };
};

const sendCachedResponse = async (res, key, data, status = 200) => {
  await setProductCache(key, data);
  res.set("X-Cache", "MISS");
  return res.status(status).json(data);
};

/* =====================================================
   2. COMMON HELPERS
===================================================== */

const cleanString = (value) =>
  value == null ? "" : String(value).trim();

// Product model এবং frontend-এর slugify এর সাথে হুবহু একই হতে হবে
const slugify = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const hasOwn = (object, key) =>
  Object.prototype.hasOwnProperty.call(object, key);

// Duplicate multipart fields arrive as an array; the last value wins.
const toBoolean = (value) => {
  const v = Array.isArray(value) ? value[value.length - 1] : value;

  return v === true || v === "true" || v === 1 || v === "1";
};

const isValidObjectId = (id) =>
  typeof id === "string" && mongoose.Types.ObjectId.isValid(id);

const uniqueStrings = (items = []) => [
  ...new Set(
    (Array.isArray(items) ? items : [])
      .filter((item) => item != null)
      .map((item) => String(item).trim())
      .filter(Boolean)
  ),
];

const uniqueIds = (items = []) => [
  ...new Map(
    (Array.isArray(items) ? items : [])
      .filter(Boolean)
      .map((id) => [String(id), id])
  ).values(),
];

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseJSON = (value, fallback = []) => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value);
  } catch {
    throw new Error("Invalid JSON data");
  }
};

const parseArrayField = (body, field, fallback = []) => {
  const value = parseJSON(body[field], fallback);

  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array`);
  }

  return value;
};

const parseNumber = (value, field, { min = 0, max = Infinity } = {}) => {
  if (value === undefined || value === null || value === "") {
    throw new Error(`${field} is required`);
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < min || number > max) {
    throw new Error(`Invalid ${field}`);
  }

  return number;
};

const getOldArray = (product, field) => {
  const value = product?.[field];

  if (!Array.isArray(value)) return [];

  return value.map((item) =>
    item?.toObject ? item.toObject() : item
  );
};

/* =====================================================
   CLOUDINARY HELPERS
===================================================== */

const getPublicIdFromUrl = (url) => {
  if (!url || !url.includes("res.cloudinary.com")) return "";

  const path = url.split("/upload/")[1]?.split("?")[0];
  if (!path) return "";

  return decodeURIComponent(
    path
      .replace(/^(?:.*?\/)?v\d+\//, "") // remove version
      .replace(/\.[^/.]+$/, "") // remove extension
  );
};

// Saved IDs + IDs read from URLs (for old products without saved IDs)
const collectPublicIds = (item) => {
  if (!item) return [];

  const colors = [
    ...(item.colors || []),
    ...(item.variants || []).map((variant) => variant.color),
  ];
  const withImage = [...colors, ...(item.descriptionSections || [])];

  const ids = [
    ...(item.imagePublicIds || []),
    ...(item.images || []).map(getPublicIdFromUrl),
    ...withImage.map((entry) => entry?.imagePublicId),
    ...withImage.map((entry) => getPublicIdFromUrl(entry?.image)),
  ];

  return [...new Set(ids.filter(Boolean))];
};

const destroyImages = async (publicIds) => {
  const results = await Promise.allSettled(
    publicIds.map((publicId) =>
      cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
      })
    )
  );

  const failedDeletes = publicIds.filter((publicId, index) => {
    const status = results[index].value?.result;
    return status !== "ok" && status !== "not found";
  });

  if (failedDeletes.length) {
    console.error("CLOUDINARY DELETE FAILED:", failedDeletes);
  }

  return {
    deletedImages: publicIds.length - failedDeletes.length,
    failedDeletes,
  };
};

/* =====================================================
   3. PRICE AND SORT HELPERS
===================================================== */

const effectivePriceExpression = {
  $cond: [
    {
      $and: [
        {
          $ne: [
            { $ifNull: ["$discountPrice", null] },
            null,
          ],
        },
        { $lt: ["$discountPrice", "$price"] },
        { $gte: ["$discountPrice", 0] },
      ],
    },
    "$discountPrice",
    "$price",
  ],
};

// Product flags: field -> section title shown on the storefront
export const PRODUCT_FLAGS = {
  isFeatured: "Featured Products",
  isTrending: "Trending Products",
  isBestSeller: "Top Selling Products",
  isNew: "New Arrivals",
  isBrand: "Brand Products",
  isActive: "Active Products",
};

// Reads ?isFeatured=true / ?isTrending=false ... from the query string.
// Missing or unknown values are ignored.
const applyFlagFilters = (filter, query) => {
  const applied = [];

  for (const field of Object.keys(PRODUCT_FLAGS)) {
    const raw = cleanString(query[field]).toLowerCase();

    if (["true", "1", "yes"].includes(raw)) {
      filter[field] = true;
      applied.push(field);
    } else if (["false", "0", "no"].includes(raw)) {
      filter[field] = field === "isActive" ? false : { $ne: true };
      applied.push(field);
    }
  }

  return applied;
};

const sortOptions = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  "price-low": { price: 1, _id: 1 },
  "price-high": { price: -1, _id: -1 },
  rating: { rating: -1, createdAt: -1 },
};

/* =====================================================
   4. CATEGORY VALIDATION
===================================================== */

const validateCategories = async (body) => {
  const category = cleanString(body.category);
  const subCategory = cleanString(body.subCategory);
  const childCategory = cleanString(body.childCategory);
  const subChildCategory = cleanString(body.subChildCategory);

  if (!isValidObjectId(category)) {
    throw new Error("Valid main category is required");
  }

  const main = await MainCategory.findOne({
    _id: category,
    isActive: { $ne: false },
  }).select("_id").lean();

  if (!main) {
    throw new Error("Main category not found or inactive");
  }

  if (subCategory) {
    if (!isValidObjectId(subCategory)) {
      throw new Error("Invalid sub category ID");
    }

    const sub = await SubCategory.findOne({
      _id: subCategory,
      mainCategory: category,
      isActive: { $ne: false },
    }).select("_id").lean();

    if (!sub) throw new Error("Invalid sub category parent");
  }

  if (childCategory) {
    if (!subCategory) {
      throw new Error("Sub category is required for child category");
    }

    if (!isValidObjectId(childCategory)) {
      throw new Error("Invalid child category ID");
    }

    const child = await ChildCategory.findOne({
      _id: childCategory,
      subCategory,
      mainCategory: category,
      isActive: { $ne: false },
    }).select("_id").lean();

    if (!child) throw new Error("Invalid child category parent");
  }

  if (subChildCategory) {
    if (!childCategory) {
      throw new Error(
        "Child category is required for sub-child category"
      );
    }

    if (!isValidObjectId(subChildCategory)) {
      throw new Error("Invalid sub-child category ID");
    }

    const subChild = await SubChildCategory.findOne({
      _id: subChildCategory,
      childCategory,
      subCategory,
      mainCategory: category,
      isActive: { $ne: false },
    }).select("_id").lean();

    if (!subChild) {
      throw new Error("Invalid sub-child category parent");
    }
  }

  return {
    category,
    subCategory: subCategory || null,
    childCategory: childCategory || null,
    subChildCategory: subChildCategory || null,
  };
};

/* =====================================================
   5. VARIANT VALIDATION
===================================================== */

const normalizeVariants = (variants) =>
  variants.map((variant, index) => {
    if (
      !variant ||
      typeof variant !== "object" ||
      Array.isArray(variant)
    ) {
      throw new Error(`Variant ${index + 1} must be an object`);
    }

    const result = { ...variant };

    if (result.stock !== undefined && result.stock !== "") {
      result.stock = parseNumber(result.stock, "variant stock");
    }

    if (result.price !== undefined && result.price !== "") {
      result.price = parseNumber(result.price, "variant price");
    }

    if (result.costPrice !== undefined && result.costPrice !== "") {
  result.costPrice = parseNumber(result.costPrice, "variant costPrice");
} else {
  result.costPrice = 0;
}

    result.variantName = cleanString(result.variantName);
    result.region = cleanString(result.region);

    if (result.ram != null) result.ram = cleanString(result.ram);
    if (result.storage != null) {
      result.storage = cleanString(result.storage);
    }
    if (result.sku != null) result.sku = cleanString(result.sku);

    if (result.color && typeof result.color === "object") {
      result.color = {
        ...result.color,
        name: cleanString(result.color.name),
        code: cleanString(result.color.code) || "#000000",
        image: cleanString(result.color.image),
      };
    }

    return result;
  });

/* =====================================================
   5.1 SPECIFICATION GROUPS VALIDATION
   [{ category: "Memory", items: [{ key: "Internal", value: "256GB 12GB RAM" }] }]
===================================================== */

const normalizeSpecificationGroups = (groups) =>
  groups
    .map((group, index) => {
      if (
        !group ||
        typeof group !== "object" ||
        Array.isArray(group)
      ) {
        throw new Error(
          `Specification group ${index + 1} must be an object`
        );
      }

      const items = Array.isArray(group.items) ? group.items : [];

      return {
        category: cleanString(group.category),
        items: items
          .map((item) => ({
            key: cleanString(item?.key),
            value: cleanString(item?.value),
          }))
          // incomplete rows are dropped (key and value are required)
          .filter((item) => item.key && item.value),
      };
    })
    // groups without a category name or without rows are dropped
    .filter((group) => group.category && group.items.length > 0);

/* =====================================================
   6. ADD AND UPDATE PRODUCT
===================================================== */

// ==========================================
// BRAND VALIDATION
// ==========================================

const resolveBrand = async (value) => {
  const raw = cleanString(value);

  if (!raw) {
    return {
      brand: null,
      brandSlug: "",
    };
  }

  let brandDoc = null;

  // Frontend থেকে Brand ID এলে
  if (isValidObjectId(raw)) {
    brandDoc = await Brand.findById(raw)
      .select("_id name slug")
      .lean();
  } else {
    // পুরোনো string/name এলে
    const normalizedSlug = slugify(raw);

    brandDoc = await Brand.findOne({
      slug: normalizedSlug,
    })
      .select("_id name slug")
      .lean();
  }

  if (!brandDoc) {
    throw new Error("Brand not found");
  }

  return {
    brand: brandDoc._id,
    brandSlug: brandDoc.slug || slugify(brandDoc.name),
  };
};
const saveProduct = async (req, res, isUpdate = false) => {
  let isSaved = false;

  try {
    const body = req.body || {};
    let existingProduct = null;

    if (isUpdate) {
      const { id } = req.params;

      if (!isValidObjectId(id)) {
        return res.status(400).json({
          success: false,
          message: "Valid product ID is required",
        });
      }

      existingProduct = await Product.findById(id);

      if (!existingProduct) {
        return res.status(404).json({
          success: false,
          message: "Product not found",
        });
      }
    }

    const getValue = (field, fallback = "") =>
      hasOwn(body, field)
        ? body[field]
        : existingProduct?.[field] ?? fallback;

    // ======================================
    // BASIC PRODUCT INFORMATION
    // ======================================

    const name = cleanString(getValue("name"));
    const slug = cleanString(getValue("slug"));

    if (!name) throw new Error("Product name is required");
    if (!slug) throw new Error("Product slug is required");

    const price = parseNumber(getValue("price"), "price");
    const stock = parseNumber(getValue("stock"), "stock");
    const costPrice = parseNumber(
      getValue("costPrice"),
      "costPrice"
    );

    const rawDiscountPrice = getValue("discountPrice", null);

    const discountPrice =
      rawDiscountPrice === null ||
      rawDiscountPrice === undefined ||
      rawDiscountPrice === ""
        ? null
        : parseNumber(rawDiscountPrice, "discount price");

    if (discountPrice !== null && discountPrice >= price) {
      throw new Error(
        "Discount price must be lower than product price"
      );
    }

    const rating = parseNumber(getValue("rating", 0), "rating", {
      min: 0,
      max: 5,
    });

    // ======================================
    // ARRAY FIELDS
    // ======================================

    const colorsInput = parseArrayField(
      body,
      "colors",
      getOldArray(existingProduct, "colors")
    );

    const sizesInput = parseArrayField(
      body,
      "sizes",
      getOldArray(existingProduct, "sizes")
    );

    const ramInput = parseArrayField(
      body,
      "ram",
      getOldArray(existingProduct, "ram")
    );

    const specifications = parseArrayField(
      body,
      "specifications",
      getOldArray(existingProduct, "specifications")
    );

    const specificationGroups = normalizeSpecificationGroups(
      parseArrayField(
        body,
        "specificationGroups",
        getOldArray(existingProduct, "specificationGroups")
      )
    );

    const keyFeatures = parseArrayField(
      body,
      "keyFeatures",
      getOldArray(existingProduct, "keyFeatures")
    );

    const descriptionSectionsInput = parseArrayField(
      body,
      "descriptionSections",
      getOldArray(existingProduct, "descriptionSections")
    );

    const variantsInput = parseArrayField(
      body,
      "variants",
      getOldArray(existingProduct, "variants")
    );

    const additionalCategoriesInput = parseArrayField(
      body,
      "additionalCategories",
      getOldArray(existingProduct, "additionalCategories")
    );

    // ======================================
    // VARIANTS
    // ======================================

    const variants = normalizeVariants(variantsInput);

const brandData = await resolveBrand(
  getValue(
    "brand",
    existingProduct?.brand?.toString() || ""
  )
);

    // ======================================
    // ADDITIONAL CATEGORIES
    // ======================================

    if (
      additionalCategoriesInput.some(
        (id) => !isValidObjectId(String(id))
      )
    ) {
      throw new Error("Invalid additional category ID");
    }

    const additionalCategories = uniqueIds(
      additionalCategoriesInput
    );

    // ======================================
    // CATEGORY VALIDATION
    // ======================================

    const categories = await validateCategories({
      category: getValue(
        "category",
        existingProduct?.category?.toString() || ""
      ),
      subCategory: getValue(
        "subCategory",
        existingProduct?.subCategory?.toString() || ""
      ),
      childCategory: getValue(
        "childCategory",
        existingProduct?.childCategory?.toString() || ""
      ),
      subChildCategory: getValue(
        "subChildCategory",
        existingProduct?.subChildCategory?.toString() || ""
      ),
    });

    // ======================================
    // DUPLICATE SLUG VALIDATION
    // ======================================

    const duplicate = await Product.exists({
      slug,
      ...(isUpdate
        ? { _id: { $ne: existingProduct._id } }
        : {}),
    });

    if (duplicate) {
      throw new Error(
        `Product with slug "${slug}" already exists`
      );
    }

    // ======================================
    // CLOUDINARY UPLOADS
    // ======================================

    const files = req.files || {};

    const uploadedImages = (files.images || []).map((file) => ({
      url: file.path,
      publicId: file.filename,
    }));

    const uploadedDescriptionImages = (
      files.descriptionSectionImages || []
    ).map((file) => ({
      url: file.path,
      publicId: file.filename,
    }));

    // ======================================
    // GALLERY IMAGE MANAGEMENT
    // ======================================

    const oldImages = Array.isArray(existingProduct?.images)
      ? existingProduct.images
      : [];

    const oldImagePublicIds = Array.isArray(
      existingProduct?.imagePublicIds
    )
      ? existingProduct.imagePublicIds
      : [];

    const submittedExistingImages = parseJSON(
      body.existingImages,
      oldImages
    );

    if (!Array.isArray(submittedExistingImages)) {
      throw new Error("Existing images must be an array");
    }

    const retainedImages = submittedExistingImages.filter(
      (image) =>
        typeof image === "string" &&
        oldImages.includes(image)
    );

    const retainedImagePublicIds = retainedImages.map((image) => {
      const index = oldImages.indexOf(image);

      return (
        oldImagePublicIds[index] ||
        getPublicIdFromUrl(image)
      );
    });

    const images = [
      ...retainedImages,
      ...uploadedImages.map((item) => item.url),
    ];

    const imagePublicIds = [
      ...retainedImagePublicIds,
      ...uploadedImages.map((item) => item.publicId),
    ];

    if (images.length === 0) {
      throw new Error(
        "At least one product image is required"
      );
    }

    // ======================================
    // PRODUCT COLORS
    // No separate color image upload
    // ======================================

    const colors = colorsInput.map((color) => {
      const safeColor =
        color &&
        typeof color === "object" &&
        !Array.isArray(color)
          ? color
          : { name: cleanString(color) };

      return {
        name: cleanString(safeColor.name),
        code:
          cleanString(safeColor.code) || "#000000",
      };
    });

    // ======================================
    // GALLERY IMAGE COLOR MAPPING
    // ======================================

    const imageColorsInput = parseArrayField(
      body,
      "imageColors",
      getOldArray(existingProduct, "imageColors")
    );

    const imageColors = imageColorsInput.map(
      (item, index) => {
        if (
          !item ||
          typeof item !== "object" ||
          Array.isArray(item)
        ) {
          throw new Error(
            `Image color ${index + 1} must be an object`
          );
        }

        let image = cleanString(item.image);

        // New mapping can reference a gallery image by index
        if (
          item.imageIndex !== undefined &&
          item.imageIndex !== null &&
          item.imageIndex !== ""
        ) {
          const imageIndex = Number(item.imageIndex);

          if (
            !Number.isInteger(imageIndex) ||
            imageIndex < 0 ||
            imageIndex >= images.length
          ) {
            throw new Error(
              `Invalid gallery image index at row ${index + 1}`
            );
          }

          image = images[imageIndex];
        }

        // Mapping must reference an existing gallery image
        if (!image || !images.includes(image)) {
          throw new Error(
            `Image color ${index + 1} must reference a product gallery image`
          );
        }

        const colorName = cleanString(item.colorName);

        if (!colorName) {
          throw new Error(
            `Color name is required at image mapping ${index + 1}`
          );
        }

        return {
          image,
          colorName,
          colorCode:
            cleanString(item.colorCode) || "#000000",
        };
      }
    );

    // ======================================
    // DISCOUNT CALCULATION
    // ======================================

    const calculatedDiscountPercentage =
      discountPrice !== null && price > 0
        ? Number(
            (
              ((price - discountPrice) / price) *
              100
            ).toFixed(2)
          )
        : 0;

    const discountPercentage =
      hasOwn(body, "discountPercentage") &&
      body.discountPercentage !== ""
        ? parseNumber(
            body.discountPercentage,
            "discount percentage",
            {
              min: 0,
              max: 100,
            }
          )
        : calculatedDiscountPercentage;

    // ======================================
    // DESCRIPTION SECTION IMAGES
    // ======================================

    const descriptionSections =
      descriptionSectionsInput.map((section, index) => {
        const oldSection = (
          existingProduct?.descriptionSections || []
        ).find(
          (item) => item.image === section.image
        );

        let image = cleanString(section.image || "");

        let imagePublicId =
          oldSection?.imagePublicId || "";

        const imageIndex = Number(section.imageIndex);

        if (
          section.imageIndex !== null &&
          section.imageIndex !== undefined &&
          section.imageIndex !== "" &&
          Number.isInteger(imageIndex) &&
          uploadedDescriptionImages[imageIndex]
        ) {
          const uploaded =
            uploadedDescriptionImages[imageIndex];

          image = uploaded.url;
          imagePublicId = uploaded.publicId;
        }

        return {
          title: cleanString(section.title),
          description: cleanString(section.description),
          image,
          imagePublicId,
        };
      });

    // ======================================
    // PRODUCT DATA
    // ======================================

    const productData = {
      name,
      slug,

      description: cleanString(
        getValue("description")
      ),

      shortDescription: cleanString(
        getValue("shortDescription")
      ),

      ...categories,

      additionalCategories,

     brand: brandData.brand,
brandSlug: brandData.brandSlug,

      price,
      discountPrice,
      discountPercentage,
      stock,
      costPrice,

      sku: cleanString(getValue("sku")),

      // Color names and swatches
      colors,

      // Gallery image -> color mapping
      imageColors,

      sizes: uniqueStrings(sizesInput),
      ram: uniqueStrings(ramInput),

      specifications,
      specificationGroups,
      keyFeatures,

      descriptionSections,

      // Variants no longer store separate color images
      variants,

      rating,

      metaTitle: cleanString(
        getValue("metaTitle")
      ),

      metaDescription: cleanString(
        getValue("metaDescription")
      ),

      images,
      imagePublicIds,
    };

    // ======================================
    // BOOLEAN FIELDS
    // ======================================

    const booleanFields = [
      ["isActive", true],
      ["isFeatured", false],
      ["isTrending", false],
      ["isNew", false],
      ["isBestSeller", false],
      ["isBrand", false],
    ];

    for (const [field, defaultValue] of booleanFields) {
      if (!isUpdate || hasOwn(body, field)) {
        productData[field] = hasOwn(body, field)
          ? toBoolean(body[field])
          : defaultValue;
      }
    }

    // ======================================
    // OLD CLOUDINARY PUBLIC IDS
    // ======================================

    const oldPublicIds = collectPublicIds(
      existingProduct
    );

    // ======================================
    // SAVE PRODUCT
    // ======================================

    let product;

    if (isUpdate) {
      existingProduct.set(productData);
      product = await existingProduct.save();
    } else {
      product = await Product.create(productData);
    }

    isSaved = true;

    // ======================================
    // DELETE REMOVED CLOUDINARY IMAGES
    // ======================================

    let cloudinaryResult = {
      deletedImages: 0,
      failedDeletes: [],
    };

    if (isUpdate) {
      const newPublicIds = collectPublicIds(product);

      const removedPublicIds = oldPublicIds.filter(
        (publicId) => !newPublicIds.includes(publicId)
      );

      cloudinaryResult = await destroyImages(
        removedPublicIds
      );
    }

    // ======================================
    // CLEAR PRODUCT CACHE
    // ======================================

    await clearProductCache();

    return res.status(isUpdate ? 200 : 201).json({
      success: true,

      message: isUpdate
        ? "Product updated successfully"
        : "Product added successfully",

      cloudinary: cloudinaryResult,

      product,
    });
  } catch (error) {
    console.error(
      isUpdate
        ? "UPDATE PRODUCT ERROR:"
        : "ADD PRODUCT ERROR:",
      error
    );

    // ======================================
    // CLEAN UP NEW UPLOADS IF SAVE FAILED
    // ======================================

    if (!isSaved) {
      const uploadedPublicIds = Object.values(
        req.files || {}
      )
        .flat()
        .map((file) => file.filename)
        .filter(Boolean);

      if (uploadedPublicIds.length) {
        await destroyImages(
          [...new Set(uploadedPublicIds)]
        );
      }
    }

    if (error.code === 11000) {
      const field =
        Object.keys(error.keyPattern || {})[0] ||
        "field";

      return res.status(400).json({
        success: false,
        message: `${field} already exists`,
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Product validation failed",

        errors: Object.values(error.errors).map(
          (item) => ({
            field: item.path,
            message: item.message,
            value: item.value,
          })
        ),
      });
    }

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: `Invalid value for ${error.path}`,
      });
    }

    return res.status(error.statusCode || 400).json({
      success: false,
      message:
        error.message || "Product operation failed",
    });
  }
};



/* =====================================================
   16. GET PRODUCT COSTS FOR PROFIT REPORT
===================================================== */

export const getProductCostsForReport = async (req, res) => {
  try {
    const products = await Product.find({})
      .select("_id name sku costPrice variants")
      .lean();

    const result = products.map((product) => ({
      _id: String(product._id),
      name: product.name || "",
      sku: product.sku || "",
      costPrice:
        Number.isFinite(Number(product.costPrice)) &&
        product.costPrice !== null &&
        product.costPrice !== ""
          ? Number(product.costPrice)
          : null,
      variants: (product.variants || []).map((variant) => ({
        _id: variant._id ? String(variant._id) : "",
        sku: variant.sku || "",
        variantName: variant.variantName || "",
        region: variant.region || "",
        ram: variant.ram || "",
        storage: variant.storage || "",
        costPrice:
          variant.costPrice !== undefined &&
          variant.costPrice !== null &&
          variant.costPrice !== "" &&
          Number.isFinite(Number(variant.costPrice))
            ? Number(variant.costPrice)
            : null,
      })),
    }));

    return res.status(200).json({
      success: true,
      count: result.length,
      products: result,
    });
  } catch (error) {
    console.error("GET PRODUCT COSTS FOR REPORT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch product costs for report",
    });
  }
};



export const addProduct = (req, res) =>
  saveProduct(req, res, false);

export const updateProduct = (req, res) =>
  saveProduct(req, res, true);

/* =====================================================
   7. CATEGORY HELPERS
===================================================== */

const findCategoryBySlug = async (slug) => {
  const categoryModels = [
    { model: MainCategory, level: "main" },
    { model: SubCategory, level: "sub" },
    { model: ChildCategory, level: "child" },
    { model: SubChildCategory, level: "subChild" },
  ];

  for (const item of categoryModels) {
    const category = await item.model.findOne({
      slug,
      isActive: { $ne: false },
    }).lean();

    if (category) {
      return { category, level: item.level };
    }
  }

  return null;
};

const getCategoryIds = async (category, level) => {
  const ids = [category._id];

  if (level === "main") {
    const [subs, children, subChildren] = await Promise.all([
      SubCategory.find({
        mainCategory: category._id,
        isActive: { $ne: false },
      }).select("_id").lean(),

      ChildCategory.find({
        mainCategory: category._id,
        isActive: { $ne: false },
      }).select("_id").lean(),

      SubChildCategory.find({
        mainCategory: category._id,
        isActive: { $ne: false },
      }).select("_id").lean(),
    ]);

    ids.push(
      ...subs.map((item) => item._id),
      ...children.map((item) => item._id),
      ...subChildren.map((item) => item._id)
    );
  }

  if (level === "sub") {
    const [children, subChildren] = await Promise.all([
      ChildCategory.find({
        subCategory: category._id,
        isActive: { $ne: false },
      }).select("_id").lean(),

      SubChildCategory.find({
        subCategory: category._id,
        isActive: { $ne: false },
      }).select("_id").lean(),
    ]);

    ids.push(
      ...children.map((item) => item._id),
      ...subChildren.map((item) => item._id)
    );
  }

  if (level === "child") {
    const subChildren = await SubChildCategory.find({
      childCategory: category._id,
      isActive: { $ne: false },
    }).select("_id").lean();

    ids.push(...subChildren.map((item) => item._id));
  }

  return uniqueIds(ids);
};

const applyCategoryFilter = async (filter, slug) => {
  const found = await findCategoryBySlug(slug);

  if (!found) return null;

  const { category, level } = found;
  const ids = await getCategoryIds(category, level);

  if (level === "main") {
    filter.$or = [
      { category: { $in: ids } },
      { subCategory: { $in: ids } },
      { childCategory: { $in: ids } },
      { subChildCategory: { $in: ids } },
      { additionalCategories: { $in: ids } },
    ];
  } else if (level === "sub") {
    filter.$or = [
      { subCategory: category._id },
      { childCategory: { $in: ids } },
      { subChildCategory: { $in: ids } },
      { additionalCategories: { $in: ids } },
    ];
  } else if (level === "child") {
    filter.$or = [
      { childCategory: category._id },
      { subChildCategory: { $in: ids } },
      { additionalCategories: { $in: ids } },
    ];
  } else {
    filter.$or = [
      { subChildCategory: category._id },
      { additionalCategories: category._id },
    ];
  }

  return found;
};

const emptyProductListResponse = (page, limit, message) => ({
  success: true,
  count: 0,
  total: 0,
  page,
  limit,
  totalPages: 0,
  products: [],
  category: null,
  filters: {
    brands: [],
    series: [],
    displaySizes: [],
    storage: [],
    processors: [],
    colors: [],
    price: { min: 0, max: 0 },
  },
  ...(message ? { message } : {}),
});

/* =====================================================
   8. GET ALL PRODUCTS WITH FILTERS
===================================================== */


export const getAllProduct = async (req, res) => {
  try {
    const cacheKey = `all:${JSON.stringify(req.query)}`;
    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    // ==========================================
    // PAGINATION
    // ==========================================

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      48,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 12)
    );

    const skip = (page - 1) * limit;

    // ==========================================
    // QUERY PARAMETERS
    // ==========================================

    const categoryQuery = cleanString(req.query.category).toLowerCase();
    const brandQuery = cleanString(req.query.brand);
    const stockQuery = cleanString(req.query.stock).toLowerCase();
    const offerQuery = cleanString(req.query.offer).toLowerCase();
    const sortQuery = cleanString(req.query.sort) || "newest";

    const filter = {};

    // ==========================================
    // CATEGORY FILTER
    // ==========================================

    if (categoryQuery) {
      const found = await applyCategoryFilter(
        filter,
        categoryQuery
      );

      if (!found) {
        return sendCachedResponse(
          res,
          cacheKey,
          emptyProductListResponse(page, limit),
          200
        );
      }
    }

    // ==========================================
    // BRAND FILTER
    // Supports:
    // ?brand=apple
    // ?brand=Apple
    // ?brand=apple,samsung
    // ?brand=BRAND_OBJECT_ID
    // ==========================================

    if (brandQuery) {
      const brandTokens = [
        ...new Set(
          brandQuery
            .split(",")
            .map((item) => cleanString(item))
            .filter(Boolean)
        ),
      ];

      const brandConditions = [];

      for (const token of brandTokens) {
        const slug = slugify(token);

        if (mongoose.Types.ObjectId.isValid(token)) {
          brandConditions.push({
            _id: new mongoose.Types.ObjectId(token),
          });
        } else {
          brandConditions.push({
            slug,
          });

          brandConditions.push({
            name: {
              $regex: `^${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
              $options: "i",
            },
          });
        }
      }

      const matchedBrands = await Brand.find({
        $or: brandConditions,
      })
        .select("_id name slug")
        .lean();

      const brandIds = matchedBrands.map((brand) => brand._id);

      const brandSlugs = [
        ...new Set(
          matchedBrands
            .map((brand) => brand.slug)
            .filter(Boolean)
        ),
      ];

      if (!brandIds.length && !brandSlugs.length) {
        return sendCachedResponse(
          res,
          cacheKey,
          emptyProductListResponse(page, limit),
          200
        );
      }

      const brandFilterConditions = [];

      if (brandIds.length) {
        brandFilterConditions.push({
          brand: { $in: brandIds },
        });
      }

      if (brandSlugs.length) {
        brandFilterConditions.push({
          brandSlug: { $in: brandSlugs },
        });
      }

      filter.$and = filter.$and || [];

      filter.$and.push({
        $or: brandFilterConditions,
      });
    }

    // ==========================================
    // PRICE FILTER
    // ==========================================

    if (
      req.query.minPrice !== undefined ||
      req.query.maxPrice !== undefined
    ) {
      const min =
        req.query.minPrice === undefined
          ? null
          : Number(req.query.minPrice);

      const max =
        req.query.maxPrice === undefined
          ? null
          : Number(req.query.maxPrice);

      if (
        (min !== null && (!Number.isFinite(min) || min < 0)) ||
        (max !== null && (!Number.isFinite(max) || max < 0)) ||
        (min !== null && max !== null && min > max)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid price range",
        });
      }

      const conditions = [];

      if (min !== null) {
        conditions.push({
          $gte: [effectivePriceExpression, min],
        });
      }

      if (max !== null) {
        conditions.push({
          $lte: [effectivePriceExpression, max],
        });
      }

      filter.$expr = {
        $and: conditions,
      };
    }

    // ==========================================
    // PRODUCT FLAGS
    // ==========================================

    const appliedFlags = applyFlagFilters(
      filter,
      req.query
    );

    // ==========================================
    // STOCK FILTER
    // ==========================================

    if (stockQuery === "in-stock") {
      filter.stock = { $gt: 0 };
    }

    if (stockQuery === "out-of-stock") {
      filter.stock = { $lte: 0 };
    }

    // ==========================================
    // OFFER FILTER
    // ==========================================

    if (["true", "1", "yes"].includes(offerQuery)) {
      const offerConditions = [
        { $lt: ["$discountPrice", "$price"] },
        { $gt: ["$discountPrice", 0] },
      ];

      filter.$expr = filter.$expr
        ? {
            $and: [
              filter.$expr,
              ...offerConditions,
            ],
          }
        : {
            $and: offerConditions,
          };
    }

    // ==========================================
    // SORT
    // ==========================================

    const sortOption =
      sortOptions[sortQuery] || sortOptions.newest;

    // ==========================================
    // DATABASE QUERIES
    // IMPORTANT:
    // এখানে brand populate করা হচ্ছে না।
    // কারণ পুরোনো ডেটায় brand: "Apple" থাকলে
    // Mongoose ObjectId CastError দিতে পারে।
    // ==========================================

    const [products, total, facetRows] = await Promise.all([
      Product.find(filter)
        .select("-__v")
        .populate("category", "name slug")
        .populate("subCategory", "name slug")
        .populate("childCategory", "name slug")
        .populate("subChildCategory", "name slug")
        .populate("additionalCategories", "name slug")
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .lean(),

      Product.countDocuments(filter),

      Product.aggregate([
        {
          $match: filter,
        },
        {
          $project: {
            brand: 1,
            brandSlug: 1,
            series: 1,
            displaySize: 1,
            display: 1,
            screenSize: 1,
            processor: 1,
            colors: 1,
            variants: 1,
            storage: 1,
            effectivePrice: effectivePriceExpression,
          },
        },
        {
          $group: {
            _id: null,

            brands: {
              $addToSet: "$brand",
            },

            brandSlugs: {
              $addToSet: "$brandSlug",
            },

            series: {
              $addToSet: "$series",
            },

            displaySizes: {
              $addToSet: {
                $ifNull: [
                  "$displaySize",
                  {
                    $ifNull: [
                      "$display",
                      "$screenSize",
                    ],
                  },
                ],
              },
            },

            processors: {
              $addToSet: "$processor",
            },

            colors: {
              $push: "$colors",
            },

            variants: {
              $push: "$variants",
            },

            storageFields: {
              $push: "$storage",
            },

            prices: {
              $push: "$effectivePrice",
            },
          },
        },
      ]),
    ]);

    // ==========================================
    // RESOLVE BRAND INFORMATION
    // Supports ObjectId and legacy String values
    // ==========================================

    const facet = facetRows[0] || {};

    const allBrandValues = [
      ...products.map((product) => product.brand),
      ...(facet.brands || []),
    ];

    const allBrandSlugs = [
      ...products.map((product) => product.brandSlug),
      ...(facet.brandSlugs || []),
    ];

    const brandIds = [];
    const brandNames = [];
    const brandSlugValues = [];

    for (const value of allBrandValues) {
      if (!value) continue;

      const rawValue =
        typeof value === "object" && value._id
          ? String(value._id)
          : String(value);

      if (mongoose.Types.ObjectId.isValid(rawValue)) {
        brandIds.push(
          new mongoose.Types.ObjectId(rawValue)
        );
      } else {
        brandNames.push(rawValue.trim());
      }
    }

    for (const value of allBrandSlugs) {
      if (value && typeof value === "string") {
        brandSlugValues.push(slugify(value));
      }
    }

    const brandLookupConditions = [];

    if (brandIds.length) {
      brandLookupConditions.push({
        _id: {
          $in: [...new Map(
            brandIds.map((id) => [String(id), id])
          ).values()],
        },
      });
    }

    if (brandNames.length) {
      brandLookupConditions.push({
        name: {
          $in: [...new Set(brandNames)],
        },
        },
      );
    }

    if (brandSlugValues.length) {
      brandLookupConditions.push({
        slug: {
          $in: [...new Set(brandSlugValues)],
        },
      });
    }

    const brandDocuments = brandLookupConditions.length
      ? await Brand.find({
          $or: brandLookupConditions,
        })
          .select("_id name slug")
          .lean()
      : [];

    // ==========================================
    // BRAND MAP
    // ==========================================

    const brandById = new Map();
    const brandBySlug = new Map();
    const brandByName = new Map();

    for (const brand of brandDocuments) {
      brandById.set(String(brand._id), brand);

      if (brand.slug) {
        brandBySlug.set(
          slugify(brand.slug),
          brand
        );
      }

      if (brand.name) {
        brandByName.set(
          brand.name.toLowerCase().trim(),
          brand
        );
      }
    }

    // ==========================================
    // ATTACH BRAND NAME TO PRODUCTS
    // ==========================================

    const formattedProducts = products.map((product) => {
      const rawBrand = product.brand;

      const rawBrandId =
        rawBrand && typeof rawBrand === "object"
          ? String(rawBrand._id || "")
          : rawBrand
            ? String(rawBrand)
            : "";

      const rawBrandName =
        rawBrand && typeof rawBrand === "string" &&
        !mongoose.Types.ObjectId.isValid(rawBrand)
          ? rawBrand.trim()
          : "";

      const brandSlug = slugify(
        product.brandSlug || rawBrandName
      );

      const brand =
        (rawBrandId && brandById.get(rawBrandId)) ||
        (brandSlug && brandBySlug.get(brandSlug)) ||
        (rawBrandName &&
          brandByName.get(rawBrandName.toLowerCase())) ||
        null;

      return {
        ...product,

        brand: brand
          ? {
              _id: brand._id,
              name: brand.name,
              slug: brand.slug,
            }
          : rawBrandName
            ? {
                _id: null,
                name: rawBrandName,
                slug: brandSlug,
              }
            : null,

        brandSlug:
          brand?.slug ||
          product.brandSlug ||
          brandSlug ||
          "",
      };
    });

    // ==========================================
    // STORAGE FILTER
    // ==========================================

    const storageValues = [
      ...(facet.storageFields || []).flatMap((value) =>
        Array.isArray(value)
          ? value
          : value
            ? [value]
            : []
      ),

      ...(facet.variants || []).flatMap((variants) =>
        Array.isArray(variants)
          ? variants
              .map((variant) => variant?.storage)
              .filter(Boolean)
          : []
      ),
    ];

    // ==========================================
    // COLOR FILTER
    // ==========================================

    const colorValues = (facet.colors || []).flatMap(
      (colors) =>
        Array.isArray(colors)
          ? colors.map((color) =>
              typeof color === "string"
                ? color
                : color?.name
            )
          : []
    );

    // ==========================================
    // PRICE FILTER VALUES
    // ==========================================

    const validPrices = (facet.prices || []).filter(
      (price) =>
        typeof price === "number" &&
        Number.isFinite(price)
    );

    // ==========================================
    // CATEGORY INFORMATION
    // ==========================================

    const selected = categoryQuery
      ? await findCategoryBySlug(categoryQuery)
      : null;

    // ==========================================
    // BRAND FACET
    // ==========================================

    const facetBrandList = [];

    for (const value of [
      ...(facet.brands || []),
    ]) {
      if (!value) continue;

      const rawId =
        typeof value === "object" && value._id
          ? String(value._id)
          : String(value);

      const brand = mongoose.Types.ObjectId.isValid(rawId)
        ? brandById.get(rawId)
        : brandByName.get(rawId.toLowerCase());

      if (brand?.name) {
        facetBrandList.push(brand.name);
      } else if (!mongoose.Types.ObjectId.isValid(rawId)) {
        facetBrandList.push(rawId);
      }
    }

    for (const slug of facet.brandSlugs || []) {
      if (!slug) continue;

      const brand = brandBySlug.get(slugify(slug));

      if (brand?.name) {
        facetBrandList.push(brand.name);
      }
    }

    // ==========================================
    // FINAL RESPONSE
    // ==========================================

    const response = {
      success: true,

      count: formattedProducts.length,
      total,

      page,
      limit,
      totalPages: Math.ceil(total / limit),

      products: formattedProducts,

      sectionTitle:
        appliedFlags.length === 1 &&
        filter[appliedFlags[0]] === true
          ? PRODUCT_FLAGS[appliedFlags[0]]
          : null,

      category: selected
        ? {
            name: selected.category.name,
            slug: selected.category.slug,
            mainCategory:
              selected.category.mainCategory || null,
            subCategory:
              selected.category.subCategory || null,
            childCategory:
              selected.category.childCategory || null,
          }
        : null,

      filters: {
        brands: uniqueStrings(facetBrandList),

        series: uniqueStrings(facet.series || []),

        displaySizes: uniqueStrings(
          facet.displaySizes || []
        ),

        storage: uniqueStrings(storageValues),

        processors: uniqueStrings(
          facet.processors || []
        ),

        colors: uniqueStrings(colorValues),

        price: {
          min: validPrices.length
            ? Math.min(...validPrices)
            : 0,

          max: validPrices.length
            ? Math.max(...validPrices)
            : 0,
        },
      },
    };

    return sendCachedResponse(
      res,
      cacheKey,
      response
    );

  } catch (error) {
    console.error(
      "GET ALL PRODUCT ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to get products",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};


/* =====================================================
   9. SEARCH PRODUCTS
===================================================== */


// =====================================================
// REUSABLE PRODUCT SEARCH FILTER
// =====================================================

const buildProductSearchFilter = (search) => {
  if (!search) return {};

  const safeSearch = escapeRegex(search);

  return {
    $or: [
      { name: { $regex: safeSearch, $options: "i" } },
      { slug: { $regex: safeSearch, $options: "i" } },
      { sku: { $regex: safeSearch, $options: "i" } },
    ],
  };
};


// =====================================================
// 1. GET ALL PRODUCTS (OPTIMIZED)
// =====================================================

export const getProducts = async (req, res) => {
  try {
    // -----------------------------------------------
    // SEARCH PARAMETERS
    // -----------------------------------------------

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      48,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 12)
    );

    const skip = (page - 1) * limit;

    const search = cleanString(req.query.search);

    // -----------------------------------------------
    // NORMALIZED REDIS CACHE KEY
    // -----------------------------------------------

    const normalizedSearch = search.toLowerCase();

    const cacheKey = [
      "products:v2",
      `page:${page}`,
      `limit:${limit}`,
      `search:${encodeURIComponent(normalizedSearch)}`,
    ].join(":");

    // -----------------------------------------------
    // REDIS CACHE CHECK
    // -----------------------------------------------

    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    // -----------------------------------------------
    // MONGODB FILTER
    // -----------------------------------------------

    const filter = buildProductSearchFilter(search);

    // -----------------------------------------------
    // PARALLEL DATABASE QUERIES
    // -----------------------------------------------

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select("-__v")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Product.countDocuments(filter),
    ]);

    // -----------------------------------------------
    // RESPONSE
    // -----------------------------------------------

    const response = {
      success: true,
      count: products.length,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      products,
    };

    return sendCachedResponse(res, cacheKey, response);

  } catch (error) {
    console.error("GET PRODUCTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load products",
    });
  }
};


// =====================================================
// 2. PUBLIC COMPARE SEARCH (OPTIMIZED)
// =====================================================

export const getPublicCompareProducts = async (req, res) => {
  try {
    // -----------------------------------------------
    // SEARCH VALIDATION
    // -----------------------------------------------

    const search = cleanString(req.query.search);

    if (!search || search.length < 2) {
      return res.status(200).json({
        success: true,
        products: [],
      });
    }

    // -----------------------------------------------
    // NORMALIZED CACHE KEY
    // -----------------------------------------------

    const normalizedSearch = search.toLowerCase();

    const cacheKey = `compare:products:v2:${encodeURIComponent(
      normalizedSearch
    )}`;

    // -----------------------------------------------
    // REDIS CACHE CHECK
    // -----------------------------------------------

    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    // -----------------------------------------------
    // MONGODB SEARCH
    // -----------------------------------------------

    const filter = buildProductSearchFilter(search);

    const products = await Product.find(filter)
      .select(
        "name slug sku brand price discountPrice image images specifications specificationGroups"
      )
      .sort({ createdAt: -1, _id: -1 })
      .limit(8)
      .lean();

    // -----------------------------------------------
    // RESPONSE
    // -----------------------------------------------

    const response = {
      success: true,
      count: products.length,
      products,
    };

    return sendCachedResponse(res, cacheKey, response);

  } catch (error) {
    console.error("PUBLIC COMPARE SEARCH ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search products",
    });
  }
};


/* =====================================================
   10. GET PRODUCT BY ID
===================================================== */

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    const cacheKey = `by-id:${id}`;
    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    const product = await Product.findById(id)
      .populate("category", "name slug")
      .populate("subCategory", "name slug")
      .populate("childCategory", "name slug")
      .populate("subChildCategory", "name slug")
      .populate("additionalCategories", "name slug")
      .lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return sendCachedResponse(res, cacheKey, {
      success: true,
      product,
    });
  } catch (error) {
    console.error("GET PRODUCT BY ID ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to get product",
    });
  }
};

/* =====================================================
   10.1 GET PRODUCT BY SLUG  (storefront details page)
   GET /products/slug/:slug   (an ObjectId is accepted too)
===================================================== */


export const getProductBySlug = async (req, res) => {
  try {
    const slug = cleanString(req.params.slug);

    if (!slug) {
      return res.status(400).json({
        success: false,
        message: "Product slug is required",
      });
    }

    // ==========================================
    // CACHE
    // ==========================================

    const cacheKey = `by-slug:${slug.toLowerCase()}`;

    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    // ==========================================
    // PRODUCT FILTER
    // ==========================================

    const filter = {
      isActive: { $ne: false },
      $or: [
        { slug },
        ...(isValidObjectId(slug)
          ? [{ _id: new mongoose.Types.ObjectId(slug) }]
          : []),
      ],
    };

    // ==========================================
    // FIND PRODUCT
    // ==========================================

    const product = await Product.findOne(filter)
      .populate("category", "name slug")
      .populate("subCategory", "name slug")
      .populate("childCategory", "name slug")
      .populate("subChildCategory", "name slug")
      .populate("additionalCategories", "name slug")
      .lean();

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // ==========================================
    // RESOLVE BRAND
    // ==========================================

    const rawBrand = product.brand;

    let brandDocument = null;

    if (rawBrand) {
      const rawBrandValue =
        typeof rawBrand === "object" && rawBrand._id
          ? String(rawBrand._id)
          : String(rawBrand);

      // ObjectId Brand
      if (mongoose.Types.ObjectId.isValid(rawBrandValue)) {
        brandDocument = await Brand.findById(
          rawBrandValue
        )
          .select("_id name slug")
          .lean();
      } else {
        // Legacy String Brand: Apple, Samsung etc.
        const escapedName = rawBrandValue.replace(
          /[.*+?^${}()|[\]\\]/g,
          "\\$&"
        );

        brandDocument = await Brand.findOne({
          $or: [
            {
              name: {
                $regex: `^${escapedName}$`,
                $options: "i",
              },
            },
            {
              slug: slugify(rawBrandValue),
            },
          ],
        })
          .select("_id name slug")
          .lean();
      }
    }

    // ==========================================
    // BRAND FALLBACK
    // ==========================================

    if (!brandDocument && product.brandSlug) {
      brandDocument = await Brand.findOne({
        slug: slugify(product.brandSlug),
      })
        .select("_id name slug")
        .lean();
    }

    // ==========================================
    // FINAL PRODUCT RESPONSE
    // ==========================================

    const rawBrandName =
      typeof rawBrand === "string" &&
      !mongoose.Types.ObjectId.isValid(rawBrand)
        ? rawBrand.trim()
        : "";

    const finalProduct = {
      ...product,

      brand: brandDocument
        ? {
            _id: brandDocument._id,
            name: brandDocument.name,
            slug: brandDocument.slug,
          }
        : rawBrandName
          ? {
              _id: null,
              name: rawBrandName,
              slug: slugify(rawBrandName),
            }
          : null,

      brandSlug:
        brandDocument?.slug ||
        product.brandSlug ||
        (rawBrandName ? slugify(rawBrandName) : ""),
    };

    // ==========================================
    // RESPONSE
    // ==========================================

    return sendCachedResponse(res, cacheKey, {
      success: true,
      product: finalProduct,
    });

  } catch (error) {
    console.error(
      "GET PRODUCT BY SLUG ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to get product",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};


/* =====================================================
   11. DELETE PRODUCT
===================================================== */



export const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID",
      });
    }

    // Find Product
    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    // Collect all Cloudinary Public IDs
    const publicIds = collectPublicIds(product);

    // Delete Product from MongoDB
    await Product.findByIdAndDelete(id);

    // Delete Images from Cloudinary
    const { deletedImages, failedDeletes } = await destroyImages(publicIds);

    // Clear Cache
    await clearProductCache();

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully",
      cloudinary: {
        totalImages: publicIds.length,
        deletedImages,
        failedImages: failedDeletes.length,
      },
      data: {
        id: product._id,
      },
    });

  } catch (error) {
    console.error("DELETE PRODUCT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete product",
      error: error.message,
    });
  }
};



/* =====================================================
   12. CREATE REVIEW
===================================================== */

export const createReview = async (req, res) => {
  try {
    const { productId } = req.params;

    const {
      productSlug,
      productName,
      name,
      userName,
      rating,
      review,
      comment,
    } = req.body;

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const cleanName = String(name || userName || "").trim();
    const cleanReview = String(review || comment || "").trim();
    const numericRating = Number(rating);

    if (!cleanName || cleanName.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Name is required (maximum 80 characters).",
      });
    }

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "Rating must be between 1 and 5.",
      });
    }

    if (!cleanReview || cleanReview.length > 3000) {
      return res.status(400).json({
        success: false,
        message: "Review is required (maximum 3000 characters).",
      });
    }

    const product = await Product.findById(productId).select("name slug");

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    const images = (req.files || []).map((file) => ({
      url: file.path,
      publicId: file.filename,
    }));

    const newReview = await Review.create({
      productId: product._id,
      productSlug: product.slug || productSlug || "",
      productName: product.name || productName || "",
      name: cleanName,
      userName: cleanName,
      rating: numericRating,
      review: cleanReview,
      comment: cleanReview,
      images,
    });

    return res.status(201).json({
      success: true,
      message: "Review submitted successfully.",
      review: newReview,
      data: newReview,
    });
  } catch (error) {
    console.error("Create review error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit review.",
    });
  }
};

/* =====================================================
   13. GET PRODUCT REVIEWS
===================================================== */

export const getProductReviews = async (req, res) => {
  try {
    const { productId } = req.params;

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const exists = await Product.exists({ _id: productId });

    if (!exists) {
      return res.status(404).json({
        success: false,
        message: "Product not found.",
      });
    }

    const requestedPage = Number(req.query.page);
    const requestedLimit = Number(req.query.limit);

    const page =
      Number.isInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;

    const limit =
      Number.isInteger(requestedLimit) && requestedLimit > 0
        ? Math.min(requestedLimit, 100)
        : 50;

    const filter = {
      productId: new mongoose.Types.ObjectId(productId),
    };

    const [reviews, total, ratingStats] = await Promise.all([
      Review.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Review.countDocuments(filter),

      Review.aggregate([
        { $match: filter },
        {
          $group: {
            _id: "$rating",
            count: { $sum: 1 },
            sum: { $sum: "$rating" },
          },
        },
      ]),
    ]);

    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let ratingSum = 0;

    for (const item of ratingStats) {
      counts[item._id] = item.count;
      ratingSum += item.sum;
    }

    return res.status(200).json({
      success: true,
      reviews,
      data: reviews,
      total,
      average: total > 0 ? Number((ratingSum / total).toFixed(2)) : 0,
      counts,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("Get product reviews error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch reviews.",
    });
  }
};

/* =====================================================
   14. GET REVIEW SUMMARY
===================================================== */

export const getReviewSummary = async (req, res) => {
  try {
    const { productId } = req.params;

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const summary = await Review.aggregate([
      {
        $match: {
          productId: new mongoose.Types.ObjectId(productId),
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          average: { $avg: "$rating" },
          ratings: { $push: "$rating" },
        },
      },
    ]);

    const result = summary[0];
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const rating of result?.ratings || []) {
      counts[rating] += 1;
    }

    return res.status(200).json({
      success: true,
      total: result?.total || 0,
      average: result ? Number(result.average.toFixed(2)) : 0,
      counts,
    });
  } catch (error) {
    console.error("Review summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch review summary.",
    });
  }
};

/* =====================================================
   15. GET DESKTOP PRODUCTS
===================================================== */

export const getDesktopProducts = async (req, res) => {
  try {
    // =========================================
    // 1. QUERY PARAMETERS
    // =========================================

    const mainCategorySlug = String(
      req.query.mainCategory || ""
    ).trim().toLowerCase();

    const categorySlug = String(
      req.query.category || ""
    ).trim().toLowerCase();

    const childCategorySlug = String(
      req.query.childCategory || ""
    ).trim().toLowerCase();

    const subChildCategorySlug = String(
      req.query.subChildCategory || ""
    ).trim().toLowerCase();

    const offer = ["true", "1", "yes"].includes(
      String(req.query.offer || "").trim().toLowerCase()
    );

    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      48,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 12)
    );

    const skip = (page - 1) * limit;

    // =========================================
    // 2. REDIS CACHE
    // =========================================

    const cacheKey = `desktop-products:${JSON.stringify({
      mainCategorySlug,
      categorySlug,
      childCategorySlug,
      subChildCategorySlug,
      offer,
      page,
      limit,
    })}`;

    const cached = await getCachedResponse(res, cacheKey);

    if (cached.hit) {
      return res.status(200).json(cached.data);
    }

    // =========================================
    // 3. PRODUCT FILTER
    // =========================================

    const filter = {};

    let mainCategory = null;
    let subCategory = null;
    let childCategory = null;
    let subChildCategory = null;

    // =========================================
    // 4. MAIN CATEGORY FILTER
    // =========================================

    if (mainCategorySlug) {
      mainCategory = await MainCategory.findOne({
        slug: mainCategorySlug,
      })
        .select("_id name slug")
        .lean();

      if (!mainCategory) {
        return sendCachedResponse(res, cacheKey, {
          success: true,
          count: 0,
          total: 0,
          page,
          limit,
          totalPages: 0,
          products: [],
          message: `Main category not found: ${mainCategorySlug}`,
        });
      }

      filter.category = mainCategory._id;
    }

    // =========================================
    // 5. SUB CATEGORY FILTER
    // =========================================

    if (categorySlug && categorySlug !== "all") {
      const subCategoryFilter = {
        slug: categorySlug,
      };

      // Main category থাকলে তার অধীনেই SubCategory খুঁজবে
      if (mainCategory) {
        subCategoryFilter.mainCategory = mainCategory._id;
      }

      subCategory = await SubCategory.findOne(
        subCategoryFilter
      )
        .select("_id name slug mainCategory")
        .lean();

      if (!subCategory) {
        return sendCachedResponse(res, cacheKey, {
          success: true,
          count: 0,
          total: 0,
          page,
          limit,
          totalPages: 0,
          products: [],
          message: `Sub category not found: ${categorySlug}`,
        });
      }

      filter.subCategory = subCategory._id;

      // Main category দেওয়া না থাকলে SubCategory থেকে MainCategory নেবে
      if (!mainCategory) {
        filter.category = subCategory.mainCategory;
      }
    }

    // =========================================
    // 6. CHILD CATEGORY FILTER
    // =========================================

    if (childCategorySlug && childCategorySlug !== "all") {
      const childFilter = {
        slug: childCategorySlug,
      };

      if (mainCategory) {
        childFilter.mainCategory = mainCategory._id;
      }

      if (subCategory) {
        childFilter.subCategory = subCategory._id;
      }

      childCategory = await ChildCategory.findOne(childFilter)
        .select("_id name slug mainCategory subCategory")
        .lean();

      if (!childCategory) {
        return sendCachedResponse(res, cacheKey, {
          success: true,
          count: 0,
          total: 0,
          page,
          limit,
          totalPages: 0,
          products: [],
          message: `Child category not found: ${childCategorySlug}`,
        });
      }

      filter.childCategory = childCategory._id;

      if (!mainCategory) {
        filter.category = childCategory.mainCategory;
      }

      if (!subCategory) {
        filter.subCategory = childCategory.subCategory;
      }
    }

    // =========================================
    // 7. SUB CHILD CATEGORY FILTER
    // =========================================

    if (
      subChildCategorySlug &&
      subChildCategorySlug !== "all"
    ) {
      const subChildFilter = {
        slug: subChildCategorySlug,
      };

      if (mainCategory) {
        subChildFilter.mainCategory = mainCategory._id;
      }

      if (subCategory) {
        subChildFilter.subCategory = subCategory._id;
      }

      if (childCategory) {
        subChildFilter.childCategory = childCategory._id;
      }

      subChildCategory = await SubChildCategory.findOne(
        subChildFilter
      )
        .select("_id name slug mainCategory subCategory childCategory")
        .lean();

      if (!subChildCategory) {
        return sendCachedResponse(res, cacheKey, {
          success: true,
          count: 0,
          total: 0,
          page,
          limit,
          totalPages: 0,
          products: [],
          message: `Sub child category not found: ${subChildCategorySlug}`,
        });
      }

      filter.subChildCategory = subChildCategory._id;

      if (!mainCategory) {
        filter.category = subChildCategory.mainCategory;
      }

      if (!subCategory) {
        filter.subCategory = subChildCategory.subCategory;
      }

      if (!childCategory) {
        filter.childCategory = subChildCategory.childCategory;
      }
    }

    // =========================================
    // 8. OFFER FILTER
    // =========================================

    if (offer) {
      filter.$expr = {
        $and: [
          { $gt: ["$price", 0] },
          { $gt: ["$discountPrice", 0] },
          { $lt: ["$discountPrice", "$price"] },
        ],
      };
    }

    // =========================================
    // 9. FETCH PRODUCTS + TOTAL COUNT
    // =========================================

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select("-__v")
        .populate("category", "name slug")
        .populate("subCategory", "name slug")
        .populate("childCategory", "name slug")
        .populate("subChildCategory", "name slug")
        .populate("additionalCategories", "name slug")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Product.countDocuments(filter),
    ]);

    // =========================================
    // 10. RESPONSE
    // =========================================

    const response = {
      success: true,
      count: products.length,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      products,
    };

    return sendCachedResponse(res, cacheKey, response);

  } catch (error) {
    console.error("GET DESKTOP PRODUCTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch desktop products",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};