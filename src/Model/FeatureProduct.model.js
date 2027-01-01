
import mongoose from "mongoose";

// ==========================================
// CONSTANTS
// ==========================================

export const FEATURE_PRODUCT_BADGES = [
  "none",
  "hot",
  "top-selling",
  "high-demand",
];

export const FEATURE_BANNER_POSITIONS = [
  "top",
  "bottom",
];

// ==========================================
// BANNER SCHEMA
// ==========================================

const bannerSchema = new mongoose.Schema(
  {
    image: {
      type: String,
      required: true,
      trim: true,
    },

    imagePublicId: {
      type: String,
      default: "",
    },

    link: {
      type: String,
      trim: true,
      default: "",
    },

    alt: {
      type: String,
      trim: true,
      default: "",
    },

    // Product section-এর উপরে অথবা নিচে
    position: {
      type: String,
      enum: FEATURE_BANNER_POSITIONS,
      default: "bottom",
    },

    // একই Position-এর মধ্যে Banner order
    sortOrder: {
      type: Number,
      default: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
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

    badge: {
      type: String,
      enum: FEATURE_PRODUCT_BADGES,
      default: "hot",
    },

    isOfficial: {
      type: Boolean,
      default: false,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    _id: true,
  }
);

// ==========================================
// FEATURE PRODUCT MAIN SCHEMA
// ==========================================

const featureProductSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "feature-products",
      unique: true,
      index: true,
    },

    title: {
      type: String,
      trim: true,
      default: "Feature Products",
    },

    seeAllLink: {
      type: String,
      trim: true,
      default: "/feature-products",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // ======================================
    // BACKGROUND SETTINGS
    // ======================================

    backgroundMode: {
      type: String,
      enum: ["none", "color", "image"],
      default: "none",
    },

    backgroundColor: {
      type: String,
      default: "",
      trim: true,
    },

    backgroundImage: {
      type: String,
      default: "",
    },

    backgroundImagePublicId: {
      type: String,
      default: "",
    },

    // ======================================
    // PRODUCTS
    // ======================================

    items: {
      type: [itemSchema],
      default: [],
    },

    // ======================================
    // MAXIMUM 2 BANNERS
    // ======================================

    banners: {
      type: [bannerSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= 2,
        message: "Maximum 2 Feature Product banners are allowed.",
      },
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// EXPORT MODEL
// ==========================================

const FeatureProduct =
  mongoose.models.FeatureProduct ||
  mongoose.model(
    "FeatureProduct",
    featureProductSchema
  );

export default FeatureProduct;
