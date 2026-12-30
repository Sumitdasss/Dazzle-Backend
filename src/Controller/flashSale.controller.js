
import mongoose from "mongoose";
import FlashSale from "../Model/FlashSale.model.js";
import Product from "../Model/Product.model.js";
import MainOrder from "../Model/Oder.model.js";
import { HttpError, asyncHandler } from "../Utils/httpError.js";

const FIELDS = ["title", "slug", "startAt", "endAt", "isActive", "items"];

const PRODUCT_SELECT =
  "name title slug images image thumbnail price discountPrice stock isActive";

const pick = (body = {}) =>
  Object.fromEntries(
    FIELDS.filter((field) => body[field] !== undefined).map((field) => [
      field,
      body[field],
    ])
  );

const liveFilter = () => {
  const now = new Date();

  return {
    isActive: true,
    startAt: { $lte: now },
    endAt: { $gt: now },
  };
};

// ==========================================
// ADMIN PRODUCT POPULATE
// ==========================================

const populateAdminSale = async (sale) => {
  if (!sale) return null;

  await sale.populate({
    path: "items.product",
    select: PRODUCT_SELECT,
  });

  return sale;
};

// ==========================================
// PUBLIC PRODUCT DATA
// ==========================================

async function withProducts(sale) {
  if (!sale) return null;

  await sale.populate({
    path: "items.product",
    match: { isActive: { $ne: false } },
    select: "-costPrice -variants.costPrice",
  });

  const items = sale.items.filter((item) => item.product);

  const productIds = items.map((item) => item.product._id);

  const sold = productIds.length
    ? await MainOrder.aggregate([
        {
          $match: {
            status: { $nin: ["cancelled", "returned"] },
          },
        },
        { $unwind: "$products" },
        {
          $match: {
            "products.product": { $in: productIds },
          },
        },
        {
          $group: {
            _id: "$products.product",
            qty: { $sum: "$products.quantity" },
          },
        },
      ])
    : [];

  const soldMap = new Map(
    sold.map((item) => [String(item._id), item.qty])
  );

  return {
    _id: sale._id,
    title: sale.title,
    slug: sale.slug,
    startAt: sale.startAt,
    endAt: sale.endAt,
    isActive: sale.isActive,
    serverTime: new Date(),

    products: items.map((item) => ({
      ...item.product.toObject(),
      badge: item.badge || "",
      tag: item.tag || "",
      sold: soldMap.get(String(item.product._id)) || 0,
    })),
  };
}

// ==========================================
// PUBLIC API
// ==========================================

export const getActiveFlashSale = asyncHandler(async (req, res) => {
  const sale = await FlashSale.findOne(liveFilter()).sort({
    endAt: 1,
  });

  res.json({
    success: true,
    data: await withProducts(sale),
  });
});

export const getFlashSaleBySlug = asyncHandler(async (req, res) => {
  const sale = await FlashSale.findOne({
    ...liveFilter(),
    slug: req.params.slug,
  });

  if (!sale) {
    throw new HttpError(404, "This offer is not available");
  }

  res.json({
    success: true,
    data: await withProducts(sale),
  });
});

// ==========================================
// ADMIN: GET ALL FLASH SALES
// ==========================================

export const getAllFlashSales = asyncHandler(async (req, res) => {
  const sales = await FlashSale.find()
    .sort({ createdAt: -1 })
    .populate({
      path: "items.product",
      model: "Product",
      select: "name slug images price discountPrice stock isActive variants",
    })
    .lean();

  res.json({
    success: true,
    data: sales,
  });
});

// ==========================================
// ADMIN: CREATE FLASH SALE
// ==========================================

export const createFlashSale = asyncHandler(async (req, res) => {
  const data = pick(req.body);

  if (!data.title || !data.slug || !data.endAt) {
    throw new HttpError(
      400,
      "title, slug and endAt are required"
    );
  }

  const slug = String(data.slug).trim().toLowerCase();

  if (await FlashSale.exists({ slug })) {
    throw new HttpError(409, "Slug already exists");
  }

  data.slug = slug;

  const sale = await FlashSale.create(data);

  await populateAdminSale(sale);

  res.status(201).json({
    success: true,
    data: sale,
  });
});

// ==========================================
// ADMIN: UPDATE FLASH SALE
// ==========================================

export const updateFlashSale = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(400, "Invalid ID");
  }

  const data = pick(req.body);

  if (data.slug) {
    data.slug = String(data.slug).trim().toLowerCase();

    const existing = await FlashSale.findOne({
      slug: data.slug,
      _id: { $ne: id },
    });

    if (existing) {
      throw new HttpError(409, "Slug already exists");
    }
  }

  const sale = await FlashSale.findByIdAndUpdate(
    id,
    { $set: data },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!sale) {
    throw new HttpError(404, "Flash sale not found");
  }

  await populateAdminSale(sale);

  res.json({
    success: true,
    data: sale,
  });
});

// ==========================================
// ADMIN: DELETE FLASH SALE
// ==========================================

export const deleteFlashSale = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    throw new HttpError(400, "Invalid ID");
  }

  const sale = await FlashSale.findByIdAndDelete(id);

  if (!sale) {
    throw new HttpError(404, "Flash sale not found");
  }

  res.json({
    success: true,
    message: "Flash sale deleted",
  });
});


// ==========================================
// ADMIN: GET PRODUCT BY ID
// ==========================================

export const getFlashSaleProductById = asyncHandler(
  async (req, res) => {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      throw new HttpError(400, "Invalid product ID");
    }

    const product = await Product.findById(id).select(
      PRODUCT_SELECT
    );

    if (!product) {
      throw new HttpError(404, "Product not found");
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  }
);
