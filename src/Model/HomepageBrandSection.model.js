
import mongoose from "mongoose";

const { Schema } = mongoose;

// ==========================================
// BANNER SCHEMA
// ==========================================

const bannerSchema = new Schema(
  {
    image: {
      type: String,
      required: true,
      trim: true,
    },

    imagePublicId: {
      type: String,
      required: true,
      trim: true,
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

    placement: {
      type: String,
      enum: ["top", "bottom"],
      default: "top",
    },

    sortOrder: {
      type: Number,
      default: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// ==========================================
// BRAND SECTION SCHEMA
// ==========================================

const brandSectionSchema = new Schema(
  {
    brand: {
      type: Schema.Types.ObjectId,
      ref: "Brand",
      required: true,
    },

    products: [
      {
        type: Schema.Types.ObjectId,
        ref: "Product",
      },
    ],

    sortOrder: {
      type: Number,
      default: 0,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// ==========================================
// MAIN HOMEPAGE SCHEMA
// ==========================================

const homepageBrandSectionSchema = new Schema(
  {
    key: {
      type: String,
      default: "homepage-brand-section",
      unique: true,
      immutable: true,
    },

    title: {
      type: String,
      default: "Shop by Brand",
      trim: true,
    },

    seeAllLink: {
      type: String,
      default: "/brands",
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Maximum 2 banners
    banners: {
      type: [bannerSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= 2,
        message: "Maximum 2 banners are allowed.",
      },
    },

    // Multiple brands with selected products
    brandSections: {
      type: [brandSectionSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    minimize: false,
  }
);

homepageBrandSectionSchema.set("toJSON", {
  virtuals: true,
  versionKey: false,
});

homepageBrandSectionSchema.set("toObject", {
  virtuals: true,
  versionKey: false,
});

const HomepageBrandSection =
  mongoose.models.HomepageBrandSection ||
  mongoose.model(
    "HomepageBrandSection",
    homepageBrandSectionSchema
  );

export default HomepageBrandSection;
