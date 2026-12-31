
import mongoose from "mongoose";

import MostPopular from "../Model/MostPopular.model.js";
import Product from "../Model/Product.model.js";
import cloudinary from "../Config/cloudinary.js";

// ==========================================
// DEFAULT 3 BANNERS
// ==========================================

const DEFAULT_BANNERS = () => [
  {
    alt: "Most Popular Banner 1",
    image: "",
    imagePublicId: "",
    link: "",
    isActive: true,
  },
  {
    alt: "Most Popular Banner 2",
    image: "",
    imagePublicId: "",
    link: "",
    isActive: true,
  },
  {
    alt: "Most Popular Banner 3",
    image: "",
    imagePublicId: "",
    link: "",
    isActive: true,
  },
];

// ==========================================
// GET OR CREATE SECTION
// ==========================================

const getSection = async () => {
  let section = await MostPopular.findOne({
    key: "most-popular",
  });

  // CREATE NEW SECTION
  if (!section) {
    section = await MostPopular.create({
      key: "most-popular",
      title: "Most Popular",
      seeAllLink: "/most-popular",
      isActive: true,
      imagePosition: "top",
      items: [],
      banners: DEFAULT_BANNERS(),
    });

    return section;
  }

  let changed = false;

  // ========================================
  // FIX OLD DOCUMENT IMAGE POSITION
  // ========================================

  if (
    !["top", "bottom"].includes(section.imagePosition)
  ) {
    section.imagePosition = "top";
    changed = true;
  }

  // ========================================
  // ALWAYS KEEP EXACTLY 3 BANNERS
  // ========================================

  if (!Array.isArray(section.banners)) {
    section.banners = DEFAULT_BANNERS();
    changed = true;
  } else if (section.banners.length !== 3) {
    const banners = [...section.banners].slice(0, 3);

    while (banners.length < 3) {
      banners.push({
        alt: `Most Popular Banner ${banners.length + 1}`,
        image: "",
        imagePublicId: "",
        link: "",
        isActive: true,
      });
    }

    section.banners = banners;
    changed = true;
  }

  if (changed) {
    await section.save();
  }

  return section;
};

// ==========================================
// DELETE CLOUDINARY IMAGE
// ==========================================

const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
    });
  } catch (error) {
    console.error(
      "CLOUDINARY DELETE ERROR:",
      error.message
    );
  }
};

// ==========================================
// PUBLIC
// GET /api/MostPopuler/public
// ==========================================

export const getPublicMostPopular = async (req, res) => {
  try {
    const section = await MostPopular.findOne({
      key: "most-popular",
      isActive: true,
    })
      .populate({
        path: "items.product",
        select:
          "name slug images image thumbnail price discountPrice discountPercentage stock variants isActive brand",
      })
      .lean();

    // SECTION NOT FOUND
    if (!section) {
      return res.status(200).json({
        success: true,
        data: {
          title: "Most Popular",
          seeAllLink: "/most-popular",
          isActive: true,
          imagePosition: "top",
          items: [],
          banners: [],
        },
      });
    }

    // ========================================
    // FILTER ACTIVE PRODUCTS
    // ========================================

    const items = (section.items || [])
      .filter(
        (item) =>
          item.product &&
          item.product.isActive !== false
      )
      .sort(
        (a, b) =>
          (a.sortOrder || 0) - (b.sortOrder || 0)
      );

    // ========================================
    // FILTER ACTIVE BANNERS
    // ========================================

    const banners = (section.banners || [])
      .filter(
        (banner) =>
          banner.isActive &&
          banner.image
      )
      .slice(0, 3);

    // ========================================
    // PUBLIC RESPONSE
    // ========================================

    return res.status(200).json({
      success: true,

      data: {
        title: section.title,
        seeAllLink: section.seeAllLink,
        isActive: section.isActive,

        // IMPORTANT: IMAGE POSITION
        imagePosition:
          section.imagePosition === "bottom"
            ? "bottom"
            : "top",

        items,
        banners,
      },
    });
  } catch (error) {
    console.error(
      "GET PUBLIC MOST POPULAR ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load Most Popular section.",
    });
  }
};

// ==========================================
// ADMIN GET
// GET /api/MostPopuler/getAdminMostPopular
// ==========================================

export const getAdminMostPopular = async (req, res) => {
  try {
    const section = await getSection();

    await section.populate({
      path: "items.product",
      select:
        "name slug images image thumbnail price discountPrice discountPercentage stock variants isActive brand",
    });

    return res.status(200).json({
      success: true,
      data: section,
    });
  } catch (error) {
    console.error(
      "GET ADMIN MOST POPULAR ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load Most Popular settings.",
    });
  }
};

// ==========================================
// UPDATE SECTION + PRODUCTS
// PUT /api/MostPopuler/admin/updateMostPopular
// ==========================================

