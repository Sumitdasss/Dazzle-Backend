
import express from "express";
import dotenv from "dotenv";


import dns from "dns";
import cors from "cors";
import connectDB from "./Config/database.js";
import router from "./routes/index.js";
dotenv.config();
dns.setServers(['8.8.8.8', '1.1.1.1']);

connectDB();

const app = express();




const allowedOrigins = [
  "http://localhost:3000",
  "https://dazzal-prodect-01-s38w.vercel.app",
  
  
];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests without browser Origin, e.g. server-to-server
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, origin);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());

app.use("/api", router);


export default app;