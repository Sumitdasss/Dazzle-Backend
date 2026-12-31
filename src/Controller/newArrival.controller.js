
import mongoose from "mongoose";

import NewArrival, {
  NEW_ARRIVAL_BADGES,
} from "../Model/NewArrival.model.js";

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
    console.error("NEW ARRIVAL CONTROLLER ERROR:", error);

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
// GET OR CREATE SECTION
// ==========================================

const getSection = async () => {
  return NewArrival.findOneAndUpdate(
    { key: "new-arrivals" },
    {
      $setOnInsert: {
        key: "new-arrivals",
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
// IMAGE HELPER
// ==========================================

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
// PUBLIC: GET NEW ARRIVALS
// ==========================================

export const getPublicNewArrivals = handle(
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
// ADMIN: GET NEW ARRIVALS
// ==========================================

export const getAdminNewArrivals = handle(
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
// ADMIN: UPDATE NEW ARRIVALS
// ==========================================

export const updateNewArrivals = handle(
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
      const cleanTitle = String(title).trim();

      if (!cleanTitle) {
        throw fail(400, "Title is required.");
      }

      section.title = cleanTitle;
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

          badge: NEW_ARRIVAL_BADGES.includes(
            item.badge
          )
            ? item.badge
            : "new",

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

    // Sync Product flag if your Product model has isNewArrival.
    if (items !== undefined) {
      const currentIds = section.items.map(
        (item) => String(item.product)
      );

      const removedIds = previousIds.filter(
        (id) => !currentIds.includes(id)
      );

      const updates = [];

      if (removedIds.length) {
        updates.push(
          Product.updateMany(
            { _id: { $in: removedIds } },
            { $set: { isNewArrival: false } }
          )
        );
      }

      if (currentIds.length) {
        updates.push(
          Product.updateMany(
            { _id: { $in: currentIds } },
            { $set: { isNewArrival: true } }
          )
        );
      }

      await Promise.all(updates);
    }

    const data = await buildResponse(section);

    res.status(200).json({
      success: true,
      message: "New Arrivals updated successfully.",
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

    const uploaded = getUploadedImage(req.file);
    const link = cleanLink(req.body.link);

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
        isActive === true ||
        String(isActive) === "true";
    }

    if (req.file) {
      const uploaded = getUploadedImage(req.file);

      banner.image = uploaded.image;
      banner.imagePublicId = uploaded.imagePublicId;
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

    banner.deleteOne();

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner deleted successfully.",
      data: section.banners,
    });
  }
);
