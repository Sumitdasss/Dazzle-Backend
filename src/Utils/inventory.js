import mongoose from "mongoose";
// ⚠️ আপনার Product মডেলের path ও ফিল্ডের নাম মিলিয়ে নিন
import Product from "../Model/Product.model.js";
import MainOrder from "../Model/Oder.model.js";
import { HttpError } from "./httpError.js";

const same = (a, b) =>
  String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

// store.js-এর toCartItem যেভাবে দাম ধরে, ঠিক সেভাবে
const sellingPrice = (product, variant) => {
  if (Number(variant?.price) > 0) return Number(variant.price);
  const price = Number(product.price) || 0;
  const discount = Number(product.discountPrice) || 0;
  return discount > 0 && discount < price ? discount : price;
};

// আগে _id, তারপর SKU, শেষে color/ram/storage দিয়ে ভেরিয়েন্ট খোঁজা
const findVariant = (variants, line) => {
  if (line.variantId) {
    return variants.find((v) => String(v._id) === String(line.variantId));
  }
  if (line.sku) {
    const bySku = variants.filter((v) => same(v.sku, line.sku));
    if (bySku.length === 1) return bySku[0];
  }
  const matches = variants.filter(
    (v) =>
      (!line.color || same(v.color?.name, line.color)) &&
      ["ram", "storage", "variantName", "region"].every(
        (key) => !line[key] || same(v[key], line[key])
      )
  );
  return matches.length === 1 ? matches[0] : null;
};

// দাম সবসময় ডাটাবেস থেকে নেওয়া হয়, ফ্রন্টএন্ডের দাম বিশ্বাস করা হয় না
export const buildOrderItems = async (cartItems, session) => {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new HttpError(400, "Cart is empty");
  }

  const items = [];

  for (const line of cartItems) {
    const quantity = Number(line?.quantity);

    if (!mongoose.isValidObjectId(line?.productId)) {
      throw new HttpError(400, "Invalid product in cart");
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new HttpError(400, "Invalid quantity");
    }

    const product = await Product.findById(line.productId).session(session).lean();
    if (!product || product.isActive === false) {
      throw new HttpError(404, "A product in your cart is no longer available");
    }

    const hasVariants = product.variants?.length > 0;
    const variant = hasVariants ? findVariant(product.variants, line) : null;

    // কার্টের রঙ আর ভেরিয়েন্টের রঙ না মিললে ভুল পণ্য যাওয়ার আগেই থামানো
    if (
      hasVariants &&
      (!variant || (line.color && !same(variant.color?.name, line.color)))
    ) {
      throw new HttpError(
        400,
        `Please remove ${product.name} from cart and select the variant again`
      );
    }

    const price = sellingPrice(product, variant);
    if (price <= 0) {
      throw new HttpError(400, `${product.name} has no valid price`);
    }

    // ভেরিয়েন্ট ছাড়া পণ্যে রঙ শুধু product.colors-এ থাকলে নেওয়া হবে
    const color = variant
      ? variant.color?.name
      : product.colors?.find((c) => same(c.name, line.color))?.name;

    items.push({
      product: product._id,
      variantId: variant?._id || null,
      name: product.name,
      price,
      costPrice: Number(variant?.costPrice || product.costPrice || 0),
      quantity,
      color: color || "",
      ram: variant?.ram || "",
      storage: variant?.storage || "",
      variantName: variant?.variantName || "",
      region: variant?.region || "",
      sku: variant?.sku || "",
      image:
        product.imageColors?.find((i) => color && same(i.colorName, color))?.image ||
        product.images?.[0] ||
        "",
      subtotal: price * quantity,
    });
  }

  return items;
};

export const reserveStock = async (items, session) => {
  for (const item of items) {
    const filter = item.variantId
      ? {
          _id: item.product,
          variants: {
            $elemMatch: { _id: item.variantId, stock: { $gte: item.quantity } },
          },
        }
      : { _id: item.product, stock: { $gte: item.quantity } };

    const field = item.variantId ? "variants.$.stock" : "stock";

    const result = await Product.updateOne(
      filter,
      { $inc: { [field]: -item.quantity } },
      { session }
    );

    if (result.modifiedCount !== 1) {
      throw new HttpError(409, `${item.name} is out of stock`);
    }
  }
};

// অর্ডার বাতিল/পেমেন্ট ব্যর্থ হলে স্টক ফেরত (একবারই)
export const releaseStock = async (orderId) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await MainOrder.findOneAndUpdate(
        { _id: orderId, stockReserved: true },
        { $set: { stockReserved: false } },
        { session }
      );
      if (!order) return;

      for (const item of order.products) {
        const filter = item.variantId
          ? { _id: item.product, "variants._id": item.variantId }
          : { _id: item.product };
        const field = item.variantId ? "variants.$.stock" : "stock";

        await Product.updateOne(
          filter,
          { $inc: { [field]: item.quantity } },
          { session }
        );
      }
    });
  } finally {
    await session.endSession();
  }
};