
import mongoose from "mongoose";

import FeatureProduct, {
  FEATURE_PRODUCT_BADGES,
  FEATURE_BANNER_POSITIONS,
} from "../Model/FeatureProduct.model.js";

import Product from "../Model/Product.model.js";
import cloudinary from "../Config/cloudinary.js";

// ==========================================
// CONSTANTS
// ==========================================

const MAX_BANNERS = 2;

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
    console.error("FEATURE PRODUCT CONTROLLER ERROR:", error);

    if (res.headersSent) return;

    const status =
      error.status ||
      (
        error.name === "ValidationError" ||
        error.name === "CastError"
          ? 400
          : 500
      );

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
// GET OR CREATE SECTION
// ==========================================

const getSection = async () => {
  return FeatureProduct.findOneAndUpdate(
    { key: "feature-products" },
    {
      $setOnInsert: {
        key: "feature-products",
      },
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    }
  );
};

// ==========================================
// IMAGE UPLOAD HELPER
// ==========================================

const getUploadedImage = (file) => {
  if (!file?.path || !file?.filename) {
    throw fail(
      400,
      "Uploaded image URL or Cloudinary public ID is missing."
    );
  }

  return {
    image: file.path,
    imagePublicId: file.filename,
  };
};

// ==========================================
// CLOUDINARY DELETE
// ==========================================

