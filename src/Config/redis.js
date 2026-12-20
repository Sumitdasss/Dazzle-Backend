import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL, {
  lazyConnect: true,
  connectTimeout: 3000,
  maxRetriesPerRequest: 2,
  enableOfflineQueue: false,
});

redis.on("connect", () => {
  console.log("Redis connecting...");
});

redis.on("ready", () => {
  console.log("Redis connected successfully");
});

redis.on("error", (error) => {
  console.error("Redis error:", error.message);
});

redis.on("close", () => {
  console.log("Redis connection closed");
});

if (process.env.REDIS_URL) {
  redis.connect().catch((error) => {
    console.error("Redis connection failed:", error.message);
  });
}

export default redis;