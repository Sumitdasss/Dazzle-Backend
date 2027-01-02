
import User from "../Model/User.model.js";

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================

export const isAuthenticated = async (req, res, next) => {
  try {
    // CHECK SESSION
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        message: "Please login to continue.",
      });
    }

    // FIND USER
    const user = await User.findById(
      req.session.userId
    ).select("-password");

    // CHECK USER STATUS
    if (!user || user.status !== "active") {
      return req.session.destroy((error) => {
        if (error) {
          console.error("SESSION DESTROY ERROR:", error);
        }

        res.clearCookie(
          process.env.SESSION_NAME || "dazzle.sid",
          {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite:
              process.env.NODE_ENV === "production"
                ? "none"
                : "lax",
            path: "/",
          }
        );

        return res.status(401).json({
          success: false,
          message: "Session expired or account inactive.",
        });
      });
    }

    // UPDATE SESSION ROLE
    req.session.role = user.role;

    // SET AUTHENTICATED USER
    req.user = user;

    next();
  } catch (error) {
    console.error("AUTHENTICATION ERROR:", error);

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
    try {
      // CHECK AUTHENTICATION
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Please login first.",
        });
      }

      // CHECK ACCOUNT STATUS
      if (req.user.status !== "active") {
        return res.status(403).json({
          success: false,
          message: "Your account is inactive.",
        });
      }

      // CHECK ROLE
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to access this resource.",
        });
      }

      next();
    } catch (error) {
      next(error);
    }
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
// SUBADMIN ONLY
// ==========================================

export const subadminOnly = authorizeRoles(
  "subadmin"
);

// ==========================================
// ADMIN + SUBADMIN
// ==========================================

export const adminAndSubadmin = authorizeRoles(
  "admin",
  "subadmin"
);

// ==========================================
// ADMIN + SUBADMIN + EMPLOYEE
// ==========================================

export const adminSubadminAndEmployee = authorizeRoles(
  "admin",
  "subadmin",
  "employee"
);

// ==========================================
// ORDER MANAGER ONLY
// ==========================================

export const orderManagerOnly = authorizeRoles(
  "order_manager"
);
