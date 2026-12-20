import express from "express";
import CategoryRouter from "./category.route.js";
import productRouter from "./product.route.js";

const router = express.Router();

router.use("/category", CategoryRouter);
router.use("/products", productRouter);

export default router;
