
import mongoose from "mongoose";

import Trending, {
  TABS,
  BADGES,
} from "../Model/Trending.model.js";

import Product from "../Model/Product.model.js";

// ==========================================
// CONSTANTS
// ==========================================

const PRODUCT_FIELDS = [
  "name",
  "slug",
  "images",
  "price",
  "discountPrice",
  "stock",
  "variants.price",
  "variants.stock",
  "isActive",
].join(" ");

// ==========================================
// ERROR HANDLER
// ==========================================

const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    console.error("TRENDING CONTROLLER ERROR:", error);

    if (res.headersSent) return;

    const status =
      error.status ||
      (error.name === "ValidationError" ||
      error.name === "CastError"
        ? 400
        : 500);

    res.status(status).json({
      success: false,
      message:
        status === 500
          ? "Internal server error."
          : error.message,
    });
  }
};

// ==========================================
// GET OR CREATE TRENDING DOCUMENT
// ==========================================

const getSection = async () => {
  return Trending.findOneAndUpdate(
    { key: "trending" },
    {
      $setOnInsert: {
        key: "trending",
      },
    },
    {
      returnDocument: "after",
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );
};

// ==========================================
// UPLOADED IMAGE HELPER
// ==========================================

// Image upload is handled by upload.js middleware.
// Controller only reads the uploaded file information.

const getUploadedImage = (file) => {
  if (!file?.path || !file?.filename) {
    throw fail(
      400,
      "Uploaded image URL or public ID is missing."
    );
  }

  return {
    image: file.path,
    imagePublicId: file.filename,
  };
};

// ==========================================
// IMAGE DELETE HELPER
// ==========================================

// Delete is delegated to your existing upload
// middleware's storage provider only if you expose
// a deletion helper separately.
//
// No Cloudinary code is used in this controller.

const removeImage = async (publicId) => {
  if (!publicId) return;

  // Intentionally left to your separate upload
  // management utility.
  console.log(
    "Image deletion requires your upload utility:",
    publicId
  );
};

// ==========================================
// LINK VALIDATION
// ==========================================

const cleanLink = (value = "") => {
  const link = String(value).trim();

  if (
    link &&
    !/^(\/(?!\/)|https?:\/\/)/i.test(link)
  ) {
    throw fail(
      400,
      "Link must start with / or http(s)://"
    );
  }

  return link;
};

// ==========================================
// PRODUCT CARD FORMAT
// ==========================================

const toCard = (product) => {
  const variants = product.variants || [];

  const variantPrices = variants
    .map((variant) => Number(variant.price || 0))
    .filter((price) => price > 0);

  const basePrice =
    Number(product.price) > 0
      ? Number(product.price)
      : variantPrices.length
        ? Math.min(...variantPrices)
        : 0;

  const discountPrice = Number(
    product.discountPrice || 0
  );

  const hasDiscount =
    discountPrice > 0 &&
    discountPrice < basePrice;

  const finalPrice = hasDiscount
    ? discountPrice
    : basePrice;

  const stock = variants.length
    ? variants.reduce(
        (total, variant) =>
          total + Number(variant.stock || 0),
        0
      )
    : Number(product.stock || 0);

  return {
    _id: product._id,
    name: product.name,
    slug: product.slug,
    image: product.images?.[0] || "",
    price: finalPrice,
    oldPrice: hasDiscount ? basePrice : 0,

    discountPercent: hasDiscount
      ? Math.round(
          ((basePrice - finalPrice) / basePrice) * 100
        )
      : 0,

    inStock: stock > 0,
  };
};

// ==========================================
// BUILD RESPONSE
// ==========================================

const buildResponse = async (
  section,
  { publicOnly = false } = {}
) => {
  await section.populate({
    path: "items.product",
    select: PRODUCT_FIELDS,
  });

  const data = section.toObject();

  data.items = data.items
    .filter((item) => {
      if (!item.product) return false;

      if (
        publicOnly &&
        !item.product.isActive
      ) {
        return false;
      }

      return true;
    })
    .map((item) => ({
      ...item,
      product: toCard(item.product),
    }));

  if (publicOnly) {
    data.banners = data.banners.filter(
      (banner) => banner.isActive
    );
  }

  return data;
};

// ==========================================
// PUBLIC: GET TRENDING
// ==========================================

export const getPublicTrending = handle(
  async (req, res) => {
    const section = await getSection();

    const data = await buildResponse(section, {
      publicOnly: true,
    });

    if (!data.isActive) {
      data.items = [];
      data.banners = [];
    }

    res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: GET TRENDING
// ==========================================

export const getAdminTrending = handle(
  async (req, res) => {
    const section = await getSection();

    const data = await buildResponse(section);

    res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: UPDATE TRENDING
// ==========================================

export const updateTrending = handle(
  async (req, res) => {
    const {
      title,
      seeAllLink,
      isActive,
      items,
    } = req.body || {};

    const section = await getSection();

    const previousIds = section.items.map(
      (item) => String(item.product)
    );

    if (title !== undefined) {
      section.title = String(title).trim();
    }

    if (seeAllLink !== undefined) {
      section.seeAllLink = cleanLink(seeAllLink);
    }

    if (isActive !== undefined) {
      section.isActive =
        isActive === true ||
        String(isActive) === "true";
    }

    if (items !== undefined) {
      if (!Array.isArray(items)) {
        throw fail(400, "Items must be an array.");
      }

      const seen = new Set();
      const formattedItems = [];

      for (const item of items) {
        const productId = String(
          item?.product || ""
        );

        if (!mongoose.isValidObjectId(productId)) {
          continue;
        }

        if (seen.has(productId)) {
          continue;
        }

        seen.add(productId);

        formattedItems.push({
          product: productId,

          tabs: Array.isArray(item.tabs)
            ? item.tabs.filter((tab) =>
                TABS.includes(tab)
              )
            : ["newest"],

          badge: BADGES.includes(item.badge)
            ? item.badge
            : "none",

          isOfficial: Boolean(item.isOfficial),
        });
      }

      const productIds = formattedItems.map(
        (item) => item.product
      );

      const existingProducts = await Product.find({
        _id: { $in: productIds },
      }).select("_id");

      const existingIds = new Set(
        existingProducts.map((product) =>
          String(product._id)
        )
      );

      section.items = formattedItems.filter(
        (item) =>
          existingIds.has(String(item.product))
      );
    }

    await section.save();

    // Sync Product isTrending
    if (items !== undefined) {
      const currentIds = section.items.map(
        (item) => String(item.product)
      );

      const removedIds = previousIds.filter(
        (id) => !currentIds.includes(id)
      );

      await Promise.all([
        removedIds.length
          ? Product.updateMany(
              { _id: { $in: removedIds } },
              { $set: { isTrending: false } }
            )
          : Promise.resolve(),

        currentIds.length
          ? Product.updateMany(
              { _id: { $in: currentIds } },
              { $set: { isTrending: true } }
            )
          : Promise.resolve(),
      ]);
    }

    const data = await buildResponse(section);

    res.status(200).json({
      success: true,
      message: "Trending updated successfully.",
      data,
    });
  }
);

// ==========================================
// ADMIN: ADD BANNER
// ==========================================

export const addBanner = handle(
  async (req, res) => {
    if (!req.file) {
      throw fail(400, "Banner image is required.");
    }

    const link = cleanLink(req.body.link);

    // Already uploaded by upload.js
    const uploaded = getUploadedImage(req.file);

    const section = await getSection();

    section.banners.push({
      image: uploaded.image,
      imagePublicId: uploaded.imagePublicId,
      link,
      alt: String(req.body.alt || "").trim(),
      position:
        req.body.position === "bottom"
          ? "bottom"
          : "top",
      isActive: true,
    });

    await section.save();

    res.status(201).json({
      success: true,
      message: "Banner added successfully.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: UPDATE BANNER
// ==========================================

export const updateBanner = handle(
  async (req, res) => {
    const section = await getSection();

    const banner = section.banners.id(
      req.params.bannerId
    );

    if (!banner) {
      throw fail(404, "Banner not found.");
    }

    const {
      link,
      alt,
      position,
      isActive,
    } = req.body || {};

    if (link !== undefined) {
      banner.link = cleanLink(link);
    }

    if (alt !== undefined) {
      banner.alt = String(alt).trim();
    }

    if (position !== undefined) {
      if (!["top", "bottom"].includes(position)) {
        throw fail(400, "Invalid banner position.");
      }

      banner.position = position;
    }

    if (isActive !== undefined) {
      banner.isActive =
        String(isActive) === "true";
    }

    if (req.file) {
      const uploaded = getUploadedImage(req.file);

      banner.image = uploaded.image;
      banner.imagePublicId =
        uploaded.imagePublicId;
    }

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner updated successfully.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: REORDER BANNERS
// ==========================================

export const reorderBanners = handle(
  async (req, res) => {
    const ids = req.body?.ids;

    const section = await getSection();

    const valid =
      Array.isArray(ids) &&
      ids.length === section.banners.length &&
      new Set(ids).size === ids.length &&
      ids.every(
        (id) =>
          mongoose.isValidObjectId(id) &&
          section.banners.id(id)
      );

    if (!valid) {
      throw fail(400, "Invalid banner order.");
    }

    section.banners = ids.map((id) =>
      section.banners.id(id).toObject()
    );

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner order updated.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: DELETE BANNER
// ==========================================

export const deleteBanner = handle(
  async (req, res) => {
    const section = await getSection();

    const banner = section.banners.id(
      req.params.bannerId
    );

    if (!banner) {
      throw fail(404, "Banner not found.");
    }

    // Database entry deletion
    banner.deleteOne();

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner deleted successfully.",
      data: section.banners,
    });
  }
);
