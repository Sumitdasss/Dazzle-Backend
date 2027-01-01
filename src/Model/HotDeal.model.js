
import mongoose from "mongoose";

// ==========================================
// HOT DEAL ITEM SCHEMA
// ==========================================

const hotDealItemSchema = new mongoose.Schema(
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
      enum: [
        "none",
        "high-demand",
        "hot",
        "top-selling",
      ],
      default: "hot",
    },
  },
  {
    _id: true,
  }
);

// ==========================================
// HOT DEAL MAIN SCHEMA
// ==========================================

const hotDealSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "hot-deal-of-the-day",
      unique: true,
      trim: true,
    },

    title: {
      type: String,
      default: "Hot Deal of the Day",
      trim: true,
    },

    seeAllLink: {
      type: String,
      default: "/hot-deals",
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // ======================================
    // SECTION BACKGROUND COLOR
    // ======================================

    backgroundColor: {
      type: String,
      default: "#222222",
      validate: {
        validator: (value) =>
          /^#([0-9A-F]{3}|[0-9A-F]{6})$/i.test(value),
        message: "Background color must be a valid HEX color.",
      },
    },

    // ======================================
    // PRODUCTS
    // ======================================

    items: {
      type: [hotDealItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// MODEL
// ==========================================

const HotDeal =
  mongoose.models.HotDeal ||
  mongoose.model("HotDeal", hotDealSchema);

export default HotDeal;