const deleteCloudinaryImage = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
    });
  } catch (error) {
    console.error(
      "FEATURE PRODUCT CLOUDINARY DELETE ERROR:",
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
// BOOLEAN HELPER
// ==========================================

const toBoolean = (value) =>
  value === true || String(value) === "true";

// ==========================================
// RESPONSE BUILDER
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
    .sort(
      (a, b) =>
        Number(a.sortOrder || 0) -
        Number(b.sortOrder || 0)
    );

  data.banners = (data.banners || [])
    .filter((banner) => {
      if (publicOnly && banner.isActive === false) {
        return false;
      }

      return true;
    })
    .sort(
      (a, b) =>
        Number(a.sortOrder || 0) -
        Number(b.sortOrder || 0)
    );

  if (publicOnly && !data.isActive) {
    data.items = [];
    data.banners = [];
  }

  return data;
};

// ==========================================
// PUBLIC: GET FEATURE PRODUCTS
// GET /getPublicFeatureProducts
// ==========================================

export const getPublicFeatureProducts = handle(
  async (req, res) => {
    const section = await getSection();

    const data = await buildResponse(section, {
      publicOnly: true,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: GET FEATURE PRODUCTS
// GET /getAdminFeatureProducts
// ==========================================

export const getAdminFeatureProducts = handle(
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
// ADMIN: UPDATE PRODUCTS + SECTION
// PUT /updateFeatureProducts
// ==========================================

export const updateFeatureProducts = handle(
  async (req, res) => {
    const {
      title,
      seeAllLink,
      isActive,
      items,
    } = req.body || {};

    const section = await getSection();

    if (title !== undefined) {
      const cleanTitle = String(title).trim();

      if (!cleanTitle) {
        throw fail(400, "Section title is required.");
      }

      section.title = cleanTitle;
    }

    if (seeAllLink !== undefined) {
      section.seeAllLink = cleanLink(seeAllLink);
    }

    if (isActive !== undefined) {
      section.isActive = toBoolean(isActive);
    }

    if (items !== undefined) {
      if (!Array.isArray(items)) {
        throw fail(400, "Items must be an array.");
      }

      const seen = new Set();
      const formattedItems = [];

      for (let index = 0; index < items.length; index++) {
        const item = items[index];

        const productId = String(
          item?.product?._id ??
          item?.product ??
          ""
        );

        if (!mongoose.isValidObjectId(productId)) {
          throw fail(
            400,
            `Invalid product ID at position ${index + 1}.`
          );
        }

        if (seen.has(productId)) {
          throw fail(
            400,
            "Duplicate products are not allowed."
          );
        }

        seen.add(productId);

        formattedItems.push({
          product: productId,

          badge: FEATURE_PRODUCT_BADGES.includes(
            item?.badge
          )
            ? item.badge
            : "hot",

          isOfficial: toBoolean(item?.isOfficial),

          sortOrder: index,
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

      const missing = productIds.filter(
        (id) => !existingIds.has(String(id))
      );

      if (missing.length) {
        throw fail(
          400,
          "One or more selected products do not exist."
        );
      }

      section.items = formattedItems;
    }

    await section.save();

    const data = await buildResponse(section);

    return res.status(200).json({
      success: true,
      message: "Feature Products updated successfully.",
      data,
    });
  }
);

// ==========================================
// ADMIN: UPDATE BACKGROUND
// PUT /admin/updateBackground
// FormData: backgroundMode, backgroundColor, image
// ==========================================

export const updateFeatureBackground = handle(
  async (req, res) => {
    const section = await getSection();

    const mode = String(
      req.body?.backgroundMode || "none"
    ).trim();

    if (!["none", "color", "image"].includes(mode)) {
      throw fail(
        400,
        "Invalid background mode."
      );
    }

    let oldPublicId = "";

    if (mode === "color") {
      const color = String(
        req.body?.backgroundColor || ""
      ).trim();

      if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) {
        throw fail(
          400,
          "A valid HEX background color is required."
        );
      }

      oldPublicId = section.backgroundImagePublicId;

      section.backgroundMode = "color";
      section.backgroundColor = color;
      section.backgroundImage = "";
      section.backgroundImagePublicId = "";
    }

    if (mode === "none") {
      oldPublicId = section.backgroundImagePublicId;

      section.backgroundMode = "none";
      section.backgroundColor = "";
      section.backgroundImage = "";
      section.backgroundImagePublicId = "";
    }

    if (mode === "image") {
      if (req.file) {
        const uploaded = getUploadedImage(req.file);

        oldPublicId = section.backgroundImagePublicId;

        section.backgroundImage = uploaded.image;
        section.backgroundImagePublicId =
          uploaded.imagePublicId;
      } else if (!section.backgroundImage) {
        throw fail(
          400,
          "Please upload a background image."
        );
      }

      section.backgroundMode = "image";
      section.backgroundColor = "";
    }

    await section.save();

    if (
      oldPublicId &&
      oldPublicId !== section.backgroundImagePublicId
    ) {
      await deleteCloudinaryImage(oldPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Feature Products background updated.",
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
// FormData: image, link, alt, position
// ==========================================

export const addFeatureBanner = handle(
  async (req, res) => {
    if (!req.file) {
      throw fail(400, "Banner image is required.");
    }

    const section = await getSection();

    if (section.banners.length >= MAX_BANNERS) {
      throw fail(
        400,
        "Maximum 2 Feature Product banners are allowed."
      );
    }

    const uploaded = getUploadedImage(req.file);

    const position = String(
      req.body?.position || "bottom"
    );

    if (!FEATURE_BANNER_POSITIONS.includes(position)) {
      throw fail(400, "Invalid banner position.");
    }

    const link = cleanLink(req.body?.link || "");

    const sortOrder = section.banners.filter(
      (banner) => banner.position === position
    ).length;

    section.banners.push({
      image: uploaded.image,
      imagePublicId: uploaded.imagePublicId,
      link,
      alt: String(req.body?.alt || "").trim(),
      position,
      sortOrder,
      isActive:
        req.body?.isActive === undefined
          ? true
          : toBoolean(req.body.isActive),
    });

    await section.save();

    return res.status(201).json({
      success: true,
      message: "Feature banner added successfully.",
      data: {
        banners: section.banners,
      },
    });
  }
);

// ==========================================
// ADMIN: UPDATE BANNER
// PUT /admin/updateBanner/:bannerId
// FormData: image, link, alt, position, isActive
// ==========================================

export const updateFeatureBanner = handle(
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
      if (!FEATURE_BANNER_POSITIONS.includes(position)) {
        throw fail(
          400,
          "Banner position must be top or bottom."
        );
      }

      banner.position = position;
    }

    if (isActive !== undefined) {
      banner.isActive = toBoolean(isActive);
    }

    let oldPublicId = "";

    if (req.file) {
      const uploaded = getUploadedImage(req.file);

      oldPublicId = banner.imagePublicId;

      banner.image = uploaded.image;
      banner.imagePublicId = uploaded.imagePublicId;
    }

    // Save first so old image deletion does not affect saved data.
    await section.save();

    if (
      oldPublicId &&
      oldPublicId !== banner.imagePublicId
    ) {
      await deleteCloudinaryImage(oldPublicId);
    }

    return res.status(200).json({
      success: true,
      message: "Feature banner updated successfully.",
      data: {
        banners: section.banners,
      },
    });
  }
);

// ==========================================
// ADMIN: REORDER BANNERS
// PUT /admin/banners/order
// Body: { ids: [...] }
// ==========================================

export const reorderFeatureBanners = handle(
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

    const orderedBanners = ids.map((id, index) => {
      const banner = section.banners.id(id);

      return {
        ...banner.toObject(),
        sortOrder: index,
      };
    });

    section.banners = orderedBanners;

    await section.save();

    return res.status(200).json({
      success: true,
      message: "Banner order updated successfully.",
      data: {
        banners: section.banners,
      },
    });
  }
);

// ==========================================
// ADMIN: DELETE BANNER
// DELETE /admin/deleteBanner/:bannerId
// ==========================================

export const deleteFeatureBanner = handle(
  async (req, res) => {
    const section = await getSection();

    const banner = section.banners.id(
      req.params.bannerId
    );

    if (!banner) {
      throw fail(404, "Banner not found.");
    }

    const oldPublicId = banner.imagePublicId;

    banner.deleteOne();

    // Recalculate remaining order for each position.
    for (const position of FEATURE_BANNER_POSITIONS) {
      const samePosition = section.banners
        .filter(
          (item) => item.position === position
        )
        .sort(
          (a, b) =>
            Number(a.sortOrder || 0) -
            Number(b.sortOrder || 0)
        );

      samePosition.forEach((item, index) => {
        item.sortOrder = index;
      });
    }

    await section.save();

    await deleteCloudinaryImage(oldPublicId);

    return res.status(200).json({
      success: true,
      message: "Feature banner deleted successfully.",
      data: {
        banners: section.banners,
      },
    });
  }
);
