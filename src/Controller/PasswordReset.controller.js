
import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

import User from "../Model/User.model.js";
import { sendPasswordResetLink } from "../services/Email.service.js";

const TOKEN_EXPIRY = 10 * 60 * 1000;

// ==========================================
// HASH TOKEN
// ==========================================

const hashValue = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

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

    // Check registered email
    const user = await User.findOne({ email }).select(
      "+resetPasswordToken +resetPasswordTokenExpires"
    );

    // Email not registered
    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "Your email is not registered. Please create an account first.",
      });
    }

    // Check account status
    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Please contact support.",
      });
    }

    // Generate secure reset token
    const resetToken = crypto.randomBytes(32).toString("hex");

    user.resetPasswordToken = hashValue(resetToken);

    user.resetPasswordTokenExpires = new Date(
      Date.now() + TOKEN_EXPIRY
    );

    // Clear old OTP credentials
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordFailedAttempts = 0;

    await user.save();

    // Frontend URL
    const frontendURL = process.env.FRONTEND_URL;

    if (!frontendURL) {
      throw new Error("FRONTEND_URL is not configured.");
    }

    const resetURL =
      `${frontendURL.replace(/\/$/, "")}/reset-password?token=${resetToken}`;

    // Send reset email
    try {
      await sendPasswordResetLink(user.email, resetURL);
    } catch (emailError) {
      user.resetPasswordToken = null;
      user.resetPasswordTokenExpires = null;

      await user.save();

      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message:
        "Password reset link sent successfully. Please check your email.",
    });

  } catch (error) {
    next(error);
  }
};



// ==========================================
// VERIFY RESET TOKEN
// GET /api/auth/verify-reset-token/:token
// ==========================================

export const verifyResetToken = async (req, res, next) => {
  try {
    const token = String(req.params.token || "").trim();

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(400).json({
        success: false,
        message: "Invalid reset link.",
      });
    }

    const user = await User.findOne({
      resetPasswordToken: hashValue(token),
      resetPasswordTokenExpires: { $gt: new Date() },
      status: "active",
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Reset link is invalid or expired.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Reset link verified successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// RESET PASSWORD
// PATCH /api/auth/reset-password
// ==========================================

export const resetPassword = async (req, res, next) => {
  try {
    const token = String(req.body.token || "").trim();
    const { newPassword } = req.body;

    if (!/^[a-f0-9]{64}$/i.test(token)) {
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

    const user = await User.findOne({
      resetPasswordToken: hashValue(token),
      resetPasswordTokenExpires: { $gt: new Date() },
      status: "active",
    }).select(
      "+password +resetPasswordToken +resetPasswordTokenExpires"
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Reset link is invalid or expired.",
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);

    // Clear all reset credentials
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordFailedAttempts = 0;

    await user.save();

    // Invalidate all existing sessions
    const db = mongoose.connection.db;

    if (db) {
      await db.collection("sessions").deleteMany({
        $or: [
          { "session.userId": user._id.toString() },
          { "session.userId": user._id },
        ],
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please login again.",
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// CHANGE PASSWORD
// PATCH /api/auth/change-password
// ==========================================

export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required.",
      });
    }

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid password format.",
      });
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({
        success: false,
        message: "New password must be between 8 and 128 characters.",
      });
    }

    const userId = req.user?._id || req.session?.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue.",
      });
    }

    const user = await User.findById(userId).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Verify current password
    const isPasswordMatch = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!isPasswordMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    // Prevent using the same password
    const isSamePassword = await bcrypt.compare(
      newPassword,
      user.password
    );

    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password.",
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);

    // Remove old reset credentials
    user.resetPasswordToken = null;
    user.resetPasswordTokenExpires = null;
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordFailedAttempts = 0;

    await user.save();

    // Destroy current session
    if (req.session) {
      await new Promise((resolve, reject) => {
        req.session.destroy((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    // Clear session cookie
    res.clearCookie(process.env.SESSION_NAME || "dazzle.sid", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite:
        process.env.NODE_ENV === "production" ? "none" : "lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Password changed successfully. Please login again.",
    });
  } catch (error) {
    next(error);
  }
};
