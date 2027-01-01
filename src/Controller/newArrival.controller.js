
import mongoose from "mongoose";
import cloudinary from "../Config/cloudinary.js";

import NewArrival, {
  NEW_ARRIVAL_BADGES,
  BACKGROUND_MODES,
} from "../Model/NewArrival.model.js";

import Product from "../Model/Product.model.js";

// ==========================================
// CONSTANTS
// ==========================================

const PRODUCT_FIELDS = [
  "name",
  "slug",
  "images",
  "image",
  "thumbnail",
  "price",
  "discountPrice",
  "discountPercentage",
  "stock",
  "variants",
  "isActive",
  "warranty",
  "warrantyPeriod",
  "colors",
  "sizes",
  "ram",
  "sku",
].join(" ");

// ==========================================
// ERROR HELPERS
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

    return res.status(status).json({
      success: false,
      message:
        status === 500
          ? "Internal server error."
          : error.message,
    });
  }
};

// ==========================================
// BOOLEAN HELPER
// ==========================================

const parseBoolean = (value, fallback = false) => {
  if (value === undefined || value === null) {
    return fallback;
  }

  return (
    value === true ||
    String(value).toLowerCase() === "true"
  );
};

// ==========================================
// COLOR VALIDATION
// ==========================================

const isValidHex = (value) =>
  /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(
    String(value || "").trim()
  );

const cleanHex = (value) => {
  const color = String(value || "").trim();

  if (!isValidHex(color)) {
    throw fail(
      400,
      "Please provide a valid HEX color, e.g. #FF5733."
    );
  }

  if (color.length === 4) {
    return (
      "#" +
      color
        .slice(1)
        .split("")
        .map((char) => char + char)
        .join("")
    ).toLowerCase();
  }

  return color.toLowerCase();
};

// ==========================================
// GET OR CREATE SECTION
// ==========================================

const getSection = async () => {
  return NewArrival.findOneAndUpdate(
    {
      key: "new-arrivals",
    },
    {
      $setOnInsert: {
        key: "new-arrivals",
        title: "New Arrivals",
        seeAllLink: "/new-arrivals",
        backgroundMode: "none",
        backgroundColor: "",
        backgroundImage: "",
        backgroundImagePublicId: "",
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
// CLOUDINARY HELPERS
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

const deleteCloudinaryImage = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
    });
  } catch (error) {
    console.error(
      "NEW ARRIVAL CLOUDINARY DELETE ERROR:",
      error.message
    );
  }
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

const getImageUrl = (image) => {
  if (!image) return "";

  if (typeof image === "string") {
    return image;
  }

  return (
    image.url ||
    image.secure_url ||
    image.src ||
    ""
  );
};

const toCard = (product) => {
  const variants = Array.isArray(product.variants)
    ? product.variants
    : [];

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

  const firstImage =
    product.images?.[0] ||
    product.image ||
    product.thumbnail ||
    "";

  return {
    _id: product._id,
    name: product.name,
    slug: product.slug,

    image: getImageUrl(firstImage),

    price: finalPrice,

    oldPrice: hasDiscount
      ? basePrice
      : 0,

    discountPercent: hasDiscount
      ? Math.round(
          ((basePrice - finalPrice) / basePrice) * 100
        )
      : Number(product.discountPercentage || 0),

    stock,
    inStock: stock > 0,

    variants,

    colors: product.colors || [],
    sizes: product.sizes || [],
    ram: product.ram || [],
    sku: product.sku || "",

    warranty: product.warranty || "",
    warrantyPeriod: product.warrantyPeriod || "",

    isActive: product.isActive,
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

  data.items = (data.items || [])
    .filter((item) => {
      if (!item.product) return false;

      if (
        publicOnly &&
        item.product.isActive === false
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
    data.banners = (data.banners || []).filter(
      (banner) => banner.isActive && banner.image
    );
  }

  return data;
};

// ==========================================
// PUBLIC: GET NEW ARRIVALS
// GET /getPublicNewArrivals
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

    return res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: GET NEW ARRIVALS
// GET /getAdminNewArrivals
// ==========================================

export const getAdminNewArrivals = handle(
  async (req, res) => {
    const section = await getSection();

    const data = await buildResponse(section);

    return res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: UPDATE NEW ARRIVALS
// PUT /updateNewArrivals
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
      section.isActive = parseBoolean(
        isActive,
        section.isActive
      );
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

          isOfficial: parseBoolean(
            item.isOfficial,
            false
          ),
        });
      }

      const productIds = formattedItems.map(
        (item) => item.product
      );

      const existingProducts = productIds.length
        ? await Product.find({
            _id: { $in: productIds },
          }).select("_id")
        : [];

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

    // Sync Product flag when Product schema supports isNewArrival.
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
            {
              _id: { $in: removedIds },
            },
            {
              $set: { isNewArrival: false },
            }
          )
        );
      }

      if (currentIds.length) {
        updates.push(
          Product.updateMany(
            {
              _id: { $in: currentIds },
            },
            {
              $set: { isNewArrival: true },
            }
          )
        );
      }

      await Promise.all(updates);
    }

    const data = await buildResponse(section);

    return res.status(200).json({
      success: true,
      message: "New Arrivals updated successfully.",
      data,
    });
  }
);

