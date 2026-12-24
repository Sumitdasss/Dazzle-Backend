
import mongoose from "mongoose";
import Coupon from "../Model/Coupon.model.js";

// ==========================================
// HELPER: CALCULATE DISCOUNT
// ==========================================

const calculateDiscount = (coupon, subtotal) => {
  let discount = 0;

  if (coupon.discountType === "fixed") {
    discount = coupon.discountValue;
  } else if (coupon.discountType === "percentage") {
    discount = (subtotal * coupon.discountValue) / 100;

    if (coupon.maxDiscount != null) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  }

  return Math.min(
    Math.max(0, Math.round(discount * 100) / 100),
    subtotal
  );
};

// ==========================================
// CREATE COUPON (ADMIN)
// ==========================================

export const createCoupon = async (req, res, next) => {
  try {
    const {
      code,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minOrderAmount,
      usageLimit,
      perUserLimit,
      startDate,
      expiryDate,
      applicableProducts,
      applicableCategories,
    } = req.body;

    if (
      !code ||
      !["fixed", "percentage"].includes(discountType) ||
      !Number.isFinite(Number(discountValue)) ||
      Number(discountValue) <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid coupon code and discount details are required.",
      });
    }

    if (
      discountType === "percentage" &&
      Number(discountValue) > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Percentage discount cannot exceed 100.",
      });
    }

    const normalizedCode = String(code).trim().toUpperCase();

    const existingCoupon = await Coupon.findOne({
      code: normalizedCode,
    });

    if (existingCoupon) {
      return res.status(409).json({
        success: false,
        message: "Coupon code already exists.",
      });
    }

    const coupon = await Coupon.create({
      code: normalizedCode,
      description: description || "",
      discountType,
      discountValue: Number(discountValue),
      maxDiscount:
        maxDiscount == null || maxDiscount === ""
          ? null
          : Number(maxDiscount),
      minOrderAmount: Number(minOrderAmount) || 0,
      usageLimit:
        usageLimit == null || usageLimit === ""
          ? null
          : Number(usageLimit),
      perUserLimit: Number(perUserLimit) || 1,
      startDate: startDate || new Date(),
      expiryDate: expiryDate || null,
      applicableProducts: applicableProducts || [],
      applicableCategories: applicableCategories || [],
      isActive: true,
    });

    return res.status(201).json({
      success: true,
      message: "Coupon created successfully.",
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL COUPONS (ADMIN)
// ==========================================

export const getAllCoupons = async (req, res, next) => {
  try {
    const coupons = await Coupon.find()
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: coupons.length,
      data: coupons,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET SINGLE COUPON (ADMIN)
// ==========================================

export const getCouponById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid coupon ID.",
      });
    }

    const coupon = await Coupon.findById(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE COUPON (ADMIN)
// ==========================================

export const updateCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid coupon ID.",
      });
    }

    const allowedFields = [
      "description",
      "discountType",
      "discountValue",
      "maxDiscount",
      "minOrderAmount",
      "usageLimit",
      "perUserLimit",
      "startDate",
      "expiryDate",
      "applicableProducts",
      "applicableCategories",
      "isActive",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.discountType &&
      !["fixed", "percentage"].includes(updates.discountType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid discount type.",
      });
    }

    if (updates.discountValue !== undefined) {
      const value = Number(updates.discountValue);

      if (!Number.isFinite(value) || value <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid discount value.",
        });
      }

      updates.discountValue = value;
    }

    if (
      (updates.discountType === "percentage" ||
        (!updates.discountType)) &&
      updates.discountValue > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Percentage discount cannot exceed 100.",
      });
    }

    const coupon = await Coupon.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Coupon updated successfully.",
      data: coupon,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE COUPON (ADMIN)
// ==========================================

export const deleteCoupon = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid coupon ID.",
      });
    }

    const coupon = await Coupon.findByIdAndDelete(id);

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Coupon not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Coupon deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// APPLY COUPON (CUSTOMER)
// ==========================================

export const applyCoupon = async (req, res, next) => {
  try {
    const code = String(req.body.code || "")
      .trim()
      .toUpperCase();

    // IMPORTANT:
    // This subtotal is only suitable for a UI preview.
    // Recalculate all product prices from MongoDB at checkout.
    const subtotal = Number(req.body.subtotal);

    if (!code || !Number.isFinite(subtotal) || subtotal <= 0) {
      return res.status(400).json({
        success: false,
        message: "Coupon code and valid subtotal are required.",
      });
    }

    const coupon = await Coupon.findOne({
      code,
      isActive: true,
    });

    if (!coupon) {
      return res.status(404).json({
        success: false,
        message: "Invalid or inactive coupon.",
      });
    }

    const now = new Date();

    if (coupon.startDate && now < coupon.startDate) {
      return res.status(400).json({
        success: false,
        message: "This coupon is not active yet.",
      });
    }

    if (coupon.expiryDate && now > coupon.expiryDate) {
      return res.status(400).json({
        success: false,
        message: "This coupon has expired.",
      });
    }

    if (
      coupon.usageLimit != null &&
      coupon.usedCount >= coupon.usageLimit
    ) {
      return res.status(400).json({
        success: false,
        message: "Coupon usage limit reached.",
      });
    }

    if (subtotal < coupon.minOrderAmount) {
      return res.status(400).json({
        success: false,
        message: `Minimum order amount is ${coupon.minOrderAmount} BDT.`,
      });
    }

    const discount = calculateDiscount(coupon, subtotal);

    return res.status(200).json({
      success: true,
      message: "Coupon applied successfully.",
      data: {
        couponId: coupon._id,
        code: coupon.code,
        discount,
        subtotal,
        total: Math.max(0, subtotal - discount),
      },
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// REMOVE COUPON (CUSTOMER)
// ==========================================

export const removeCoupon = async (req, res) => {
  return res.status(200).json({
    success: true,
    message: "Coupon removed successfully.",
    data: {
      couponId: null,
      code: null,
      discount: 0,
    },
  });
};
