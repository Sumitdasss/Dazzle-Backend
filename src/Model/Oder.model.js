import mongoose from "mongoose";

// কুরিয়ার ডেলিভারি হলে ঠিকানার ফিল্ডগুলো বাধ্যতামূলক, shop pickup হলে না
function isCourier() {
  return this.deliveryMethod === "courier_service";
}

const orderSchema = new mongoose.Schema(
  {
    // =========================
    // ORDER BASIC INFORMATION
    // =========================
    orderId: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },

    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // =========================
    // CUSTOMER INFORMATION
    // =========================
    customerName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    division: { type: String, default: "", trim: true },
    district: { type: String, default: "", trim: true },

    // Police Station / Area
    selectArea: {
      type: String,
      required: isCourier,
      default: "",
      trim: true,
    },

    deliveryAddress: {
      type: String,
      required: isCourier,
      default: "",
      trim: true,
    },

    // Store Pickup হলে কোন দোকান
    pickupStore: {
      storeId: { type: String, default: "" },
      name: { type: String, default: "" },
      address: { type: String, default: "" },
    },

    // কোন ডেলিভারি সার্ভিস বেছে নেওয়া হয়েছে
    deliveryService: {
      code: { type: String, default: "" },
      name: { type: String, default: "" },
    },

    note: {
      type: String,
      default: "",
      trim: true,
    },

    ipAddress: {
  type: String,
  default: "",
  trim: true,
},
userAgent: {
  type: String,
  default: "",
},
    // =========================
    // ORDERED PRODUCTS
    // =========================
    products: [
      {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true,
        },

        name: {
          type: String,
          required: true,
          trim: true,
        },

        price: {
          type: Number,
          required: true,
          min: 0,
        },

        costPrice: {
          type: Number,
          required: false,
          default: 0,
          min: 0,
        },

        quantity: {
          type: Number,
          required: true,
          default: 1,
          min: 1,
        },

        color: {
          type: String,
          default: "",
          trim: true,
        },

        ram: {
          type: String,
          default: "",
          trim: true,
        },

        storage: {
          type: String,
          default: "",
          trim: true,
        },

        variantId: {
          type: mongoose.Schema.Types.ObjectId,
          default: null,
        },

        variantName: { type: String, default: "", trim: true },
        region: { type: String, default: "", trim: true },

        sku: {
          type: String,
          default: "",
          trim: true,
        },

        size: {
          type: String,
          default: "",
          trim: true,
        },

        image: {
          type: String,
          default: "",
        },

        subtotal: {
          type: Number,
          default: 0,
          min: 0,
        },
      },
    ],

    // =========================
    // ORDER CALCULATION
    // =========================
    subTotal: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    deliveryCharge: {
      type: Number,
      default: 0,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    couponCode: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },

    voucherCode: {
      type: String,
      default: "",
      trim: true,
      uppercase: true,
    },

    voucherDiscount: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    // =========================
    // PAYMENT INFORMATION
    // =========================
    paymentMethod: {
      type: String,
      enum: [
        "cash_on_delivery",
        "online_payment",
        "partial_payment",
      ],
      default: "cash_on_delivery",
    },

    paymentStatus: {
      type: String,
      enum: [
        "unpaid",
        "pending",
        "partially_paid",
        "paid",
        "failed",
        "cancelled",
        "review",
      ],
      default: "unpaid",
    },

    paymentGateway: {
      type: String,
      enum: ["", "bkash", "sslcommerz"],
      default: "",
    },

    // অনলাইনে কত টাকা পরিশোধ হলো এবং কত বাকি
    paidAmount: { type: Number, default: 0, min: 0 },
    dueAmount: { type: Number, default: 0, min: 0 },
    paidAt: { type: Date, default: null },

    // পেমেন্ট পেজের URL (একই অর্ডারে আবার ক্লিক করলে এটাই ফেরত যাবে)
    gatewayUrl: { type: String, default: null, select: false },

    bkashPaymentId: { type: String, default: null },

    // =========================
    // SSLCOMMERZ PAYMENT DETAILS
    // =========================
    paymentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    paymentCurrency: {
      type: String,
      default: "BDT",
    },

sslcommerzTranId: {
  type: String,
  default: null,
},

    sslcommerzExpectedAmount: {
      type: Number,
      default: null,
      min: 0,
    },

    sslcommerzValidationId: {
      type: String,
      default: null,
    },

    bankTransactionId: {
      type: String,
      default: null,
    },

    // =========================
    // DELIVERY METHOD
    // =========================
    deliveryMethod: {
      type: String,
      enum: ["courier_service", "shop_pickup"],
      default: "courier_service",
    },

    // =========================
    // COURIER INFORMATION
    // =========================
    // COURIER INFORMATION — update this block
courierDetails: {
  provider: {
    type: String,
    default: "",
    trim: true,
  },
  trackingCode: {
    type: String,
    default: "",
    trim: true,
  },
  consignmentId: {
    type: String,
    default: "",
    trim: true,
  },
  courierStatus: {
    type: String,
    default: "",
    trim: true,
  },
  // Custom delivery person (manual assign)
  riderName: {
    type: String,
    default: "",
    trim: true,
  },
  riderPhone: {
    type: String,
    default: "",
    trim: true,
  },
  riderEmail: {
    type: String,
    default: "",
    trim: true,
  },
  riderAddress: {
    type: String,
    default: "",
    trim: true,
  },
},

statusHistory: [
  {
    status: {
      type: String,
      required: true,
      trim: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
],


    // =========================
    // EMPLOYEE ASSIGNMENT
    // =========================
    assignedEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    assignedAt: {
      type: Date,
      default: null,
    },

    deliveryStatus: {
      type: String,
      enum: [
        "unassigned",
        "assigned",
        "picked_up",
        "in_transit",
        "delivered",
        "failed",
        "returned",
        "cancelled",
      ],
      default: "unassigned",
    },

    deliveryNote: {
      type: String,
      default: "",
      trim: true,
    },

    deliveryHistory: [
      {
        status: {
          type: String,
          required: true,
          trim: true,
        },

        note: {
          type: String,
          default: "",
          trim: true,
        },

        updatedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },

        updatedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],

    // =========================
    // ORDER STATUS
    // =========================
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "ready_for_shipment",
        "handed_over_to_courier",
        "shipped",
        "delivered",
        "returned",
        "cancelled",
      ],
      default: "pending",
    },

    // =========================
    // TERMS
    // =========================
    termsAgreed: {
      type: Boolean,
      required: true,
      default: false,
      validate: {
        validator: (value) => value === true,
        message: "Terms & Conditions must be accepted",
      },
    },

    // একই অর্ডার দুইবার তৈরি হওয়া ঠেকায়
    checkoutKey: { type: String },

    // স্টক এখনো এই অর্ডারের জন্য আটকে রাখা আছে কি না
    stockReserved: { type: Boolean, default: false },

    // =========================
    // ORDER SOURCE
    // =========================
    source: {
      type: String,
      default: "website",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// =========================
// INDEXES
// =========================
orderSchema.index({ createdAt: -1 });
orderSchema.index({ assignedEmployee: 1, deliveryStatus: 1 });
orderSchema.index({ assignedBy: 1 });
orderSchema.index({ status: 1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ sslcommerzTranId: 1 });
orderSchema.index({ bkashPaymentId: 1 });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index(
  { customer: 1, checkoutKey: 1 },
  { unique: true, partialFilterExpression: { checkoutKey: { $type: "string" } } }
);

// =========================
// MODEL
// =========================
const MainOrder =
  mongoose.models.MainOrder ||
  mongoose.model("MainOrder", orderSchema);

export default MainOrder;