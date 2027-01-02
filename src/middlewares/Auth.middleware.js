
import User from "../Model/User.model.js";

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================

export const isAuthenticated = async (
  req,
  res,
  next
) => {
  try {
    // CHECK SESSION
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue",
      });
    }

    // FIND USER
    const user = await User.findById(
      req.session.userId
    ).select("-password");

    // CHECK USER STATUS
    if (!user || user.status !== "active") {
      return req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie(
          process.env.SESSION_NAME || "dazzle.sid"
        );

        return res.status(401).json({
          success: false,
          message:
            "Session expired or account inactive",
        });
      });
    }

    // SET USER INFORMATION
    req.session.role = user.role;
    req.user = user;

    next();
  } catch (error) {
    console.error(
      "AUTHENTICATION ERROR:",
      error
    );

    next(error);
  }
};

// ==========================================
// PROTECT ALIAS
// ==========================================

export const protect = isAuthenticated;

// ==========================================
// ROLE AUTHORIZATION
// ==========================================

export const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Please login first",
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized",
      });
    }

    next();
  };
};

// ==========================================
// CUSTOMER ONLY
// ==========================================

export const customerOnly = authorizeRoles(
  "customer"
);

// ==========================================
// MERCHANT ONLY
// ==========================================

export const merchantOnly = authorizeRoles(
  "merchant"
);

// ==========================================
// ADMIN ONLY
// ==========================================

export const adminOnly = authorizeRoles(
  "admin"
);

// ==========================================
// ADMIN + SUBADMIN
// ==========================================

export const adminAndSubadmin = authorizeRoles(
  "admin",
  "subadmin"
);
