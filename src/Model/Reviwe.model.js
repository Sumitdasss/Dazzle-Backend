
import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },

    productSlug: {
      type: String,
      trim: true,
      default: "",
    },

    productName: {
      type: String,
      trim: true,
      default: "",
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    userName: {
      type: String,
      trim: true,
      default: "",
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer",
      },
    },

    review: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },

    comment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 3000,
    },

    images: [
      {
        url: {
          type: String,
          required: true,
        },

        publicId: {
          type: String,
          default: "",
        },
      },
    ],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Product-wise review query optimization
reviewSchema.index({ productId: 1, createdAt: -1 });

// Review Model
const Review =
  mongoose.models.Review ||
  mongoose.model("Review", reviewSchema);

export default Review;
