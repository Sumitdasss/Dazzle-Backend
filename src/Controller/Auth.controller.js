import mongoose from "mongoose";
import AuthService from "../services/Auth.service.js";
import User from "../Model/User.model.js";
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






// ==========================================
// GET MY PROFILE
// GET /api/customer/my-profile
// ==========================================

export const getMyProfile = async (req, res) => {
  try {
    const customerId = req.user?._id || req.user?.id;

    if (!customerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Please login first.",
      });
    }

    const user = await User.findById(customerId).select(
      "-password"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile fetched successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Get My Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch profile.",
      error: error.message,
    });
  }
};

// ==========================================
// UPDATE MY PROFILE
// PATCH /api/customer/my-profile
// ==========================================

export const updateMyProfile = async (req, res) => {
  try {
    const customerId = req.user?._id || req.user?.id;

    if (!customerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized. Please login first.",
      });
    }

    const { fullName, phone } = req.body;

    const updates = {};

    if (fullName !== undefined) {
      if (typeof fullName !== "string" || fullName.trim().length < 2) {
        return res.status(400).json({
          success: false,
          message: "Full name must contain at least 2 characters.",
        });
      }

      updates.fullName = fullName.trim();
    }

    if (phone !== undefined) {
      if (typeof phone !== "string" || !phone.trim()) {
        return res.status(400).json({
          success: false,
          message: "Valid phone number is required.",
        });
      }

      updates.phone = phone.trim();
    }

    if (!Object.keys(updates).length) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid profile information.",
      });
    }

    const user = await User.findByIdAndUpdate(
      customerId,
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: user,
    });
  } catch (error) {
    console.error("Update My Profile Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This phone number or email is already registered.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update profile.",
      error: error.message,
    });
  }
};
export const addAddress = async (req, res, next) => {
  try {
    const userId = req.user?._id;

    const {
      fullName,
      phone,
      division,
      district,
      area,
      fullAddress,
      postalCode,
    } = req.body;

    if (
      !fullName?.trim() ||
      !phone?.trim() ||
      !division?.trim() ||
      !district?.trim() ||
      !area?.trim() ||
      !fullAddress?.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required address fields.",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const isFirstAddress = user.addresses.length === 0;

    // First address automatically becomes default.
    if (isFirstAddress) {
      user.addresses.push({
        fullName: fullName.trim(),
        phone: phone.trim(),
        division: division.trim(),
        district: district.trim(),
        area: area.trim(),
        fullAddress: fullAddress.trim(),
        postalCode: postalCode?.trim() || "",
        isDefault: true,
      });
    } else {
      user.addresses.push({
        fullName: fullName.trim(),
        phone: phone.trim(),
        division: division.trim(),
        district: district.trim(),
        area: area.trim(),
        fullAddress: fullAddress.trim(),
        postalCode: postalCode?.trim() || "",
        isDefault: false,
      });
    }

    await user.save();

    const addedAddress = user.addresses[user.addresses.length - 1];

    return res.status(201).json({
      success: true,
      message: "Address added successfully.",
      data: addedAddress,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// GET ALL ADDRESSES
// GET /api/customer/addresses
// ==========================================

export const getAddresses = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select("addresses");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Addresses fetched successfully.",
      data: user.addresses,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// UPDATE ADDRESS
// PATCH /api/customer/addresses/:addressId
// ==========================================

export const updateAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;

    const allowedFields = [
      "fullName",
      "phone",
      "division",
      "district",
      "area",
      "fullAddress",
      "postalCode",
    ];

    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID.",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const address = user.addresses.id(addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (
          typeof req.body[field] !== "string" ||
          (field !== "postalCode" && !req.body[field].trim())
        ) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${field}.`,
          });
        }

        address[field] = req.body[field].trim();
      }
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Address updated successfully.",
      data: address,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// DELETE ADDRESS
// DELETE /api/customer/addresses/:addressId
// ==========================================

export const deleteAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID.",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const address = user.addresses.id(addressId);

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    const wasDefault = address.isDefault;

    user.addresses.pull({ _id: addressId });

    // If default address was deleted, select another one.
    if (wasDefault && user.addresses.length > 0) {
      user.addresses[0].isDefault = true;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Address deleted successfully.",
      data: user.addresses,
    });
  } catch (error) {
    next(error);
  }
};

// ==========================================
// SET DEFAULT ADDRESS
// PATCH /api/customer/addresses/:addressId/default
// ==========================================

export const setDefaultAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID.",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const selectedAddress = user.addresses.id(addressId);

    if (!selectedAddress) {
      return res.status(404).json({
        success: false,
        message: "Address not found.",
      });
    }

    user.addresses.forEach((address) => {
      address.isDefault =
        address._id.toString() === addressId;
    });

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Default address updated successfully.",
      data: user.addresses,
    });
  } catch (error) {
    next(error);
  }
};