export const updateMostPopular = async (req, res) => {
  try {
    const {
      title,
      seeAllLink,
      isActive,
      imagePosition,
      items,
    } = req.body;

    // ========================================
    // GET SECTION
    // ========================================

    const section = await getSection();

    // ========================================
    // UPDATE TITLE
    // ========================================

    if (title !== undefined) {
      section.title =
        String(title).trim() || "Most Popular";
    }

    // ========================================
    // UPDATE SEE ALL LINK
    // ========================================

    if (seeAllLink !== undefined) {
      section.seeAllLink = String(seeAllLink).trim();
    }

    // ========================================
    // UPDATE VISIBILITY
    // ========================================

    if (isActive !== undefined) {
      section.isActive =
        isActive === true ||
        isActive === "true";
    }

    // ========================================
    // UPDATE IMAGE POSITION
    // ========================================

    if (imagePosition !== undefined) {
      const selectedPosition = String(imagePosition)
        .trim()
        .toLowerCase();

      const allowedPositions = ["top", "bottom"];

      if (!allowedPositions.includes(selectedPosition)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid image position. Allowed values: top, bottom.",
        });
      }

      section.imagePosition = selectedPosition;
    }

    // ========================================
    // UPDATE PRODUCTS
    // ========================================

    if (items !== undefined) {
      if (!Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          message: "Items must be an array.",
        });
      }

      const validItems = [];

      for (let index = 0; index < items.length; index++) {
        const item = items[index];

        if (!item || typeof item !== "object") {
          continue;
        }

        // PRODUCT ID
        const productId =
          item?.product?._id ?? item?.product;

        // VALIDATE OBJECT ID
        if (
          !productId ||
          !mongoose.Types.ObjectId.isValid(productId)
        ) {
          continue;
        }

        // CHECK PRODUCT EXISTS
        const exists = await Product.exists({
          _id: productId,
        });

        if (!exists) continue;

        // ADD PRODUCT
        validItems.push({
          product: productId,
          sortOrder: index,

          badge: [
            "none",
            "hot",
            "popular",
            "trending",
          ].includes(item.badge)
            ? item.badge
            : "hot",
        });
      }

      // ======================================
      // CHECK DUPLICATE PRODUCTS
      // ======================================

      const uniqueIds = new Set(
        validItems.map((item) =>
          String(item.product)
        )
      );

      if (uniqueIds.size !== validItems.length) {
        return res.status(400).json({
          success: false,
          message: "Duplicate products are not allowed.",
        });
      }

      section.items = validItems;
    }

    // ========================================
    // SAVE SECTION
    // ========================================

    await section.save();

    // ========================================
    // POPULATE PRODUCTS
    // ========================================

    await section.populate({
      path: "items.product",
      select:
        "name slug images image thumbnail price discountPrice discountPercentage stock variants isActive brand",
    });

    // ========================================
    // SUCCESS
    // ========================================

    return res.status(200).json({
      success: true,
      message: "Most Popular section updated successfully.",
      data: section,
    });
  } catch (error) {
    console.error(
      "UPDATE MOST POPULAR ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update Most Popular section.",
      error: error.message,
    });
  }
};

// ==========================================
// UPDATE ONE OF 3 BANNERS
// PUT /api/MostPopuler/admin/updateMostPopularBanner/:slot
// FormData: image, link, alt, isActive
// ==========================================

export const updateMostPopularBanner = async (req, res) => {
  try {
    const slot = Number(req.params.slot);

    if (
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Banner slot must be 0, 1 or 2.",
      });
    }

    const section = await getSection();
    const banner = section.banners[slot];

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner slot not found.",
      });
    }

    // ========================================
    // UPDATE IMAGE
    // upload.js already uploads to Cloudinary
    // ========================================

    if (req.file) {
      const newImageUrl = req.file.path;
      const newPublicId = req.file.filename;

      if (!newImageUrl || !newPublicId) {
        return res.status(400).json({
          success: false,
          message: "Uploaded image information is missing.",
        });
      }

      const oldPublicId = banner.imagePublicId;

      banner.image = newImageUrl;
      banner.imagePublicId = newPublicId;

      // DELETE OLD IMAGE
      if (
        oldPublicId &&
        oldPublicId !== newPublicId
      ) {
        await deleteFromCloudinary(oldPublicId);
      }
    }

    // ========================================
    // UPDATE LINK
    // ========================================

    if (req.body.link !== undefined) {
      banner.link = String(req.body.link).trim();
    }

    // ========================================
    // UPDATE ALT
    // ========================================

    if (req.body.alt !== undefined) {
      banner.alt = String(req.body.alt).trim();
    }

    // ========================================
    // UPDATE VISIBILITY
    // ========================================

    if (req.body.isActive !== undefined) {
      banner.isActive =
        req.body.isActive === true ||
        req.body.isActive === "true";
    }

    await section.save();

    return res.status(200).json({
      success: true,
      message: `Banner ${slot + 1} updated successfully.`,
      data: banner,
    });
  } catch (error) {
    console.error(
      "UPDATE MOST POPULAR BANNER ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update banner.",
      error: error.message,
    });
  }
};

// ==========================================
// DELETE BANNER IMAGE
// DELETE /api/MostPopuler/admin/deleteMostPopularBanner/:slot
// ==========================================

export const deleteMostPopularBanner = async (req, res) => {
  try {
    const slot = Number(req.params.slot);

    if (
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > 2
    ) {
      return res.status(400).json({
        success: false,
        message: "Banner slot must be 0, 1 or 2.",
      });
    }

    const section = await getSection();
    const banner = section.banners[slot];

    if (!banner) {
      return res.status(404).json({
        success: false,
        message: "Banner not found.",
      });
    }

    // DELETE CLOUDINARY IMAGE
    await deleteFromCloudinary(banner.imagePublicId);

    // RESET BANNER
    banner.image = "";
    banner.imagePublicId = "";
    banner.link = "";
    banner.isActive = false;

    await section.save();

    return res.status(200).json({
      success: true,
      message: "Banner image deleted successfully.",
      data: banner,
    });
  } catch (error) {
    console.error(
      "DELETE MOST POPULAR BANNER ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to delete banner.",
      error: error.message,
    });
  }
};
