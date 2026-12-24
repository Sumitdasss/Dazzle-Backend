
import mongoose from "mongoose";

const giftVoucherSchema = new mongoose.Schema(
  {
    // Unique voucher code
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },

    // Voucher information
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    // Original voucher amount
    initialBalance: {
      type: Number,
      required: true,
      min: 1,
    },

    // Remaining voucher balance
    balance: {
      type: Number,
      required: true,
      min: 0,
    },

    // Customer assigned to this voucher
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Voucher validity
    startDate: {
      type: Date,
      default: Date.now,
    },

    expiryDate: {
      type: Date,
      default: null,
    },

    // Maximum number of redemptions
    usageLimit: {
      type: Number,
      default: 1,
      min: 1,
    },

    usedCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Voucher status
    status: {
      type: String,
      enum: [
        "active",
        "inactive",
        "redeemed",
        "expired",
        "cancelled",
      ],
      default: "active",
    },
applicableProducts: [
  {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
  },
],
    // Admin who created the voucher
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Optional order reference
    lastUsedOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },

    // Internal admin note
    adminNote: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ==========================================
// INDEXES
// ==========================================

giftVoucherSchema.index(
  { code: 1 },
  { unique: true }
);

giftVoucherSchema.index({ assignedTo: 1 });

giftVoucherSchema.index({ status: 1 });

giftVoucherSchema.index({ expiryDate: 1 });

// ==========================================
// MODEL
// ==========================================

const GiftVoucher = mongoose.model(
  "GiftVoucher",
  giftVoucherSchema
);

export default GiftVoucher;
