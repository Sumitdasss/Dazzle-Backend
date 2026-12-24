
import express from "express";
import { isAuthenticated } from "../middlewares/Auth.middleware.js";
import {
  forgotPassword,
  verifyResetOTP,
  resetPassword,
  changePassword
} from "../Controller/PasswordReset.controller.js";

const resetRouter = express.Router();

resetRouter.post("/forgot-password", forgotPassword);

resetRouter.post("/verify-reset-otp", verifyResetOTP);

resetRouter.post("/reset-password", resetPassword);

resetRouter.patch(
  "/change-password",
  isAuthenticated,
  changePassword
);
export default resetRouter;
