import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import Trending, { TABS, BADGES } from "../Model/Trending.model.js";
import Product from "../Model/Product.model.js"; // আপনার ফাইলের নাম অনুযায়ী বদলান

// costPrice ইচ্ছা করেই বাদ, যাতে বাইরে না যায়
const PRODUCT_FIELDS =
  "name slug images price discountPrice stock variants.price variants.stock isActive";

const fail = (status, message) => Object.assign(new Error(message), { status });

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(err);
    const status = err.status || (err.name === "ValidationError" ? 400 : 500);
    res.status(status).json({
      success: false,
      message: status === 500 ? "Server error" : err.message,
    });
  }
};

const getSection = () =>
  Trending.findOneAndUpdate(
    { key: "trending" },
    { $setOnInsert: { key: "trending" } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

// ধরা হয়েছে: discountPrice থাকলে ওটাই বিক্রয়মূল্য, price হলো কাটা দাম
const toCard = (p) => {
  const variants = p.variants || [];
  const variantPrices = variants.map((v) => v.price).filter((n) => n > 0);
  const base = p.price > 0 ? p.price : variantPrices.length ? Math.min(...variantPrices) : 0;
  const hasDiscount = p.discountPrice > 0 && p.discountPrice < base;
  const price = hasDiscount ? p.discountPrice : base;
  const stock = variants.length
    ? variants.reduce((sum, v) => sum + (v.stock || 0), 0)
    : p.stock || 0;

  return {
    _id: p._id,
    name: p.name,
    slug: p.slug,
    image: p.images?.[0] || "",
    price,
    oldPrice: hasDiscount ? base : 0,
    discountPercent: hasDiscount ? Math.round(((base - price) / base) * 100) : 0,
    inStock: stock > 0,
  };
};

const buildResponse = async (section, { publicOnly }) => {
  await section.populate({ path: "items.product", select: PRODUCT_FIELDS });
  const data = section.toObject();

  data.items = data.items
    .filter((i) => i.product && (!publicOnly || i.product.isActive))
    .map((i) => ({ ...i, product: toCard(i.product) }));

  if (publicOnly) data.banners = data.banners.filter((b) => b.isActive);
  return data;
};

const uploadImage = (file) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: "trending-banners" }, (err, result) =>
        err ? reject(err) : resolve(result)
      )
      .end(file.buffer);
  });

const removeImage = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error("Cloudinary delete failed:", err.message);
  }
};

// শুধু নিজের সাইটের পাথ বা http(s) লিংক
const cleanLink = (value = "") => {
  const link = String(value).trim();
  if (link && !/^(\/(?!\/)|https?:\/\/)/i.test(link)) {
    throw fail(400, "Link must start with / or http(s)://");
  }
  return link;
};

// ---------- PUBLIC ----------
export const getPublicTrending = handle(async (req, res) => {
  const section = await getSection();
  const data = await buildResponse(section, { publicOnly: true });
  if (!data.isActive) data.items = [];
  res.json({ success: true, data });
});

// ---------- ADMIN ----------
export const getAdminTrending = handle(async (req, res) => {
  const data = await buildResponse(await getSection(), { publicOnly: false });
  res.json({ success: true, data });
});



export const searchProducts = handle(async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().slice(0, 80);

    if (!q) {
      return res.json({
        success: true,
        data: [],
      });
    }

    // Escape special regex characters
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");

    const filter = {
      isActive: true,
      $or: [
        { name: regex },
        { slug: regex },
        { sku: regex },
        { "variants.sku": regex },
      ],
    };

    const products = await Product.find(filter)
      .select(
        "name slug images price discountPrice stock sku variants.price variants.stock variants.sku isActive"
      )
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const data = products.map((product) => toCard(product));

    return res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("SEARCH PRODUCTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Product search failed.",
    });
  }
});



export const updateTrending = handle(async (req, res) => {
  const { title, seeAllLink, isActive, items } = req.body;
  const section = await getSection();
  const previousIds = section.items.map((i) => String(i.product));

  if (title !== undefined) section.title = title;
  if (seeAllLink !== undefined) section.seeAllLink = cleanLink(seeAllLink);
  if (isActive !== undefined) section.isActive = Boolean(isActive);

  if (items !== undefined) {
    if (!Array.isArray(items)) throw fail(400, "items must be an array");
    const seen = new Set();
    section.items = items
      .filter((i) => {
        const id = String(i?.product);
        if (!mongoose.isValidObjectId(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      .map((i) => ({
        product: i.product,
        tabs: (i.tabs || []).filter((t) => TABS.includes(t)),
        badge: BADGES.includes(i.badge) ? i.badge : "none",
        isOfficial: Boolean(i.isOfficial),
      }));
  }

  await section.save();

  // Product.isTrending ফ্ল্যাগও সিঙ্ক রাখা
  if (items !== undefined) {
    const currentIds = section.items.map((i) => String(i.product));
    const removed = previousIds.filter((id) => !currentIds.includes(id));
    await Promise.all([
      Product.updateMany({ _id: { $in: removed } }, { isTrending: false }),
      Product.updateMany({ _id: { $in: currentIds } }, { isTrending: true }),
    ]);
  }

  const data = await buildResponse(section, { publicOnly: false });
  res.json({ success: true, message: "Trending updated", data });
});

export const addBanner = handle(async (req, res) => {
  if (!req.file) throw fail(400, "Banner image is required");
  const link = cleanLink(req.body.link);
  const section = await getSection();
  const uploaded = await uploadImage(req.file);

  section.banners.push({
    image: uploaded.secure_url,
    imagePublicId: uploaded.public_id,
    link,
    alt: req.body.alt || "",
    position: req.body.position || "top",
  });

  try {
    await section.save();
  } catch (err) {
    await removeImage(uploaded.public_id);
    throw err;
  }
  res.status(201).json({ success: true, data: section.banners });
});

export const updateBanner = handle(async (req, res) => {
  const section = await getSection();
  const banner = section.banners.id(req.params.bannerId);
  if (!banner) throw fail(404, "Banner not found");

  const { link, alt, position, isActive } = req.body || {};
  if (link !== undefined) banner.link = cleanLink(link);
  if (alt !== undefined) banner.alt = alt;
  if (position !== undefined) banner.position = position;
  if (isActive !== undefined) banner.isActive = String(isActive) === "true";

  let oldPublicId = "";
  let newPublicId = "";
  if (req.file) {
    const uploaded = await uploadImage(req.file);
    oldPublicId = banner.imagePublicId;
    newPublicId = uploaded.public_id;
    banner.image = uploaded.secure_url;
    banner.imagePublicId = newPublicId;
  }

  try {
    await section.save();
  } catch (err) {
    await removeImage(newPublicId);
    throw err;
  }
  await removeImage(oldPublicId);
  res.json({ success: true, data: section.banners });
});

export const reorderBanners = handle(async (req, res) => {
  const ids = req.body.ids;
  const section = await getSection();
  const valid =
    Array.isArray(ids) &&
    ids.length === section.banners.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => section.banners.id(id));
  if (!valid) throw fail(400, "Invalid banner order");

  section.banners = ids.map((id) => section.banners.id(id).toObject());
  await section.save();
  res.json({ success: true, data: section.banners });
});

export const deleteBanner = handle(async (req, res) => {
  const section = await getSection();
  const banner = section.banners.id(req.params.bannerId);
  if (!banner) throw fail(404, "Banner not found");

  const publicId = banner.imagePublicId;
  banner.deleteOne();
  await section.save();
  await removeImage(publicId);
  res.json({ success: true, data: section.banners });
});