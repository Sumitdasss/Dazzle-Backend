
import mongoose from "mongoose";

import HomepageBrandSection from "../Model/HomepageBrandSection.model.js";
import Brand from "../Model/Brand.model.js";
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
  "brand",
  "brandSlug",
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
    console.error(
      "HOMEPAGE BRAND SECTION ERROR:",
      error
    );

    if (res.headersSent) return;

    const status =
      error.status ||
      (
        error.name === "ValidationError" ||
        error.name === "CastError"
          ? 400
          : 500
      );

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
  return HomepageBrandSection.findOneAndUpdate(
    {
      key: "homepage-brand-section",
    },
    {
      $setOnInsert: {
        key: "homepage-brand-section",
      },
    },
    {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    }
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
// UPLOADED IMAGE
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
    images: product.images || [],

    price: finalPrice,
    oldPrice: hasDiscount ? basePrice : 0,

    discountPercent: hasDiscount
      ? Math.round(
          ((basePrice - finalPrice) / basePrice) * 100
        )
      : 0,

    stock,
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
  const data = section.toObject();

  // ----------------------------------------
  // POPULATE BRANDS
  // ----------------------------------------

  const brandSections = await Promise.all(
    data.brandSections.map(async (item) => {
      const brand = await Brand.findById(
        item.brand
      ).select(
        "name slug brandImage isActive"
      );

      if (!brand) return null;

      if (publicOnly && !brand.isActive) {
        return null;
      }

      if (publicOnly && !item.isActive) {
        return null;
      }

      // ------------------------------------
      // POPULATE SELECTED PRODUCTS
      // ------------------------------------

      const products = await Product.find({
        _id: {
          $in: item.products,
        },
        ...(publicOnly
          ? { isActive: true }
          : {}),
      })
        .select(PRODUCT_FIELDS)
        .lean();

      // Preserve admin-selected product order
      const productMap = new Map(
        products.map((product) => [
          String(product._id),
          product,
        ])
      );

      const orderedProducts = item.products
        .map((id) => productMap.get(String(id)))
        .filter(Boolean)
        .map(toCard);

      return {
        _id: item._id,
        brand: brand.toObject(),
        products: orderedProducts,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      };
    })
  );

  data.brandSections = brandSections
    .filter(Boolean)
    .sort(
      (a, b) => a.sortOrder - b.sortOrder
    );

  // ----------------------------------------
  // BANNERS
  // ----------------------------------------

  if (publicOnly) {
    data.banners = data.banners
      .filter((banner) => banner.isActive)
      .sort(
        (a, b) => a.sortOrder - b.sortOrder
      );
  }

  return data;
};

// ==========================================
// PUBLIC: GET HOMEPAGE BRAND SECTION
// ==========================================

export const getPublicHomepageBrandSection = handle(
  async (req, res) => {
    const section = await getSection();

    const data = await buildResponse(section, {
      publicOnly: true,
    });

    if (!data.isActive) {
      data.banners = [];
      data.brandSections = [];
    }

    res.status(200).json({
      success: true,
      data,
    });
  }
);

// ==========================================
// ADMIN: GET HOMEPAGE BRAND SECTION
// ==========================================