// ==========================================
// ADMIN: UPDATE SECTION BACKGROUND
// PUT /admin/updateBackground
// FormData: backgroundMode, backgroundColor, image
// ==========================================

export const updateBackground = handle(
  async (req, res) => {
    const section = await getSection();

    const backgroundMode = String(
      req.body?.backgroundMode || ""
    ).trim();

    if (!BACKGROUND_MODES.includes(backgroundMode)) {
      throw fail(
        400,
        "Background mode must be none, color or image."
      );
    }

    const oldPublicId =
      section.backgroundImagePublicId;

    // ======================================
    // NO BACKGROUND
    // ======================================

    if (backgroundMode === "none") {
      section.backgroundMode = "none";
      section.backgroundColor = "";
      section.backgroundImage = "";
      section.backgroundImagePublicId = "";
    }

    // ======================================
    // COLOR BACKGROUND
    // ======================================

    if (backgroundMode === "color") {
      const color = cleanHex(
        req.body?.backgroundColor
      );

      section.backgroundMode = "color";
      section.backgroundColor = color;
      section.backgroundImage = "";
      section.backgroundImagePublicId = "";
    }

    // ======================================
    // IMAGE BACKGROUND
    // ======================================

    if (backgroundMode === "image") {
      if (req.file) {
        const uploaded = getUploadedImage(req.file);

        section.backgroundImage = uploaded.image;
        section.backgroundImagePublicId =
          uploaded.imagePublicId;
      }

      if (!section.backgroundImage) {
        throw fail(
          400,
          "Please upload a background image first."
        );
      }

      section.backgroundMode = "image";
      section.backgroundColor = "";
    }

    await section.save();

    // Delete old background when it is replaced or cleared.
    const currentPublicId =
      section.backgroundImagePublicId;

    if (
      oldPublicId &&
      oldPublicId !== currentPublicId
    ) {
      await deleteCloudinaryImage(oldPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Background updated successfully.",
      data: {
        backgroundMode: section.backgroundMode,
        backgroundColor: section.backgroundColor,
        backgroundImage: section.backgroundImage,
        backgroundImagePublicId:
          section.backgroundImagePublicId,
      },
    });
  }
);

// ==========================================
// ADMIN: ADD BANNER
// POST /admin/addBanner
// ==========================================

export const addBanner = handle(
  async (req, res) => {
    if (!req.file) {
      throw fail(400, "Banner image is required.");
    }

    const uploaded = getUploadedImage(req.file);
    const link = cleanLink(req.body?.link);

    const position =
      req.body?.position === "bottom"
        ? "bottom"
        : "top";

    const section = await getSection();

    section.banners.push({
      image: uploaded.image,
      imagePublicId: uploaded.imagePublicId,
      link,
      alt: String(req.body?.alt || "").trim(),
      position,
      isActive: true,
    });

    await section.save();

    return res.status(201).json({
      success: true,
      message: "Banner added successfully.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: UPDATE BANNER
// PUT /admin/updateBanner/:bannerId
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
      banner.isActive = parseBoolean(
        isActive,
        banner.isActive
      );
    }

    let oldPublicId = "";

    if (req.file) {
      const uploaded = getUploadedImage(req.file);

      oldPublicId = banner.imagePublicId;

      banner.image = uploaded.image;
      banner.imagePublicId = uploaded.imagePublicId;
    }

    await section.save();

    if (
      oldPublicId &&
      oldPublicId !== banner.imagePublicId
    ) {
      await deleteCloudinaryImage(oldPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Banner updated successfully.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: REORDER BANNERS
// PUT /admin/banners/order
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

    return res.status(200).json({
      success: true,
      message: "Banner order updated.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: DELETE BANNER
// DELETE /admin/deleteBanner/:bannerId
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

    const publicId = banner.imagePublicId;

    banner.deleteOne();

    await section.save();

    await deleteCloudinaryImage(publicId);

    return res.status(200).json({
      success: true,
      message: "Banner deleted successfully.",
      data: section.banners,
    });
  }
);
