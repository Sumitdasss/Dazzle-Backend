
import dotenv from "dotenv";
dotenv.config();
import express from "express";

import dns from "dns";
import cors from "cors";

import connectDB from "./Config/database.js";
import createSession from "./Config/session.js";

import router from "./routes/index.js";
dns.setServers(["8.8.8.8", "1.1.1.1"]);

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
const allowedOrigins = [
  "http://localhost:3000",
  "https://dazzal-prodect-01-s38w.vercel.app",
    "https://sandbox.sslcommerz.com",
];

const corsOptions = {
  origin: (origin, callback) => {
    // Allow server-to-server requests
    if (!origin || allowedOrigins.includes(origin)) {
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
};
app.use(cors(corsOptions));

// ========================================
// BODY PARSER
// ========================================
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// ========================================
// DATABASE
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

export default app;
