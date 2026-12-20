import redis from "../Config/redis.js";

const PREFIX = "apple-gadgets:products:";
const TTL = 300;

// GET PRODUCT CACHE
export const getProductCache = async (key) => {
  try {
    if (redis.status !== "ready") return null;

    const cached = await redis.get(`${PREFIX}${key}`);

    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    console.error("Redis Product Cache GET Error:", error.message);
    return null;
  }
};

// SET PRODUCT CACHE
export const setProductCache = async (key, data) => {
  try {
    if (redis.status !== "ready") return false;

    await redis.set(
      `${PREFIX}${key}`,
      JSON.stringify(data),
      "EX",
      TTL
    );

    return true;
  } catch (error) {
    console.error("Redis Product Cache SET Error:", error.message);
    return false;
  }
};

// CLEAR PRODUCT CACHE
export const clearProductCache = async (key = null) => {
  try {
    if (redis.status !== "ready") return false;

    if (key) {
      await redis.del(`${PREFIX}${key}`);
      return true;
    }

    let cursor = "0";

    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        `${PREFIX}*`,
        "COUNT",
        100
      );

      cursor = nextCursor;

      if (keys.length) {
        await redis.del(...keys);
      }
    } while (cursor !== "0");

    return true;
  } catch (error) {
    console.error("Redis Product Cache CLEAR Error:", error.message);
    return false;
  }
};