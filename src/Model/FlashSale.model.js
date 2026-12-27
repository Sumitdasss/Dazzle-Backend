import mongoose from "mongoose";

const flashSaleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },

    // URL: /offer/limited-time-offer
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },

    startAt: { type: Date, default: Date.now },
    endAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true },

    items: [
      {
        _id: false,
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },
        badge: { type: String, default: "", trim: true }, // Hot Product
        tag: { type: String, default: "", trim: true }, // Few Left Only!
      },
    ],
  },
  { timestamps: true }
);

flashSaleSchema.index({ isActive: 1, endAt: 1 });

export default mongoose.models.FlashSale ||
  mongoose.model("FlashSale", flashSaleSchema);
