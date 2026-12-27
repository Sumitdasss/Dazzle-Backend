import Coupon from "../Model/Coupon.model.js";
import GiftVoucher from "../Model/GiftVoucher.model.js";
import MainOrder from "../Model/Oder.model.js";
import { HttpError } from "./httpError.js";

// ==========================================
// COUPON
// ==========================================

// হিসাব coupon controller + checkout page-এর মতোই (page পূর্ণ টাকায় round করে)
const calculateDiscount = (coupon, subTotal) => {
  let discount = 0;

  if (coupon.discountType === "fixed") {
    discount = coupon.discountValue;
  } else if (coupon.discountType === "percentage") {
    discount = (subTotal * coupon.discountValue) / 100;

    if (coupon.maxDiscount != null) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  }

  const rounded = Math.round(Math.max(0, Math.round(discount * 100) / 100));
  return Math.min(rounded, subTotal);
};

export async function applyCouponToOrder(code, subTotal, userId, session) {
  const coupon = await Coupon.findOne({ code, isActive: true }).session(session);
  if (!coupon) throw new HttpError(400, "Invalid or inactive coupon.");

  const now = new Date();

  if (coupon.startDate && now < coupon.startDate) {
    throw new HttpError(400, "This coupon is not active yet.");
  }
  if (coupon.expiryDate && now > coupon.expiryDate) {
    throw new HttpError(400, "This coupon has expired.");
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw new HttpError(400, "Coupon usage limit reached.");
  }
  if (subTotal < coupon.minOrderAmount) {
    throw new HttpError(400, `Minimum order amount is ${coupon.minOrderAmount} BDT.`);
  }

  // একজন user কতবার ব্যবহার করতে পারবে (cancel/return হওয়া order বাদ)
  if (coupon.perUserLimit) {
    const used = await MainOrder.countDocuments({
      customer: userId,
      couponCode: coupon.code,
      status: { $nin: ["cancelled", "returned"] },
    }).session(session);

    if (used >= coupon.perUserLimit) {
      throw new HttpError(400, "You have already used this coupon.");
    }
  }

  await Coupon.updateOne(
    { _id: coupon._id },
    { $inc: { usedCount: 1 } },
    { session }
  );

  return calculateDiscount(coupon, subTotal);
}

// ==========================================
// GIFT VOUCHER
// ==========================================

export async function redeemVoucher(code, maxAmount, userId, session) {
  const voucher = await GiftVoucher.findOne({ code, status: "active" }).session(session);
  if (!voucher) throw new HttpError(400, "Invalid or inactive gift voucher.");

  if (voucher.assignedTo && String(voucher.assignedTo) !== String(userId)) {
    throw new HttpError(403, "This voucher is not assigned to your account.");
  }

  const now = new Date();

  if (voucher.startDate && now < voucher.startDate) {
    throw new HttpError(400, "This voucher is not active yet.");
  }
  if (voucher.expiryDate && now > voucher.expiryDate) {
    throw new HttpError(400, "This voucher has expired.");
  }
  if (voucher.balance <= 0) {
    throw new HttpError(400, "Gift voucher balance is empty.");
  }
  if (voucher.usedCount >= voucher.usageLimit) {
    throw new HttpError(400, "Gift voucher usage limit reached.");
  }

  const amount = Math.min(voucher.balance, Math.max(0, maxAmount));
  if (amount === 0) return 0; // কাটার কিছু নেই, voucher খরচ হবে না

  voucher.balance -= amount;
  voucher.usedCount += 1;

  if (voucher.balance <= 0 || voucher.usedCount >= voucher.usageLimit) {
    voucher.status = "redeemed";
  }

  await voucher.save({ session });

  return amount;
}