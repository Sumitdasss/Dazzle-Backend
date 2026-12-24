
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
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
resetPasswordFailedAttempts: {
  type: Number,
  default: 0,
  select: false,
},
    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["customer", "admin", "subadmin", "employee", "order_manager"],
      default: "customer",
    },

    status: {
      type: String,
      enum: ["active", "blocked"],
      default: "active",
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    isPhoneVerified: {
      type: Boolean,
      default: false,
    },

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

// Unique indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ phone: 1 }, { unique: true });

const User = mongoose.model("User", userSchema);

export default User;
