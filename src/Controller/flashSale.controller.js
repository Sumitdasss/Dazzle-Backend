import mongoose from "mongoose";
import FlashSale from "../Model/FlashSale.model.js";
import MainOrder from "../Model/Oder.model.js";
import { HttpError, asyncHandler } from "../Utils/httpError.js";

const FIELDS = ["title", "slug", "startAt", "endAt", "isActive", "items"];

const pick = (body = {}) =>
  Object.fromEntries(
    FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]])
  );

const liveFilter = () => {
  const now = new Date();
  return { isActive: true, startAt: { $lte: now }, endAt: { $gt: now } };
};

// product-এর তথ্য + কত বিক্রি হয়েছে (Popular tab-এর জন্য)
async function withProducts(sale) {
  if (!sale) return null;

  await sale.populate({
    path: "items.product",
    match: { isActive: { $ne: false } },
    select: "-costPrice -variants.costPrice",
  });

  const items = sale.items.filter((i) => i.product);

  const sold = await MainOrder.aggregate([
    { $match: { status: { $nin: ["cancelled", "returned"] } } },
    { $unwind: "$products" },
    { $match: { "products.product": { $in: items.map((i) => i.product._id) } } },
    { $group: { _id: "$products.product", qty: { $sum: "$products.quantity" } } },
  ]);
  const soldMap = new Map(sold.map((s) => [String(s._id), s.qty]));

  return {
    _id: sale._id,
    title: sale.title,
    slug: sale.slug,
    endAt: sale.endAt,
    serverTime: new Date(),
    products: items.map((i) => ({
      ...i.product.toObject(),
      badge: i.badge,
      tag: i.tag,
      sold: soldMap.get(String(i.product._id)) || 0,
    })),
  };
}

// ---------- PUBLIC ----------

export const getActiveFlashSale = asyncHandler(async (req, res) => {
  const sale = await FlashSale.findOne(liveFilter()).sort({ endAt: 1 });
  res.json({ success: true, data: await withProducts(sale) });
});

export const getFlashSaleBySlug = asyncHandler(async (req, res) => {
  const sale = await FlashSale.findOne({ ...liveFilter(), slug: req.params.slug });
  if (!sale) throw new HttpError(404, "This offer is not available");
  res.json({ success: true, data: await withProducts(sale) });
});

// ---------- ADMIN ----------

export const getAllFlashSales = asyncHandler(async (req, res) => {
  const data = await FlashSale.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, data });
});

export const createFlashSale = asyncHandler(async (req, res) => {
  const data = pick(req.body);
  if (!data.title || !data.slug || !data.endAt) {
    throw new HttpError(400, "title, slug and endAt are required");
  }
  if (await FlashSale.exists({ slug: String(data.slug).toLowerCase() })) {
    throw new HttpError(409, "Slug already exists");
  }
  const sale = await FlashSale.create(data);
  res.status(201).json({ success: true, data: sale });
});

export const updateFlashSale = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid ID");
  const sale = await FlashSale.findByIdAndUpdate(
    req.params.id,
    { $set: pick(req.body) },
    { new: true, runValidators: true }
  );
  if (!sale) throw new HttpError(404, "Flash sale not found");
  res.json({ success: true, data: sale });
});

export const deleteFlashSale = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, "Invalid ID");
  const sale = await FlashSale.findByIdAndDelete(req.params.id);
  if (!sale) throw new HttpError(404, "Flash sale not found");
  res.json({ success: true, message: "Flash sale deleted" });
});
