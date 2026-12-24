
import express from "express";
import { isAuthenticated } from "../middlewares/Auth.middleware.js";

import {
  forgotPassword,
  verifyResetToken,
  resetPassword,
  changePassword,
} from "../Controller/PasswordReset.controller.js";

const resetRouter = express.Router();

// Send password reset link to email
resetRouter.post("/forgot-password", forgotPassword);

// Verify reset token from email link
resetRouter.get("/verify-reset-token/:token", verifyResetToken);

// Set new password using reset token
resetRouter.patch("/reset-password", resetPassword);

// Normal authenticated password change
resetRouter.patch(
  "/change-password",
  isAuthenticated,
  changePassword
);

export default resetRouter;
