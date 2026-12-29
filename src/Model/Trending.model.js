import mongoose from "mongoose";

export const TABS = ["newest", "bestSeller", "bestValue"];
export const BADGES = ["none", "hot", "topSelling", "highDemand"];

const bannerSchema = new mongoose.Schema({
  image: { type: String, required: true },
  imagePublicId: { type: String, default: "" },
  link: { type: String, trim: true, default: "" },
  alt: { type: String, trim: true, default: "" },

  position: { type: String, enum: ["top", "bottom"], default: "top" },
  isActive: { type: Boolean, default: true },
});

const itemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    tabs: { type: [{ type: String, enum: TABS }], default: ["newest"] },
    badge: { type: String, enum: BADGES, default: "none" },
    isOfficial: { type: Boolean, default: false },
  },
  { _id: false }
);


const trendingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "trending", unique: true },
    title: { type: String, trim: true, default: "Trending Now" },
    seeAllLink: { type: String, trim: true, default: "/trending" },
    isActive: { type: Boolean, default: true },
    banners: { type: [bannerSchema], default: [] },
    items: { type: [itemSchema], default: [] }, 
  },
  { timestamps: true }
);

export default mongoose.models.Trending || mongoose.model("Trending", trendingSchema);