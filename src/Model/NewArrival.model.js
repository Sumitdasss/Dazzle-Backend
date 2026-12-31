
import mongoose from "mongoose";

// ==========================================
// CONSTANTS
// ==========================================

export const NEW_ARRIVAL_BADGES = [
  "none",
  "new",
  "hot",
  "exclusive",
];


// ==========================================
// BANNER SCHEMA
// ==========================================

const bannerSchema = new mongoose.Schema({
  image: {
    type: String,
    required: true,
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

  position: {
    type: String,
    enum: ["top", "bottom"],
    default: "top",
  },

  isActive: {
    type: Boolean,
    default: true,
  },

});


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
      enum: NEW_ARRIVAL_BADGES,
      default: "new",
    },

    isOfficial: {
      type: Boolean,
      default: false,
    },
  },
  {
    _id: false,
  }
);


// ==========================================
// NEW ARRIVAL MAIN SCHEMA
// ==========================================

const newArrivalSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "new-arrivals",
      unique: true,
    },

    title: {
      type: String,
      trim: true,
      default: "New Arrivals",
    },

    seeAllLink: {
      type: String,
      trim: true,
      default: "/new-arrivals",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    banners: {
      type: [bannerSchema],
      default: [],
    },

    items: {
      type: [itemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);


// ==========================================
// EXPORT MODEL
// ==========================================

export default mongoose.models.NewArrival ||
  mongoose.model("NewArrival", newArrivalSchema);
