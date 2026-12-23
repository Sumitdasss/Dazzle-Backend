import express from "express";
import CategoryRouter from "./category.route.js";
import productRouter from "./product.route.js";
import AuthRouter from "./Auth.route.js";

const router = express.Router();

router.use("/category", CategoryRouter);
router.use("/products", productRouter);
router.use("/auth", AuthRouter);

export default router;
