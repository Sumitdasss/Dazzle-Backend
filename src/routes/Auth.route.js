
import express from "express";

import {
  register,
  login,
  logout,
  getMe,
} from "../Controller/Auth.controller.js";




import { isAuthenticated } from "../middlewares/Auth.middleware.js";
import { loginValidation, registerValidation, validateRequest } from "../middlewares/Auth.validator.js";

const AuthRouter = express.Router();

// Public routes
AuthRouter.post(
  "/register",
  registerValidation,
  validateRequest,
  register
);

AuthRouter.post(
  "/login",
  loginValidation,
  validateRequest,
  login
);


AuthRouter.get("/me", isAuthenticated, getMe);

AuthRouter.post("/logout", isAuthenticated, logout);

export default AuthRouter;
