
import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import User from "../Model/User.model.js";
import { sendPasswordResetOTP } from "../services/Email.service.js";

const OTP_EXPIRY = 10 * 60 * 1000;
const TOKEN_EXPIRY = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_OTP_RESENDS = 3;

const hashValue = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

const safeCompare = (a, b) => {
  const first = Buffer.from(a, "hex");
  const second = Buffer.from(b, "hex");

  return (
    first.length === second.length &&
    crypto.timingSafeEqual(first, second)
  );
};

// ==========================================
// FORGOT PASSWORD
// POST /api/auth/forgot-password
// ==========================================

export const forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Email is required.",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetPasswordOTP +resetPasswordOTPExpires +resetPasswordAttempts"
    );

    const genericMessage =
      "If your email is registered, a verification code will be sent.";

    if (!user || user.status !== "active") {
      return res.status(200).json({
        success: true,
        message: genericMessage,
      });
    }

    const now = new Date();

    if (
      user.resetPasswordOTPExpires &&
      user.resetPasswordOTPExpires > now &&
      user.resetPasswordAttempts >= MAX_OTP_RESENDS
    ) {
      return res.status(429).json({
        success: false,
        message: "Too many OTP requests. Please try again later.",
      });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    user.resetPasswordOTP = hashValue(otp);
    user.resetPasswordOTPExpires = new Date(Date.now() + OTP_EXPIRY);
    user.resetPasswordAttempts =
      user.resetPasswordOTPExpires > now &&
      user.resetPasswordAttempts < MAX_OTP_RESENDS
        ? user.resetPasswordAttempts + 1
        : 1;

    // Reset previous token and attempts.
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;

    await user.save();

    try {
      await sendPasswordResetOTP(user.email, otp);
    } catch (emailError) {
      user.resetPasswordOTP = null;
      user.resetPasswordOTPExpires = null;
      user.resetPasswordAttempts = 0;
      await user.save();

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: genericMessage,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// VERIFY RESET OTP
// POST /api/auth/verify-reset-otp
// ==========================================

export const verifyResetOTP = async (req, res, next) => {
  try {
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();

    const otp = String(req.body.otp || "").trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Valid email and 6-digit OTP are required.",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetPasswordOTP +resetPasswordOTPExpires +resetPasswordFailedAttempts"
    );

    if (
      !user ||
      !user.resetPasswordOTP ||
      !user.resetPasswordOTPExpires ||
      user.resetPasswordOTPExpires < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "OTP is invalid or expired.",
      });
    }

    const hashedOTP = hashValue(otp);

    if (!safeCompare(hashedOTP, user.resetPasswordOTP)) {
      user.resetPasswordFailedAttempts =
        (user.resetPasswordFailedAttempts || 0) + 1;

      if (user.resetPasswordFailedAttempts >= MAX_OTP_ATTEMPTS) {
        user.resetPasswordOTP = null;
        user.resetPasswordOTPExpires = null;
        user.resetPasswordAttempts = 0;
      }

      await user.save();

      return res.status(400).json({
        success: false,
        message: "Invalid OTP.",
      });
    }

    // Create a one-time reset token.
    const resetToken = crypto.randomBytes(32).toString("hex");

    user.resetPasswordToken = hashValue(resetToken);
    user.resetPasswordTokenExpires = new Date(
      Date.now() + TOKEN_EXPIRY
    );

    // Consume OTP immediately.
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordFailedAttempts = 0;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully.",
      resetToken,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// RESET PASSWORD
// POST /api/auth/reset-password
// ==========================================

export const resetPassword = async (req, res, next) => {
  try {
    const resetToken = String(req.body.resetToken || "").trim();
    const newPassword = req.body.newPassword;

    if (!/^[a-f0-9]{64}$/i.test(resetToken)) {
      return res.status(400).json({
        success: false,
        message: "Invalid reset token.",
      });
    }

    if (
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Password must be between 8 and 128 characters.",
      });
    }

    const hashedToken = hashValue(resetToken);

    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordTokenExpires: { $gt: new Date() },
      status: "active",
    }).select(
      "+password +resetPasswordToken +resetPasswordTokenExpires"
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Reset token is invalid or expired.",
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);

    // Remove all reset credentials.
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordFailedAttempts = 0;
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;

    await user.save();

    // Delete all sessions belonging to this user.
    const db = mongoose.connection.db;

    await db.collection("sessions").deleteMany({
      "session.userId": user._id.toString(),
    });

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please login again.",
    });
  } catch (error) {
    next(error);
  }
};


export const changePassword = async (data) => {
  try {
    const response = await fetch(
      `${API_URL}/reset-password/change-password`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(data),
      }
    );

    const contentType = response.headers.get("content-type");

    if (!contentType?.includes("application/json")) {
      const errorText = await response.text();

      console.error("Non-JSON API Response:", errorText);

      throw new Error(
        "Server returned HTML instead of JSON. Check API URL and backend route."
      );
    }

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Password change failed.");
    }

    return result;
  } catch (error) {
    console.error("Change Password Error:", error);
    throw error;
  }
};