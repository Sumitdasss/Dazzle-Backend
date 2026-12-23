
import bcrypt from "bcryptjs";
import User from "../Model/User.model.js";
import ApiError from "../Utils/ApiError.js";

class AuthService {
  // =================================
  // REGISTER
  // =================================

  static async register(data) {
    const { fullName, email, phone, password } = data;

    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPhone = phone.trim();

    const existingUser = await User.findOne({
      $or: [
        { email: normalizedEmail },
        { phone: normalizedPhone },
      ],
    });

    if (existingUser) {
      if (existingUser.email === normalizedEmail) {
        throw new ApiError(409, "Email already registered");
      }

      throw new ApiError(409, "Phone number already registered");
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      role: "customer",
    });

    return this.getSafeUser(user);
  }

  // =================================
  // LOGIN
  // =================================

  static async login(identifier, password) {
    const normalizedIdentifier = identifier.trim().toLowerCase();

    const user = await User.findOne({
      $or: [
        { email: normalizedIdentifier },
        { phone: identifier.trim() },
      ],
    }).select("+password");

    if (!user) {
      throw new ApiError(401, "Invalid email/mobile or password");
    }

    if (user.status !== "active") {
      throw new ApiError(403, "Your account has been blocked");
    }

    const isPasswordCorrect = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordCorrect) {
      throw new ApiError(401, "Invalid email/mobile or password");
    }

    user.lastLogin = new Date();

    await user.save();

    return this.getSafeUser(user);
  }

  // =================================
  // GET CURRENT USER
  // =================================

  static async getMe(userId) {
    const user = await User.findById(userId);

    if (!user || user.status !== "active") {
      throw new ApiError(401, "User not found or inactive");
    }

    return this.getSafeUser(user);
  }

  // =================================
  // SAFE USER RESPONSE
  // =================================

  static getSafeUser(user) {
    return {
      id: user._id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      isEmailVerified: user.isEmailVerified,
      isPhoneVerified: user.isPhoneVerified,
      createdAt: user.createdAt,
    };
  }
}

export default AuthService;
