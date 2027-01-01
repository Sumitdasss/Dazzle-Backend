
import mongoose from "mongoose";

import HotDeal from "../Model/HotDeal.model.js";
import Product from "../Model/Product.model.js";

// ==========================================
// CONSTANTS
// ==========================================

const HOT_DEAL_KEY = "hot-deal-of-the-day";

const ALLOWED_BADGES = [
  "none",
  "high-demand",
  "hot",
  "top-selling",
];

const PRODUCT_FIELDS =
  "name slug images image thumbnail price discountPrice discountPercentage stock variants isActive brand brandSlug warranty warrantyPeriod";

// ==========================================
// GET OR CREATE HOT DEAL SECTION
// ==========================================

const getHotDealSection = async () => {
  let section = await HotDeal.findOne({
    key: HOT_DEAL_KEY,
  });

  if (!section) {
    section = await HotDeal.create({
      key: HOT_DEAL_KEY,
      title: "Hot Deal of the Day",
      seeAllLink: "/hot-deals",
      isActive: true,
      backgroundColor: "#222222",
      items: [],
    });
  }

  return section;
};

// ==========================================
// PUBLIC
// GET /api/HotDeal/public
// ==========================================

export const getPublicHotDeal = async (req, res) => {
  try {
    const section = await HotDeal.findOne({
      key: HOT_DEAL_KEY,
      isActive: true,
    })
      .populate({
        path: "items.product",
        select: PRODUCT_FIELDS,
      })
      .lean();

    if (!section) {
      return res.status(200).json({
        success: true,
        data: {
          title: "Hot Deal of the Day",
          seeAllLink: "/hot-deals",
          isActive: false,
          backgroundColor: "#222222",
          items: [],
        },
      });
    }

    // ======================================
    // FILTER ACTIVE PRODUCTS
    // ======================================

    const items = (section.items || [])
      .filter(
        (item) =>
          item.product &&
          item.product.isActive !== false
      )
      .sort(
        (a, b) =>
          (a.sortOrder || 0) -
          (b.sortOrder || 0)
      );

    // ======================================
    // PUBLIC RESPONSE
    // ======================================

    return res.status(200).json({
      success: true,
      data: {
        title:
          section.title || "Hot Deal of the Day",

        seeAllLink:
          section.seeAllLink || "/hot-deals",

        isActive: section.isActive,

        backgroundColor:
          section.backgroundColor || "#222222",

        items,
      },
    });
  } catch (error) {
    console.error("GET PUBLIC HOT DEAL ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load Hot Deal section.",
    });
  }
};

// ==========================================
// ADMIN GET
// GET /api/HotDeal/getAdminHotDeal
// ==========================================

export const getAdminHotDeal = async (req, res) => {
  try {
    const section = await getHotDealSection();

    await section.populate({
      path: "items.product",
      select: PRODUCT_FIELDS,
    });

    return res.status(200).json({
      success: true,
      data: section,
    });
  } catch (error) {
    console.error("GET ADMIN HOT DEAL ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load Hot Deal settings.",
    });
  }
};

// ==========================================
// UPDATE HOT DEAL SECTION
// PUT /api/HotDeal/admin/updateHotDeal
// ==========================================

export const updateHotDeal = async (req, res) => {
  try {
    const {
      title,
      seeAllLink,
      isActive,
      backgroundColor,
      items,
    } = req.body;

    const section = await getHotDealSection();

    // ======================================
    // UPDATE TITLE
    // ======================================

    if (title !== undefined) {
      section.title =
        String(title).trim() ||
        "Hot Deal of the Day";
    }

    // ======================================
    // UPDATE SEE ALL LINK
    // ======================================

    if (seeAllLink !== undefined) {
      section.seeAllLink = String(seeAllLink).trim();
    }

    // ======================================
    // UPDATE VISIBILITY
    // ======================================

    if (isActive !== undefined) {
      section.isActive =
        isActive === true ||
        isActive === "true";
    }

    // ======================================
    // UPDATE BACKGROUND COLOR
    // ======================================

    if (backgroundColor !== undefined) {
      const color = String(backgroundColor)
        .trim()
        .toLowerCase();

      const isValidColor =
        /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color);

      if (!isValidColor) {
        return res.status(400).json({
          success: false,
          message: "Invalid background color. Use HEX format, e.g. #222222.",
        });
      }

      section.backgroundColor = color;
    }

    // ======================================
    // UPDATE PRODUCTS
    // ======================================

    if (items !== undefined) {
      if (!Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          message: "Items must be an array.",
        });
      }

      const preparedItems = [];

      for (let index = 0; index < items.length; index++) {
        const item = items[index];

        if (!item || typeof item !== "object") {
          continue;
        }

        const rawProductId =
          item.product?._id ?? item.product;

        const productId = String(
          rawProductId || ""
        );

        if (
          !productId ||
          !mongoose.Types.ObjectId.isValid(productId)
        ) {
          continue;
        }

        preparedItems.push({
          product: productId,
          sortOrder: index,

          badge: ALLOWED_BADGES.includes(item.badge)
            ? item.badge
            : "hot",
        });
      }

      // ====================================
      // CHECK DUPLICATE PRODUCTS
      // ====================================

      const uniqueIds = new Set(
        preparedItems.map((item) =>
          String(item.product)
        )
      );

      if (uniqueIds.size !== preparedItems.length) {
        return res.status(400).json({
          success: false,
          message: "Duplicate products are not allowed.",
        });
      }

      // ====================================
      // VERIFY PRODUCTS EXIST
      // ====================================

      const productIds = preparedItems.map(
        (item) => item.product
      );

      const existingProducts = productIds.length
        ? await Product.find({
            _id: { $in: productIds },
          })
            .select("_id")
            .lean()
        : [];

      const existingIds = new Set(
        existingProducts.map((product) =>
          String(product._id)
        )
      );

      const validItems = preparedItems
        .filter((item) =>
          existingIds.has(String(item.product))
        )
        .map((item, index) => ({
          ...item,
          sortOrder: index,
        }));

      section.items = validItems;
    }

    // ======================================
    // SAVE SECTION
    // ======================================

    await section.save();

    // ======================================
    // POPULATE PRODUCTS
    // ======================================

    await section.populate({
      path: "items.product",
      select: PRODUCT_FIELDS,
    });

    return res.status(200).json({
      success: true,
      message: "Hot Deal section updated successfully.",
      data: section,
    });
  } catch (error) {
    console.error("UPDATE HOT DEAL ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update Hot Deal section.",
      error: error.message,
    });
  }
};
