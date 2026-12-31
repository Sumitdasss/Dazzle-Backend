
import mongoose from "mongoose";

// ==========================================
// BANNER SCHEMA
// ==========================================

const bannerSchema = new mongoose.Schema(
  {
    image: {
      type: String,
      default: "",
    },

    imagePublicId: {
      type: String,
      default: "",
    },

    link: {
      type: String,
      default: "",
      trim: true,
    },

    alt: {
      type: String,
      default: "",
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { _id: true }
);

// ==========================================
// PRODUCT ITEM SCHEMA
// ==========================================

const itemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },

    badge: {
      type: String,
      enum: ["none", "hot", "popular", "trending"],
      default: "hot",
    },
  },
  { _id: true }
);

// ==========================================
// MOST POPULAR MAIN SCHEMA
// ==========================================

const mostPopularSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "most-popular",
      unique: true,
    },

    title: {
      type: String,
      default: "Most Popular",
    },

    seeAllLink: {
      type: String,
      default: "/most-popular",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // ======================================
    // IMAGE POSITION
    // Controls all banners relative to products
    // ======================================

    imagePosition: {
      type: String,
      enum: ["top", "bottom"],
      default: "top",
    },

    // ======================================
    // PRODUCTS
    // ======================================

    items: {
      type: [itemSchema],
      default: [],
    },

    // ======================================
    // THREE FIXED BANNERS
    // ======================================

    banners: {
      type: [bannerSchema],

      default: () => [
        { alt: "Most Popular Banner 1" },
        { alt: "Most Popular Banner 2" },
        { alt: "Most Popular Banner 3" },
      ],

      validate: {
        validator: (value) => value.length === 3,
        message:
          "Most Popular section must contain exactly 3 banners.",
      },
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// MODEL
// ==========================================

const MostPopular =
  mongoose.models.MostPopular ||
  mongoose.model("MostPopular", mostPopularSchema);

export default MostPopular;
