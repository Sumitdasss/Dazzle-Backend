import mongoose from "mongoose";

const reelSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    variantId: { type: mongoose.Schema.Types.ObjectId, default: null },

    productImage: { type: String, default: "" },
    video: { type: String, required: true },
    videoPublicId: { type: String, default: "" },
    thumbnail: { type: String, required: true },

    thumbnailPublicId: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

reelSchema.index({ order: 1 });

export default mongoose.models.Reel || mongoose.model("Reel", reelSchema);