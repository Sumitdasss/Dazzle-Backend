
import express from "express";

import {
  register,
  login,
  logout,
  getMe,
  getMyProfile,
  updateMyProfile,
  addAddress,
  getAddresses,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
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

AuthRouter.get("/my-profile", isAuthenticated, getMyProfile);
AuthRouter.patch("/update-my-profile", isAuthenticated, updateMyProfile);
AuthRouter.post("/logout", isAuthenticated, logout);

AuthRouter.post("/add-address", isAuthenticated, addAddress);

AuthRouter.get("/getaddresses", isAuthenticated, getAddresses);

AuthRouter.patch("/update-address/:addressId", isAuthenticated, updateAddress);

AuthRouter.delete("/delete-address/:addressId", isAuthenticated, deleteAddress);

AuthRouter.patch(
  "/set-default-address/:addressId",
  isAuthenticated,
  setDefaultAddress
);




export default AuthRouter;
