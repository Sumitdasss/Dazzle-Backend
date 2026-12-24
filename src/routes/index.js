import express from "express";
import CategoryRouter from "./category.route.js";
import productRouter from "./product.route.js";
import AuthRouter from "./Auth.route.js";
import resetRouter from "./PasswordReset.route.js";

const router = express.Router();

router.use("/category", CategoryRouter);
router.use("/products", productRouter);
router.use("/auth", AuthRouter);
router.use("/reset-password", resetRouter);

export default router;
