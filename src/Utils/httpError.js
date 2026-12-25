export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const asyncHandler = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof HttpError) {
      return res
        .status(error.status)
        .json({ success: false, message: error.message, ...error.extra });
    }
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ success: false, message: "Order is already being processed" });
    }
    console.error(error);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};