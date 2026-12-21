
import mongoose from "mongoose";

// ==========================================
// COLOR SCHEMA
// ==========================================

const colorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      default: "#d1d5db",
    },
  },
  { _id: false }
);

// ==========================================
// IMAGE COLOR MAPPING SCHEMA
// ==========================================

const imageColorSchema = new mongoose.Schema(
  {
    image: {
      type: String,
      required: true,
      trim: true,
    },
    colorName: {
      type: String,
      required: true,
      trim: true,
    },
    colorCode: {
      type: String,
      default: "#d1d5db",
      trim: true,
    },
  },
  { _id: false }
);

// ==========================================
// VARIANT COLOR SCHEMA
// ==========================================

const variantColorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      required: true,
    },
    code: {
      type: String,
      trim: true,
      default: "#d1d5db",
    },
  },
  { _id: false }
);

// ==========================================
// PRODUCT VARIANT SCHEMA
// ==========================================

const variantSchema = new mongoose.Schema(
  {
    color: {
      type: variantColorSchema,
      required: true,
    },

    variantName: {
      type: String,
      trim: true,
      default: "",
    },

    region: {
      type: String,
      trim: true,
      default: "",
    },

    ram: {
      type: String,
      trim: true,
      default: "",
    },

    storage: {
      type: String,
      trim: true,
      default: "",
    },

    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    costPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    price: {
      type: Number,
      default: 0,
      min: 0,
    },

    sku: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: true }
);

// ==========================================
// PRODUCT SCHEMA
// ==========================================

const productSchema = new mongoose.Schema(
  {
    // BASIC INFORMATION

    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    shortDescription: {
      type: String,
      default: "",
    },

    // ======================================
    // CATEGORY INFORMATION
    // ======================================

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MainCategory",
      default: null,
    },

    subCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubCategory",
      default: null,
    },

    childCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChildCategory",
      default: null,
    },

    subChildCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SubChildCategory",
      default: null,
    },

    // Mixed category levels:
    // Store category IDs from different category models.
    // Populate these individually when required.
    additionalCategories: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
        },
      ],
      default: [],
    },

    // ======================================
    // BRAND INFORMATION
    // ======================================

    brand: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Brand",
      default: null,
    },

    brandSlug: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },

    // ======================================
    // PRODUCT GALLERY
    // ======================================

    images: {
      type: [String],
      default: [],
    },

    imagePublicIds: {
      type: [String],
      default: [],
    },

    // ======================================
    // GALLERY IMAGE COLOR ASSIGNMENT
    // ======================================

    imageColors: {
      type: [imageColorSchema],
      default: [],
    },

    // ======================================
    // AVAILABLE PRODUCT COLORS
    // ======================================

    colors: {
      type: [colorSchema],
      default: [],
    },

    // ======================================
    // PRODUCT VARIANTS
    // ======================================

    variants: {
      type: [variantSchema],
      default: [],
    },

    // ======================================
    // PRODUCT PRICING
    // ======================================

    price: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    costPrice: {
      type: Number,
      default: 0,
      min: 0,
    },

    stock: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ======================================
    // PRODUCT SPECIFICATIONS
    // ======================================

    specifications: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },

    // ======================================
    // PRODUCT DESCRIPTION SECTIONS
    // ======================================

    descriptionSections: {
      type: [
        {
          title: {
            type: String,
            trim: true,
            default: "",
          },

          description: {
            type: String,
            default: "",
          },

          image: {
            type: String,
            default: "",
          },

          imagePublicId: {
            type: String,
            default: "",
          },
        },
      ],
      default: [],
    },

    // ======================================
    // PRODUCT STATUS
    // ======================================

    isActive: {
      type: Boolean,
      default: true,
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    isTrending: {
      type: Boolean,
      default: false,
    },

    isBestSeller: {
      type: Boolean,
      default: false,
    },

    // ======================================
    // SEO INFORMATION
    // ======================================

    metaTitle: {
      type: String,
      default: "",
    },

    metaDescription: {
      type: String,
      default: "",
    },

    metaKeywords: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    minimize: false,
  }
);

// ==========================================
// INDEXES
// ==========================================

productSchema.index({ category: 1 });
productSchema.index({ subCategory: 1 });
productSchema.index({ childCategory: 1 });
productSchema.index({ subChildCategory: 1 });
productSchema.index({ brandSlug: 1 });
productSchema.index({ isActive: 1 });
productSchema.index({ isFeatured: 1 });
productSchema.index({ isTrending: 1 });

// ==========================================
// MODEL REGISTRATION
// ==========================================

const Product =
  mongoose.models.Product ||
  mongoose.model("Product", productSchema);

export default Product;
