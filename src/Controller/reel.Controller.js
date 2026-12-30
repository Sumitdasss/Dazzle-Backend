import mongoose from "mongoose";
import cloudinary from "../Config/cloudinary.js";
import Reel from "../Model/reel.model.js";
import Product from "../Model/Product.model.js"; 
import {
  searchProducts as smartSearchProducts,
} from "../Controller/searchHandeler.js";

const PRODUCT_FIELDS =
  "name slug images imageColors price discountPrice stock isActive " +
  "variants._id variants.color variants.variantName variants.region " +
  "variants.ram variants.storage variants.price variants.stock variants.sku";

const fail = (status, message) => Object.assign(new Error(message), { status });

// error হলে middleware যে ফাইলগুলো Cloudinary-তে তুলেছে সেগুলো মুছে দেয়
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    console.error(err);
    if (!req.saved) {
      await Promise.all(
        Object.values(req.files || {})
          .flat()
          .map((f) =>
            remove(f.filename, f.fieldname === "video" ? "video" : "image")
          )
      );
    }
    const status = err.status || (err.name === "ValidationError" ? 400 : 500);
    res.status(status).json({
      success: false,
      message: status === 500 ? "Server error" : err.message,
    });
  }
};

const variantLabel = (v) =>
  [v.variantName, v.color?.name, v.ram, v.storage, v.region]
    .filter(Boolean)
    .join(" / ");

// ভ্যারিয়েন্টের কালারের সাথে মেলে এমন ছবি
const colorImage = (p, v) =>
  p.imageColors?.find(
    (c) => c.colorName?.toLowerCase() === v?.color?.name?.toLowerCase()
  )?.image;

const toCard = (p, variantId = null, productImage = "") => {
  const variants = p.variants || [];
  const variant = variantId
    ? variants.find((v) => String(v._id) === String(variantId))
    : null;

  const prices = variants.map((v) => v.price).filter((n) => n > 0);
  const base = p.price > 0 ? p.price : prices.length ? Math.min(...prices) : 0;
  const hasDiscount = p.discountPrice > 0 && p.discountPrice < base;
  let price = hasDiscount ? p.discountPrice : base;
  let oldPrice = hasDiscount ? base : 0;

  // ভ্যারিয়েন্টের আলাদা দাম থাকলে সেটা; ভুল ছাড় যেন না দেখায়
  if (variant?.price > 0 && variant.price !== base) {
    oldPrice = variant.price === p.discountPrice ? base : 0;
    price = variant.price;
  }

  const stock = variant
    ? variant.stock || 0
    : variants.length
      ? variants.reduce((sum, v) => sum + (v.stock || 0), 0)
      : p.stock || 0;

  return {
    _id: p._id,
    variantId: variant?._id || null,
    variantLabel: variant ? variantLabel(variant) : "",
    name: p.name,
    slug: p.slug,
    image:
      (p.images?.includes(productImage) && productImage) ||
      colorImage(p, variant) ||
      p.images?.[0] ||
      "",
    price,
    oldPrice,
    inStock: stock > 0,
  };
};

const toReel = (r) => ({
  ...r,
  product: r.product ? toCard(r.product, r.variantId, r.productImage) : null,
});

// অ্যাডমিনে সিলেক্ট করার জন্য ছবি ও ভ্যারিয়েন্টের তালিকাসহ
const toOption = (p) => ({
  ...toCard(p),
  images: p.images || [],
  variants: (p.variants || []).map((v) => ({
    _id: v._id,
    label: variantLabel(v),
    price: toCard(p, v._id).price,
    stock: v.stock || 0,
    image: colorImage(p, v) || "",
  })),
});

const listReels = (filter = {}) =>
  Reel.find(filter)
    .sort({ order: 1, createdAt: 1 })
    .populate("product", PRODUCT_FIELDS)
    .lean();

const remove = async (publicId, type) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: type });
  } catch (err) {
    console.error("Cloudinary delete failed:", err.message);
  }
};

// ভিডিওর ১ সেকেন্ডের ফ্রেম থেকে thumbnail
const videoPoster = (publicId) =>
  cloudinary.url(publicId, {
    resource_type: "video",
    format: "jpg",
    start_offset: "1",
    secure: true,
  });

// প্রোডাক্ট, ভ্যারিয়েন্ট আর ছবি একে অপরের সাথে মেলে কিনা যাচাই
const checkSelection = async (productId, variantId, productImage) => {
  const product = mongoose.isValidObjectId(productId)
    ? await Product.findById(productId).select(PRODUCT_FIELDS).lean()
    : null;
  if (!product) throw fail(400, "Valid product select করুন");

  if (variantId && !product.variants?.some((v) => String(v._id) === variantId)) {
    throw fail(400, "এই ভ্যারিয়েন্টটি প্রোডাক্টে নেই");
  }
  if (productImage && !product.images?.includes(productImage)) {
    throw fail(400, "এই ছবিটি প্রোডাক্টে নেই");
  }
};

const findReel = async (id) => {
  const reel = mongoose.isValidObjectId(id) ? await Reel.findById(id) : null;
  if (!reel) throw fail(404, "Reel not found");
  return reel;
};

// ---------- PUBLIC ----------
export const getPublicReels = handle(async (req, res) => {
  const reels = await listReels({ isActive: true });
  const data = reels.filter((r) => r.product?.isActive).map(toReel);
  res.json({ success: true, data });
});

