
import mongoose from "mongoose";

const { Schema } = mongoose;

/* =========================================
   COMMON BANNER IMAGE SCHEMA
========================================= */

const bannerImageSchema = new Schema(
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
  {
    _id: false,
  }
);

/* =========================================
   COMMON CATEGORY IMAGE FIELDS
========================================= */

const categoryImageFields = {
  image: {
    type: String,
    default: "",
    trim: true,
  },

  bannerImages: {
    type: [bannerImageSchema],
    default: [],

    validate: {
      validator: function (images) {
        return images.length <= 5;
      },
      message: "Maximum 5 banner images allowed",
    },
  },
};

/* =========================================
   MAIN CATEGORY SCHEMA
========================================= */

const mainCategorySchema = new Schema(
  {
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
      trim: true,
    },

    ...categoryImageFields,

    isActive: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },

    subCategoryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

/* =========================================
   SUB CATEGORY SCHEMA
========================================= */

const subCategorySchema = new Schema(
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

    description: {
      type: String,
      default: "",
      trim: true,
    },

    ...categoryImageFields,

    mainCategory: {
      type: Schema.Types.ObjectId,
      ref: "MainCategory",
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },

    childCategoryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

subCategorySchema.index(
  { mainCategory: 1, slug: 1 },
  { unique: true }
);

/* =========================================
   CHILD CATEGORY SCHEMA
========================================= */

const childCategorySchema = new Schema(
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

    description: {
      type: String,
      default: "",
      trim: true,
    },

    ...categoryImageFields,

    subCategory: {
      type: Schema.Types.ObjectId,
      ref: "SubCategory",
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
    },

    subChildCategoryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

childCategorySchema.index(
  { subCategory: 1, slug: 1 },
  { unique: true }
);

/* =========================================
   SUB CHILD CATEGORY SCHEMA
========================================= */

const subChildCategorySchema = new Schema(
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

    description: {
      type: String,
      default: "",
      trim: true,
    },

    ...categoryImageFields,

    childCategory: {
      type: Schema.Types.ObjectId,
      ref: "ChildCategory",
      required: true,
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

subChildCategorySchema.index(
  { childCategory: 1, slug: 1 },
  { unique: true }
);

/* =========================================
   VIRTUAL POPULATE
========================================= */

// Main -> Sub Categories
// Main -> Sub Categories
mainCategorySchema.virtual("subCategories", {
  ref: "SubCategory",
  localField: "_id",
  foreignField: "mainCategory",
});

// Main -> Brands
mainCategorySchema.virtual("brands", {
  ref: "Brand",
  localField: "_id",
  foreignField: "mainCategory",
});

// Sub -> Child Categories
subCategorySchema.virtual("childCategories", {
  ref: "ChildCategory",
  localField: "_id",
  foreignField: "subCategory",
});

// Child -> Sub Child Categories
childCategorySchema.virtual("subChildCategories", {
  ref: "SubChildCategory",
  localField: "_id",
  foreignField: "childCategory",
});

/* =========================================
   JSON / OBJECT VIRTUAL SETTINGS
========================================= */

const virtualOptions = {
  virtuals: true,
  versionKey: false,
};

mainCategorySchema.set("toJSON", virtualOptions);
mainCategorySchema.set("toObject", virtualOptions);

subCategorySchema.set("toJSON", virtualOptions);
subCategorySchema.set("toObject", virtualOptions);

childCategorySchema.set("toJSON", virtualOptions);
childCategorySchema.set("toObject", virtualOptions);

subChildCategorySchema.set("toJSON", virtualOptions);
subChildCategorySchema.set("toObject", virtualOptions);

/* =========================================
   MODELS
========================================= */

const MainCategory =
  mongoose.models.MainCategory ||
  mongoose.model("MainCategory", mainCategorySchema);

const SubCategory =
  mongoose.models.SubCategory ||
  mongoose.model("SubCategory", subCategorySchema);

const ChildCategory =
  mongoose.models.ChildCategory ||
  mongoose.model("ChildCategory", childCategorySchema);

const SubChildCategory =
  mongoose.models.SubChildCategory ||
  mongoose.model("SubChildCategory", subChildCategorySchema);

/* =========================================
   EXPORTS
========================================= */

export {
  MainCategory,
  SubCategory,
  ChildCategory,
  SubChildCategory,
};

export default MainCategory;
