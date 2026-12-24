
import mongoose from "mongoose";
import GiftVoucher from "../Model/GiftVoucher.model.js";

// ==========================================
// CREATE GIFT VOUCHER (ADMIN)
// ==========================================

export const createGiftVoucher = async (req, res, next) => {
  try {
    const {
      code,
      title,
      description,
      initialBalance,
      assignedTo,
      startDate,
      expiryDate,
      usageLimit,
      adminNote,
        applicableProducts
    } = req.body;

    const amount = Number(initialBalance);

    if (
      !code ||
      !title ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid code, title and balance are required.",
      });
    }

    if (
      assignedTo &&
      !mongoose.isValidObjectId(assignedTo)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    const normalizedCode = String(code)
      .trim()
      .toUpperCase();

    const existing = await GiftVoucher.findOne({
      code: normalizedCode,
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "Gift voucher code already exists.",
      });
    }

    const voucher = await GiftVoucher.create({
      code: normalizedCode,
      title,
      description: description || "",
      initialBalance: amount,
      balance: amount,
      assignedTo: assignedTo || null,
      startDate: startDate || new Date(),
      applicableProducts: applicableProducts || [],
      expiryDate: expiryDate || null,
      usageLimit: Number(usageLimit) || 1,
      usedCount: 0,
      status: "active",
      createdBy: req.user?._id || null,
      adminNote: adminNote || "",
    });

    return res.status(201).json({
      success: true,
      message: "Gift voucher created successfully.",
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL GIFT VOUCHERS (ADMIN)
// ==========================================

export const getAllGiftVouchers = async (req, res, next) => {
  try {
    const vouchers = await GiftVoucher.find()
      .populate("assignedTo", "fullName email")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: vouchers.length,
      data: vouchers,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET SINGLE GIFT VOUCHER (ADMIN)
// ==========================================

export const getGiftVoucherById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid voucher ID.",
      });
    }

    const voucher = await GiftVoucher.findById(id)
      .populate("assignedTo", "fullName email");

    if (!voucher) {
      return res.status(404).json({
        success: false,
        message: "Gift voucher not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE GIFT VOUCHER (ADMIN)
// ==========================================

export const updateGiftVoucher = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid voucher ID.",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "assignedTo",
      "startDate",
      "expiryDate",
      "usageLimit",
      "applicableProducts",
      "status",
      "adminNote",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.assignedTo &&
      !mongoose.isValidObjectId(updates.assignedTo)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID.",
      });
    }

    if (
      updates.status &&
      ![
        "active",
        "inactive",
        "redeemed",
        "expired",
        "cancelled",
      ].includes(updates.status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid voucher status.",
      });
    }

    const voucher = await GiftVoucher.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!voucher) {
      return res.status(404).json({
        success: false,
        message: "Gift voucher not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Gift voucher updated successfully.",
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE GIFT VOUCHER (ADMIN)
// ==========================================

export const deleteGiftVoucher = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid voucher ID.",
      });
    }

    const voucher = await GiftVoucher.findById(id);

    if (!voucher) {
      return res.status(404).json({
        success: false,
        message: "Gift voucher not found.",
      });
    }

    if (voucher.balance < voucher.initialBalance) {
      return res.status(400).json({
        success: false,
        message: "Used vouchers cannot be deleted. Cancel it instead.",
      });
    }

    await voucher.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Gift voucher deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// CHECK / APPLY GIFT VOUCHER (CUSTOMER)
// ==========================================

export const applyGiftVoucher = async (req, res, next) => {
  try {
    const code = String(req.body.code || "")
      .trim()
      .toUpperCase();

    if (!code) {
      return res.status(400).json({
        success: false,
        message: "Gift voucher code is required.",
      });
    }

    const userId = req.user?._id;

    const voucher = await GiftVoucher.findOne({
      code,
      status: "active",
    });

    if (!voucher) {
      return res.status(404).json({
        success: false,
        message: "Invalid or inactive gift voucher.",
      });
    }

    if (
      voucher.assignedTo &&
      voucher.assignedTo.toString() !== userId?.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "This voucher is not assigned to your account.",
      });
    }

    const now = new Date();

    if (voucher.startDate && now < voucher.startDate) {
      return res.status(400).json({
        success: false,
        message: "This voucher is not active yet.",
      });
    }

    if (voucher.expiryDate && now > voucher.expiryDate) {
      return res.status(400).json({
        success: false,
        message: "This voucher has expired.",
      });
    }

    if (voucher.balance <= 0) {
      return res.status(400).json({
        success: false,
        message: "Gift voucher balance is empty.",
      });
    }

    if (voucher.usedCount >= voucher.usageLimit) {
      return res.status(400).json({
        success: false,
        message: "Gift voucher usage limit reached.",
      });
    }

    // This endpoint checks the balance only.
    // Actual balance deduction happens during checkout.

    return res.status(200).json({
      success: true,
      message: "Gift voucher applied successfully.",
      data: {
        voucherId: voucher._id,
        code: voucher.code,
        balance: voucher.balance,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// REDEEM GIFT VOUCHER (CHECKOUT)
// ==========================================

export const redeemGiftVoucher = async (req, res, next) => {
  try {
    const code = String(req.body.code || "")
      .trim()
      .toUpperCase();

    const requestedAmount = Number(req.body.amount);
    const orderId = req.body.orderId;

    if (
      !code ||
      !Number.isFinite(requestedAmount) ||
      requestedAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid voucher code and amount are required.",
      });
    }

    if (orderId && !mongoose.isValidObjectId(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const userId = req.user?._id;

    const now = new Date();

    const voucher = await GiftVoucher.findOneAndUpdate(
      {
        code,
        status: "active",

        $and: [
          {
            $or: [
              { assignedTo: null },
              { assignedTo: userId },
            ],
          },
          {
            $or: [
              { startDate: null },
              { startDate: { $lte: now } },
            ],
          },
          {
            $or: [
              { expiryDate: null },
              { expiryDate: { $gte: now } },
            ],
          },
        ],

        balance: { $gt: 0 },

        $expr: {
          $lt: ["$usedCount", "$usageLimit"],
        },
      },
      [
        {
          $set: {
            balance: {
              $subtract: [
                "$balance",
                {
                  $min: ["$balance", requestedAmount],
                },
              ],
            },

            usedCount: {
              $add: ["$usedCount", 1],
            },

            lastUsedOrder: orderId
              ? { $literal: new mongoose.Types.ObjectId(orderId) }
              : "$lastUsedOrder",
          },
        },
        {
          $set: {
            status: {
              $cond: [
                {
                  $or: [
                    { $lte: ["$balance", 0] },
                    { $gte: ["$usedCount", "$usageLimit"] },
                  ],
                },
                "redeemed",
                "active",
              ],
            },
          },
        },
      ],
      {
        new: true,
      }
    );

    if (!voucher) {
      return res.status(400).json({
        success: false,
        message: "Voucher is invalid, expired, exhausted or unavailable.",
      });
    }

    const appliedAmount = Math.min(
      requestedAmount,
      voucher.initialBalance
    );

    return res.status(200).json({
      success: true,
      message: "Gift voucher redeemed successfully.",
      data: {
        code: voucher.code,
        appliedAmount,
        remainingBalance: voucher.balance,
        status: voucher.status,
      },
    });
  } catch (error) {
    next(error);
  }
};