export const getAdminHomepageBrandSection = handle(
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
// ADMIN: UPDATE HOMEPAGE SETTINGS
// ==========================================

export const updateHomepageBrandSection = handle(
  async (req, res) => {
    const {
      title,
      seeAllLink,
      isActive,
      brandSections,
    } = req.body || {};

    const section = await getSection();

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

    // --------------------------------------
    // UPDATE BRAND SECTIONS
    // --------------------------------------

    if (brandSections !== undefined) {
      if (!Array.isArray(brandSections)) {
        throw fail(
          400,
          "Brand sections must be an array."
        );
      }

      const seenBrands = new Set();
      const formattedSections = [];

      for (
        let index = 0;
        index < brandSections.length;
        index++
      ) {
        const item = brandSections[index];

        const brandId = String(
          item?.brand || ""
        );

        if (
          !mongoose.isValidObjectId(brandId)
        ) {
          throw fail(
            400,
            "Invalid brand ID."
          );
        }

        if (seenBrands.has(brandId)) {
          throw fail(
            400,
            "Duplicate brand sections are not allowed."
          );
        }

        seenBrands.add(brandId);

        const brand = await Brand.findById(
          brandId
        );

        if (!brand) {
          throw fail(
            404,
            "Selected brand not found."
          );
        }

        const productIds = Array.isArray(
          item.products
        )
          ? [
              ...new Set(
                item.products.map(String)
              ),
            ]
          : [];

        for (const id of productIds) {
          if (!mongoose.isValidObjectId(id)) {
            throw fail(
              400,
              "Invalid product ID."
            );
          }
        }

        // ----------------------------------
        // CHECK PRODUCTS BELONG TO BRAND
        // ----------------------------------

        const products = productIds.length
          ? await Product.find({
              _id: {
                $in: productIds,
              },

              $or: [
                { brand: brand._id },
                { brandSlug: brand.slug },
              ],
            }).select("_id")
          : [];

        if (products.length !== productIds.length) {
          throw fail(
            400,
            `Some products do not belong to ${brand.name}.`
          );
        }

        formattedSections.push({
          brand: brand._id,
          products: productIds,

          sortOrder: index,

          isActive:
            item.isActive === undefined
              ? true
              : (
                  item.isActive === true ||
                  String(item.isActive) === "true"
                ),
        });
      }

      section.brandSections = formattedSections;
    }

    await section.save();

    const data = await buildResponse(section);

    res.status(200).json({
      success: true,
      message:
        "Homepage brand section updated successfully.",
      data,
    });
  }
);

// ==========================================
// ADMIN: ADD BANNER
// ==========================================

export const addHomepageBanner = handle(
  async (req, res) => {
    if (!req.file) {
      throw fail(
        400,
        "Banner image is required."
      );
    }

    const section = await getSection();

    if (section.banners.length >= 2) {
      throw fail(
        400,
        "Maximum 2 banners are allowed."
      );
    }

    const uploaded = getUploadedImage(req.file);

    const placement =
      req.body.placement === "bottom"
        ? "bottom"
        : "top";

    section.banners.push({
      image: uploaded.image,
      imagePublicId: uploaded.imagePublicId,

      link: cleanLink(req.body.link || ""),
      alt: String(req.body.alt || "").trim(),

      placement,
      sortOrder: section.banners.length,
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

export const updateHomepageBanner = handle(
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
      placement,
      isActive,
    } = req.body || {};

    if (link !== undefined) {
      banner.link = cleanLink(link);
    }

    if (alt !== undefined) {
      banner.alt = String(alt).trim();
    }

    if (placement !== undefined) {
      if (!["top", "bottom"].includes(placement)) {
        throw fail(
          400,
          "Placement must be top or bottom."
        );
      }

      banner.placement = placement;
    }

    if (isActive !== undefined) {
      banner.isActive =
        isActive === true ||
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

export const reorderHomepageBanners = handle(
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
      throw fail(
        400,
        "Invalid banner order."
      );
    }

    section.banners = ids.map((id, index) => {
      const banner = section.banners
        .id(id)
        .toObject();

      banner.sortOrder = index;

      return banner;
    });

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner order updated successfully.",
      data: section.banners,
    });
  }
);

// ==========================================
// ADMIN: DELETE BANNER
// ==========================================

export const deleteHomepageBanner = handle(
  async (req, res) => {
    const section = await getSection();

    const banner = section.banners.id(
      req.params.bannerId
    );

    if (!banner) {
      throw fail(404, "Banner not found.");
    }

    // Remove database entry
    banner.deleteOne();

    section.banners.forEach((item, index) => {
      item.sortOrder = index;
    });

    await section.save();

    res.status(200).json({
      success: true,
      message: "Banner deleted successfully.",
      data: section.banners,
    });
  }
);
