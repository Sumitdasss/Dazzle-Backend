
import mongoose from "mongoose";

// ==========================================
// ADDRESS SCHEMA
// ==========================================

const addressSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    phone: {
      type: String,
      required: true,
      trim: true,
    },

    division: {
      type: String,
      required: true,
      trim: true,
    },

    district: {
      type: String,
      required: true,
      trim: true,
    },

    area: {
      type: String,
      required: true,
      trim: true,
    },

    fullAddress: {
      type: String,
      required: true,
      trim: true,
    },

    postalCode: {
      type: String,
      default: "",
      trim: true,
    },

    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// MERCHANT PAYMENT INFORMATION SCHEMA
// ==========================================

const merchantPaymentInformationSchema = new mongoose.Schema(
  {
    paymentMethod: {
      type: String,
      enum: ["bkash", "nagad", "bank"],
      required: true,
    },

    bkash: {
      accountHolderName: {
        type: String,
        trim: true,
        default: "",
      },

      accountNumber: {
        type: String,
        trim: true,
        default: "",
        select: false,
      },

      accountType: {
        type: String,
        enum: ["personal", "merchant", ""],
        default: "",
      },
    },

    nagad: {
      accountHolderName: {
        type: String,
        trim: true,
        default: "",
      },

      accountNumber: {
        type: String,
        trim: true,
        default: "",
        select: false,
      },

      accountType: {
        type: String,
        enum: ["personal", "merchant", ""],
        default: "",
      },
    },

    bank: {
      accountHolderName: {
        type: String,
        trim: true,
        default: "",
      },

      accountNumber: {
        type: String,
        trim: true,
        default: "",
        select: false,
      },

      bankName: {
        type: String,
        trim: true,
        default: "",
      },

      branchName: {
        type: String,
        trim: true,
        default: "",
      },

      routingNumber: {
        type: String,
        trim: true,
        default: "",
      },

      accountType: {
        type: String,
        enum: ["savings", "current", ""],
        default: "",
      },
    },
  },
  {
    _id: false,
  }
);

// ==========================================
// MERCHANT APPLICATION SCHEMA
// ==========================================

const merchantApplicationSchema = new mongoose.Schema(
  {
    // APPLICATION STATUS
    status: {
      type: String,
      enum: [
        "not_applied",
        "pending",
        "approved",
        "rejected",
      ],
      default: "not_applied",
    },

    // STORE INFORMATION
    storeName: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },

    storeSlug: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },

    storeDescription: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    // SHOP LOGO
    storeLogo: {
      url: {
        type: String,
        default: "",
      },

      publicId: {
        type: String,
        default: "",
      },
    },

    // BUSINESS TYPE
    businessType: {
      type: String,
      enum: [
        "individual",
        "sole_proprietorship",
        "partnership",
        "company",
        "other",
        "",
      ],
      default: "",
    },

    // BUSINESS CONTACT
    businessEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },

    businessPhone: {
      type: String,
      trim: true,
      default: "",
    },

    // BUSINESS ADDRESS
    businessAddress: {
      division: {
        type: String,
        default: "",
      },

      district: {
        type: String,
        default: "",
      },

      area: {
        type: String,
        default: "",
      },

      fullAddress: {
        type: String,
        default: "",
      },

      postalCode: {
        type: String,
        default: "",
      },
    },

    // BUSINESS DOCUMENTS
    documents: {
      nidFront: {
        type: String,
        default: "",
      },

      nidBack: {
        type: String,
        default: "",
      },

      tradeLicense: {
        type: String,
        default: "",
      },
    },

    // PAYMENT INFORMATION
    paymentInformation: {
      type: merchantPaymentInformationSchema,
      default: undefined,
    },

    // APPLICATION SUBMISSION
    submittedAt: {
      type: Date,
      default: null,
    },

    // ======================================
    // APPLICATION REVIEWER INFORMATION
    // ======================================

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    // REVIEWER ROLE AT THE TIME OF REVIEW
    reviewerRole: {
      type: String,
      enum: [
        "admin",
        "subadmin",
        "",
      ],
      default: "",
    },

    // ADMIN / SUBADMIN FEEDBACK
    adminNote: {
      type: String,
      default: "",
      trim: true,
      maxlength: 2000,
    },

    // REJECTION REASON
    rejectionReason: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
  },
  {
    _id: false,
    timestamps: true,
  }
);

// ==========================================
// USER SCHEMA
// ==========================================

const userSchema = new mongoose.Schema(
  {
    // PERSONAL INFORMATION
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      lowercase: true,
      trim: true,
    },

    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },

    // CUSTOMER ADDRESSES
    addresses: {
      type: [addressSchema],
      default: [],
    },

    // MERCHANT APPLICATION
    merchantApplication: {
      type: merchantApplicationSchema,
      default: () => ({}),
    },

    // PASSWORD RESET OTP
    resetPasswordOTP: {
      type: String,
      default: null,
      select: false,
    },

    resetPasswordOTPExpires: {
      type: Date,
      default: null,
      select: false,
    },

    resetPasswordAttempts: {
      type: Number,
      default: 0,
      select: false,
    },

    resetPasswordFailedAttempts: {
      type: Number,
      default: 0,
      select: false,
    },

    resetPasswordToken: {
      type: String,
      default: null,
      select: false,
    },

    resetPasswordTokenExpires: {
      type: Date,
      default: null,
      select: false,
    },

    // PASSWORD
    password: {
      type: String,
      required: true,
      select: false,
    },

    // USER ROLE
    role: {
      type: String,
      enum: [
        "customer",
        "merchant",
        "admin",
        "subadmin",
        "employee",
        "order_manager",
      ],
      default: "customer",
    },

    // ACCOUNT STATUS
    status: {
      type: String,
      enum: ["active", "blocked"],
      default: "active",
    },

    // VERIFICATION
    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isPhoneVerified: {
      type: Boolean,
      default: false,
    },

    // LAST LOGIN
    lastLogin: {
      type: Date,
      default: null,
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

userSchema.index(
  { email: 1 },
  { unique: true }
);

userSchema.index(
  { phone: 1 },
  { unique: true }
);

userSchema.index({
  "merchantApplication.status": 1,
});

userSchema.index({
  "merchantApplication.storeSlug": 1,
});

userSchema.index({
  "merchantApplication.reviewedBy": 1,
});

userSchema.index({
  "merchantApplication.reviewedAt": -1,
});

// ==========================================
// MODEL
// ==========================================

const User = mongoose.model("User", userSchema);

export default User;
