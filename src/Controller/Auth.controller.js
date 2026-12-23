
import AuthService from "../services/Auth.service.js";

// =================================
// REGISTER
// =================================

export const register = async (req, res, next) => {
  try {
    const user = await AuthService.register(req.body);

    // Regenerate session to prevent session fixation
    req.session.regenerate((error) => {
      if (error) return next(error);

      req.session.userId = user.id.toString();

      req.session.role = user.role;

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        return res.status(201).json({
          success: true,
          message: "Account created successfully",
          user,
        });
      });
    });
  } catch (error) {
    next(error);
  }
};

// =================================
// LOGIN
// =================================

export const login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body;

    const user = await AuthService.login(identifier, password);

    req.session.regenerate((error) => {
      if (error) return next(error);

      req.session.userId = user.id.toString();

      req.session.role = user.role;

      req.session.save((saveError) => {
        if (saveError) return next(saveError);

        return res.status(200).json({
          success: true,
          message: "Login successful",
          user,
        });
      });
    });
  } catch (error) {
    next(error);
  }
};

// =================================
// CURRENT USER
// =================================

export const getMe = async (req, res, next) => {
  try {
    const user = await AuthService.getMe(req.session.userId);

    res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    next(error);
  }
};

// =================================
// LOGOUT
// =================================

export const logout = (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);

    res.clearCookie(
      process.env.SESSION_NAME || "dazzle.sid",
      {
        httpOnly: true,
        secure: process.env.SESSION_SECURE === "true",
        sameSite: process.env.SESSION_SAME_SITE || "lax",
        path: "/",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Logout successful",
    });
  });
};
