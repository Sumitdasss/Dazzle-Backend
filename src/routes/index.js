import express from "express";
import CategoryRouter from "./category.route.js";
import productRouter from "./product.route.js";
import AuthRouter from "./Auth.route.js";
import resetRouter from "./PasswordReset.route.js";
import giftvoucherRouter from "./GiftVoucher.route.js";
import couponRouter from "./Coupon.route.js";
import OrderRouter from "./Oder.route.js";
import flashsellRouter from "./flashSale.routes.js";
import trendingRouter from "./Trending.route.js";
import reelRouter from "./Reel.route.js";
import HomeBrandrouter from "./HomepageBrandSection.routes.js";

import MostPopularrouter from "./MostPopular.routes.js";
import HotDealrouter from "./hotDeal.routes.js";
import NewArrivalrouter from "./NewArrival.routes.js";
import FeatureProductrouter from "./featureProduct.routes.js";
import Merchantrouter from "./Merchant.routes.js";

const router = express.Router();

router.use("/category", CategoryRouter);
router.use("/products", productRouter);
router.use("/auth", AuthRouter);
router.use("/reset-password", resetRouter);
router.use("/gift-voucher", giftvoucherRouter);
router.use("/coupons", couponRouter);
router.use("/order", OrderRouter);
router.use("/Flashsell", flashsellRouter);
router.use("/trending", trendingRouter);
router.use("/reel", reelRouter);
router.use("/homeBrand", HomeBrandrouter);
router.use("/newArrival", NewArrivalrouter);
router.use("/MostPopuler", MostPopularrouter);
router.use("/HotDeal", HotDealrouter);
router.use("/FeatureProduct", FeatureProductrouter);
router.use("/Merchant", Merchantrouter);

export default router;