// ---------- ADMIN ----------
export const getAdminReels = handle(async (req, res) => {
  res.json({ success: true, data: (await listReels()).map(toReel) });
});



export const searchReelProducts = async (req, res) => {
  try {
    // ==========================================
    // STEP 1: Existing Smart Search ব্যবহার
    // ==========================================

    let searchStatus = 200;
    let searchResponse = null;

    const mockRes = {
      status(code) {
        searchStatus = code;
        return this;
      },

      set() {
        return this;
      },

      json(data) {
        searchResponse = data;
        return this;
      },
    };

    await smartSearchProducts(req, mockRes);

    if (searchStatus >= 400) {
      return res.status(searchStatus).json(searchResponse);
    }

    const smartProducts = searchResponse?.products || [];

    if (!smartProducts.length) {
      return res.json({
        success: true,
        data: [],
        query: searchResponse?.query || "",
        count: 0,
        total: 0,
        didYouMean: searchResponse?.didYouMean || null,
      });
    }

    // ==========================================
    // STEP 2: Smart Search-এর Product IDs
    // ==========================================

    const ids = smartProducts.map((p) => p._id);

    // ==========================================
    // STEP 3: Full Product Information
    // ==========================================

    const fullProducts = await Product.find({
      _id: { $in: ids },
      isActive: { $ne: false },
    })
      .select(PRODUCT_FIELDS)
      .lean();

    // ==========================================
    // STEP 4: Preserve Smart Search Ranking
    // ==========================================

    const productMap = new Map(
      fullProducts.map((p) => [String(p._id), p])
    );

    const data = ids
      .map((id) => productMap.get(String(id)))
      .filter(Boolean)
      .map((product) => toOption(product));

    // ==========================================
    // STEP 5: Final Response
    // ==========================================

    return res.json({
      success: true,
      data,
      query: searchResponse.query,
      count: data.length,
      total: searchResponse.total,
      didYouMean: searchResponse.didYouMean || null,
      matchedCategories: searchResponse.matchedCategories || [],
    });

  } catch (error) {
    console.error("REEL SMART SEARCH ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Reel product search failed",
    });
  }
};



export const addReel = handle(async (req, res) => {
  const videoFile = req.files?.video?.[0];
  const thumbFile = req.files?.thumbnail?.[0];
  if (!videoFile) throw fail(400, "Video is required");
  const { product, variantId, productImage } = req.body;
  await checkSelection(product, variantId, productImage);

  // middleware আগেই আপলোড করেছে: path = URL, filename = public_id
  const last = await Reel.findOne().sort({ order: -1 }).select("order").lean();
  await Reel.create({
    product,
    variantId: variantId || null,
    productImage: productImage || "",
    video: videoFile.path,
    videoPublicId: videoFile.filename,
    thumbnail: thumbFile?.path || videoPoster(videoFile.filename),
    thumbnailPublicId: thumbFile?.filename || "",
    order: last ? last.order + 1 : 0,
  });
  req.saved = true;

  res.status(201).json({ success: true, data: (await listReels()).map(toReel) });
});

export const updateReel = handle(async (req, res) => {
  const reel = await findReel(req.params.id);
  const { product, variantId, productImage, isActive } = req.body || {};
  const videoFile = req.files?.video?.[0];
  const thumbFile = req.files?.thumbnail?.[0];

  if (
    product !== undefined ||
    variantId !== undefined ||
    productImage !== undefined
  ) {
    const nextProduct = product ?? String(reel.product);
    const changed = nextProduct !== String(reel.product);
    // প্রোডাক্ট বদলালে আগের ভ্যারিয়েন্ট/ছবি আর খাটবে না
    const nextVariant =
      variantId ?? (changed ? "" : String(reel.variantId || ""));
    const nextImage = productImage ?? (changed ? "" : reel.productImage);

    await checkSelection(nextProduct, nextVariant, nextImage);
    reel.product = nextProduct;
    reel.variantId = nextVariant || null;
    reel.productImage = nextImage;
  }
  if (isActive !== undefined) reel.isActive = String(isActive) === "true";

  const oldVideoId = reel.videoPublicId;
  const oldThumbId = reel.thumbnailPublicId;
  if (videoFile) {
    reel.video = videoFile.path;
    reel.videoPublicId = videoFile.filename;
    if (!oldThumbId) reel.thumbnail = videoPoster(videoFile.filename);
  }
  if (thumbFile) {
    reel.thumbnail = thumbFile.path;
    reel.thumbnailPublicId = thumbFile.filename;
  }
  await reel.save();
  req.saved = true;

  if (videoFile) await remove(oldVideoId, "video");
  if (thumbFile) await remove(oldThumbId, "image");
  res.json({ success: true, data: (await listReels()).map(toReel) });
});

export const reorderReels = handle(async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || !ids.every((id) => mongoose.isValidObjectId(id))) {
    throw fail(400, "Invalid order");
  }

  await Reel.bulkWrite(
    ids.map((id, order) => ({
      updateOne: { filter: { _id: id }, update: { order } },
    }))
  );
  res.json({ success: true, data: (await listReels()).map(toReel) });
});

export const deleteReel = handle(async (req, res) => {
  const reel = await findReel(req.params.id);
  await reel.deleteOne();
  await remove(reel.videoPublicId, "video");
  await remove(reel.thumbnailPublicId, "image");
  res.json({ success: true, data: (await listReels()).map(toReel) });
});