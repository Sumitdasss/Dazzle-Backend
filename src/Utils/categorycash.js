import redis from "../Config/redis.js";

const CATEGORY_CACHE_PREFIX = "apple-gadgets:categories:";

/**
 * Clear all category-related Redis cache.
 */
export const clearCategoryCache = async () => {
  try {
    if (redis.status !== "ready") {
      return false;
    }

    let cursor = "0";
    let deletedCount = 0;

    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        `${CATEGORY_CACHE_PREFIX}*`,
        "COUNT",
        100,
      );

      cursor = nextCursor;

      if (keys.length > 0) {
        deletedCount += await redis.del(...keys);
      }
    } while (cursor !== "0");

    return deletedCount;
  } catch (error) {
    console.error("Category cache clear error:", error.message);
    return false;
  }
};

export default clearCategoryCache;
