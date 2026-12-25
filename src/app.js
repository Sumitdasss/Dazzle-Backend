
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import dns from "dns";
import cors from "cors";

import connectDB from "./Config/database.js";
import createSession from "./Config/session.js";

import router from "./routes/index.js";

// ========================================
// DNS CONFIGURATION
// ========================================

dns.setServers(["8.8.8.8", "1.1.1.1"]);

// ========================================
// EXPRESS APP
// ========================================

const app = express();

// ========================================
// TRUST PROXY
// ========================================

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// ========================================
// CORS CONFIGURATION
// ========================================

// SSLCommerz Origins
const paymentOrigins = [
  "https://sandbox.sslcommerz.com",
  "https://securepay.sslcommerz.com",
];

// Frontend Origins from Environment Variables
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS || ""
)
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

// CORS Options
const corsOptions = {
  origin: (origin, callback) => {
    // Allow server-to-server requests
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/+$/, "");

    // Allow registered frontend and payment origins
    if (
      allowedOrigins.includes(normalizedOrigin) ||
      paymentOrigins.includes(normalizedOrigin)
    ) {
      return callback(null, true);
    }

    console.log("Blocked CORS origin:", origin);

    return callback(new Error("Not allowed by CORS"));
  },

  credentials: true,

  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS",
  ],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],

  optionsSuccessStatus: 204,
};

// Apply CORS
app.use(cors(corsOptions));

// ========================================
// BODY PARSER
// ========================================

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  })
);

// ========================================
// DATABASE CONNECTION
// ========================================

connectDB();

// ========================================
// SESSION CONFIGURATION
// ========================================

app.use(createSession());

// ========================================
// API ROUTES
// ========================================

app.use("/api", router);

// ========================================
// HOME ROUTE
// ========================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Dazzle Backend API is running",
  });
});

// ========================================
// 404 HANDLER
// ========================================

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, req, res, next) => {
  console.error("Backend Error:", err);

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.statusCode || 500).json({
    success: false,
    message:
      err.statusCode && err.statusCode < 500
        ? err.message
        : "Internal Server Error",
  });
});

// ========================================
// EXPORT APP
// ========================================

export default app;
