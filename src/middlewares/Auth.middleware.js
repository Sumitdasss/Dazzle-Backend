
import User from "../Model/User.model.js";

// =================================
// AUTHENTICATION
// =================================

export const isAuthenticated = async (req, res, next) => {
  try {
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue",
      });
    }

    const user = await User.findById(req.session.userId)
      .select("-password");

    if (!user || user.status !== "active") {
      return req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie(process.env.SESSION_NAME || "dazzle.sid");

        return res.status(401).json({
          success: false,
          message: "Session expired or account inactive",
        });
      });
    }

    req.session.role = user.role;
    req.user = user;

    next();
  } catch (error) {
    next(error);
  }
};

// =================================
// ROLE AUTHORIZATION
// =================================

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized",
      });
    }

    next();
  };
};
