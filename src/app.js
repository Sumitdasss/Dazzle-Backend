import express from "express";
import dotenv from "dotenv";
import dns from "dns";
import cors from "cors";

import connectDB from "./Config/database.js";
import router from "./routes/index.js";

dotenv.config();

dns.setServers(["8.8.8.8", "1.1.1.1"]);

const app = express();

const allowedOrigins = [
  "http://localhost:3000",
  "https://dazzal-prodect-01-s38w.vercel.app",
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
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));
app.use(express.json());

app.use("/api", router);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Dazzle Backend API is running",
  });
});

connectDB();

export default app;