import mongoose from "mongoose";

const { Schema } = mongoose;

/* =========================================
   BRAND IMAGE SCHEMA
========================================= */

const brandImageSchema = new Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    public_id: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

/* =========================================
   BRAND BANNER SCHEMA
========================================= */

const brandBannerSchema = new Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },

    public_id: {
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

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { _id: false }
);

/* =========================================
   BRAND SCHEMA
========================================= */

const brandSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    brandImage: {
      type: brandImageSchema,
      required: true,
    },

    // NEW: Multiple Brand Banners
    banners: {
      type: [brandBannerSchema],
      default: [],
    },

    mainCategory: {
      type: Schema.Types.ObjectId,
      ref: "MainCategory",
      required: true,
      index: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

brandSchema.index(
  { mainCategory: 1, slug: 1 },
  { unique: true }
);

const virtualOptions = {
  virtuals: true,
  versionKey: false,
};

brandSchema.set("toJSON", virtualOptions);
brandSchema.set("toObject", virtualOptions);

const Brand =
  mongoose.models.Brand ||
  mongoose.model("Brand", brandSchema);

export default Brand;