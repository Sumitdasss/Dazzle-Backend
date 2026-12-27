import { HttpError } from "./httpError.js";

// সাময়িক ফাইল: coupon ও voucher model অনুযায়ী আসল হিসাব এখানে বসবে।
// ততক্ষণ coupon/voucher দিলে order হবে না, পরিষ্কার message দেখাবে।

export async function applyCouponToOrder(code, subTotal, userId, session) {
  throw new HttpError(400, "Coupon is temporarily unavailable. Please remove it.");
}

export async function redeemVoucher(code, maxAmount, userId, session) {
  throw new HttpError(400, "Gift voucher is temporarily unavailable. Please remove it.");
}