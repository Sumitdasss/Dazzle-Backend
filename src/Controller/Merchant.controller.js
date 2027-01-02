
import mongoose from "mongoose";
import User from "../Model/User.model.js";

// ==========================================
// HELPER FUNCTIONS
// ==========================================

const parseJSONField = (value, fallback = {}) => {
  if (!value) return fallback;

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const generateSlug = (value) => {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const normalizeText = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

// ==========================================
// BUSINESS ADDRESS VALIDATION
// ==========================================

const validateBusinessAddress = (rawAddress) => {
  const address = parseJSONField(rawAddress, {});

  const result = {
    division: normalizeText(address.division),
    district: normalizeText(address.district),
    area: normalizeText(address.area),
    fullAddress: normalizeText(address.fullAddress),
    postalCode: normalizeText(address.postalCode),
  };

  if (
    !result.division ||
    !result.district ||
    !result.area ||
    !result.fullAddress
  ) {
    throw new Error("Please provide complete business address.");
  }

  return result;
};

// ==========================================
// PAYMENT INFORMATION VALIDATION
// ==========================================

const validateMerchantPayment = (rawPayment) => {
  const payment = parseJSONField(rawPayment, {});

  const method = normalizeText(
    payment.paymentMethod
  ).toLowerCase();

  if (!["bkash", "nagad", "bank"].includes(method)) {
    throw new Error("Please select a valid payment method.");
  }

  const result = {
    paymentMethod: method,
  };

  // ----------------------------------------
  // BKASH
  // ----------------------------------------

  if (method === "bkash") {
    const data = payment.bkash || {};

    const accountHolderName = normalizeText(
      data.accountHolderName
    );

    const accountNumber = normalizeText(
      data.accountNumber
    );

    const accountType = normalizeText(
      data.accountType
    );

    if (!accountHolderName) {
      throw new Error("bKash account holder name is required.");
    }

    if (!accountNumber) {
      throw new Error("bKash account number is required.");
    }

    if (!/^[0-9]{11}$/.test(accountNumber)) {
      throw new Error("Please enter a valid 11-digit bKash number.");
    }

    if (!["personal", "merchant"].includes(accountType)) {
      throw new Error("Please select a valid bKash account type.");
    }

    result.bkash = {
      accountHolderName,
      accountNumber,
      accountType,
    };
  }

  // ----------------------------------------
  // NAGAD
  // ----------------------------------------

  if (method === "nagad") {
    const data = payment.nagad || {};

    const accountHolderName = normalizeText(
      data.accountHolderName
    );

    const accountNumber = normalizeText(
      data.accountNumber
    );

    const accountType = normalizeText(
      data.accountType
    );

    if (!accountHolderName) {
      throw new Error("Nagad account holder name is required.");
    }

    if (!accountNumber) {
      throw new Error("Nagad account number is required.");
    }

    if (!/^[0-9]{11}$/.test(accountNumber)) {
      throw new Error("Please enter a valid 11-digit Nagad number.");
    }

    if (!["personal", "merchant"].includes(accountType)) {
      throw new Error("Please select a valid Nagad account type.");
    }

    result.nagad = {
      accountHolderName,
      accountNumber,
      accountType,
    };
  }

  // ----------------------------------------
  // BANK
  // ----------------------------------------

  if (method === "bank") {
    const data = payment.bank || {};

    const accountHolderName = normalizeText(
      data.accountHolderName
    );

    const accountNumber = normalizeText(
      data.accountNumber
    );

    const bankName = normalizeText(data.bankName);

    const branchName = normalizeText(data.branchName);

    const routingNumber = normalizeText(
      data.routingNumber
    );

    const accountType = normalizeText(
      data.accountType
    );

    if (!accountHolderName) {
      throw new Error("Bank account holder name is required.");
    }

    if (!accountNumber) {
      throw new Error("Bank account number is required.");
    }

    if (!bankName) {
      throw new Error("Bank name is required.");
    }

    if (!branchName) {
      throw new Error("Bank branch name is required.");
    }

    if (!routingNumber) {
      throw new Error("Bank routing number is required.");
    }

    if (!/^[0-9]+$/.test(accountNumber)) {
      throw new Error("Please enter a valid bank account number.");
    }

    if (!/^[0-9]+$/.test(routingNumber)) {
      throw new Error("Please enter a valid routing number.");
    }

    if (!["savings", "current"].includes(accountType)) {
      throw new Error("Please select a valid bank account type.");
    }

    result.bank = {
      accountHolderName,
      accountNumber,
      bankName,
      branchName,
      routingNumber,
      accountType,
    };
  }

  return result;
};

// ==========================================
// STORE SLUG GENERATOR
// ==========================================

const createUniqueStoreSlug = async (storeName, userId) => {
  const baseSlug = generateSlug(storeName);

  if (!baseSlug) {
    throw new Error("Invalid store name.");
  }

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const existingUser = await User.findOne({
      _id: { $ne: userId },
      "merchantApplication.storeSlug": slug,
    }).select("_id");

    if (!existingUser) {
      break;
    }

    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  return slug;
};

// ==========================================
// REVIEWER INFORMATION SELECT
// ==========================================

const REVIEWER_FIELDS = "fullName email phone role";

// ==========================================
// APPLY MERCHANT
// ==========================================

export const applyMerchant = async (req, res) => {
  try {
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active.",
      });
    }

    if (user.role !== "customer") {
      return res.status(403).json({
        success: false,
        message: "Only customers can apply for merchant.",
      });
    }

    const currentStatus =
      user.merchantApplication?.status || "not_applied";

    if (currentStatus === "pending") {
      return res.status(409).json({
        success: false,
        message: "Your merchant application is already under review.",
      });
    }

    if (currentStatus === "approved") {
      return res.status(409).json({
        success: false,
        message: "Your merchant application is already approved.",
      });
    }

    // --------------------------------------
    // BASIC VALIDATION
    // --------------------------------------

    const storeName = normalizeText(req.body.storeName);

    const storeDescription = normalizeText(
      req.body.storeDescription
    );

    const businessType = normalizeText(
      req.body.businessType
    );

    const businessEmail = normalizeText(
      req.body.businessEmail
    ).toLowerCase();

    const businessPhone = normalizeText(
      req.body.businessPhone
    );

    if (!storeName) {
      return res.status(400).json({
        success: false,
        message: "Store name is required.",
      });
    }

    if (storeName.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Store name cannot exceed 150 characters.",
      });
    }

    if (!storeDescription) {
      return res.status(400).json({
        success: false,
        message: "Store description is required.",
      });
    }

    if (storeDescription.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Store description cannot exceed 2000 characters.",
      });
    }

    if (!businessEmail) {
      return res.status(400).json({
        success: false,
        message: "Business email is required.",
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid business email.",
      });
    }

    if (!businessPhone) {
      return res.status(400).json({
        success: false,
        message: "Business phone is required.",
      });
    }

    const allowedBusinessTypes = [
      "individual",
      "sole_proprietorship",
      "partnership",
      "company",
      "other",
    ];

    if (
      businessType &&
      !allowedBusinessTypes.includes(businessType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid business type.",
      });
    }

    // --------------------------------------
    // STORE LOGO VALIDATION
    // --------------------------------------

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Store logo is required.",
      });
    }

    const storeLogo = {
      url: req.file.path || "",
      publicId: req.file.filename || "",
    };

    if (!storeLogo.url) {
      return res.status(400).json({
        success: false,
        message: "Store logo upload failed.",
      });
    }

    // --------------------------------------
    // ADDRESS VALIDATION
    // --------------------------------------

    const businessAddress = validateBusinessAddress(
      req.body.businessAddress
    );

    // --------------------------------------
    // PAYMENT VALIDATION
    // --------------------------------------

    const paymentInformation = validateMerchantPayment(
      req.body.paymentInformation
    );

    // --------------------------------------
    // UNIQUE STORE SLUG
    // --------------------------------------

    const storeSlug = await createUniqueStoreSlug(
      storeName,
      user._id
    );

    // --------------------------------------
    // SAVE APPLICATION
    // --------------------------------------

    user.merchantApplication = {
      ...(user.merchantApplication?.toObject?.() || {}),

      status: "pending",

      storeName,
      storeSlug,
      storeDescription,

      storeLogo,

      businessType,
      businessEmail,
      businessPhone,

      businessAddress,

      paymentInformation,

      submittedAt: new Date(),

      // RESET PREVIOUS REVIEW INFORMATION
      reviewedBy: null,
      reviewedAt: null,
      reviewerRole: "",

      rejectionReason: "",
      adminNote: "",
    };

    await user.save();

    return res.status(201).json({
      success: true,
      message: "Merchant application submitted successfully.",
      data: {
        status: user.merchantApplication.status,
        storeName: user.merchantApplication.storeName,
        storeSlug: user.merchantApplication.storeSlug,
        submittedAt: user.merchantApplication.submittedAt,
      },
    });
  } catch (error) {
    console.error("APPLY MERCHANT ERROR:", error);

    return res.status(400).json({
      success: false,
      message:
        error.message || "Failed to submit merchant application.",
    });
  }
};

// ==========================================
// GET MY APPLICATION
// ==========================================

export const getMyApplication = async (req, res) => {
  try {
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const user = await User.findById(userId)
      .select(
        "fullName email phone role merchantApplication"
      )
      .populate({
        path: "merchantApplication.reviewedBy",
        select: REVIEWER_FIELDS,
      });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.status(200).json({
      success: true,
      application: user.merchantApplication,
      data: user.merchantApplication,
    });
  } catch (error) {
    console.error("GET MY MERCHANT APPLICATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load merchant application.",
    });
  }
};

// ==========================================
// GET ALL MERCHANT APPLICATIONS
// ==========================================

export const getAllApplications = async (req, res) => {
  try {
    const {
      status = "all",
      page = 1,
      limit = 20,
      search = "",
    } = req.query;

    const pageNumber = Math.max(1, Number(page) || 1);

    const limitNumber = Math.min(
      100,
      Math.max(1, Number(limit) || 20)
    );

    const filter = {
      "merchantApplication.status": {
        $in: ["pending", "approved", "rejected"],
      },
    };

    if (status !== "all") {
      if (!["pending", "approved", "rejected"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid application status.",
        });
      }

      filter["merchantApplication.status"] = status;
    }

    if (search.trim()) {
      const searchRegex = new RegExp(
        search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        "i"
      );

      filter.$or = [
        { fullName: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
        { "merchantApplication.storeName": searchRegex },
        { "merchantApplication.businessEmail": searchRegex },
        { "merchantApplication.businessPhone": searchRegex },
      ];
    }

    const skip = (pageNumber - 1) * limitNumber;

    const [applications, total] = await Promise.all([
      User.find(filter)
        .select(
          [
            "fullName",
            "email",
            "phone",
            "role",
            "merchantApplication.status",
            "merchantApplication.storeName",
            "merchantApplication.storeSlug",
            "merchantApplication.storeLogo",
            "merchantApplication.businessType",
            "merchantApplication.businessEmail",
            "merchantApplication.businessPhone",
            "merchantApplication.submittedAt",
            "merchantApplication.reviewedAt",
            "merchantApplication.reviewedBy",
            "merchantApplication.reviewerRole",
            "merchantApplication.rejectionReason",
            "merchantApplication.adminNote",
          ].join(" ")
        )
        .populate({
          path: "merchantApplication.reviewedBy",
          select: REVIEWER_FIELDS,
        })
        .sort({ "merchantApplication.submittedAt": -1 })
        .skip(skip)
        .limit(limitNumber)
        .lean(),

      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      data: applications,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    console.error("GET ALL MERCHANT APPLICATIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load merchant applications.",
    });
  }
};

// ==========================================
// GET APPLICATION BY ID
// ==========================================

export const getApplicationById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    const user = await User.findById(id)
      .select(
        "fullName email phone role status merchantApplication"
      )
      .select(
        "+merchantApplication.paymentInformation.bkash.accountNumber +merchantApplication.paymentInformation.nagad.accountNumber +merchantApplication.paymentInformation.bank.accountNumber"
      )
      .populate({
        path: "merchantApplication.reviewedBy",
        select: REVIEWER_FIELDS,
      });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Merchant application not found.",
      });
    }

    const applicationStatus =
      user.merchantApplication?.status || "not_applied";

    if (applicationStatus === "not_applied") {
      return res.status(404).json({
        success: false,
        message: "This user has not submitted a merchant application.",
      });
    }

    return res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    console.error("GET MERCHANT APPLICATION BY ID ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load merchant application.",
    });
  }
};

// ==========================================
// APPROVE MERCHANT APPLICATION
// ==========================================

export const approveApplication = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    // --------------------------------------
    // CHECK REVIEWER
    // --------------------------------------

    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!["admin", "subadmin"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only Admin or Subadmin can review applications.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const application = user.merchantApplication;

    if (!application || application.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending applications can be approved.",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "Cannot approve an inactive user account.",
      });
    }

    if (user.role !== "customer") {
      return res.status(400).json({
        success: false,
        message: "This user is not eligible for merchant approval.",
      });
    }

    // --------------------------------------
    // SAVE REVIEWER INFORMATION
    // --------------------------------------

    application.status = "approved";

    application.reviewedBy = req.user._id;

    application.reviewerRole = req.user.role;

    application.reviewedAt = new Date();

    application.rejectionReason = "";

    application.adminNote = normalizeText(
      req.body?.adminNote
    );

    // CHANGE CUSTOMER TO MERCHANT
    user.role = "merchant";

    await user.save();

    // --------------------------------------
    // RESPONSE
    // --------------------------------------

    return res.status(200).json({
      success: true,
      message: "Merchant application approved successfully.",

      data: {
        userId: user._id,

        role: user.role,

        status: application.status,

        storeName: application.storeName,

        storeSlug: application.storeSlug,

        reviewedAt: application.reviewedAt,

        reviewer: {
          id: req.user._id,
          fullName: req.user.fullName,
          email: req.user.email,
          phone: req.user.phone,
          role: req.user.role,
        },

        adminNote: application.adminNote,
      },
    });
  } catch (error) {
    console.error("APPROVE MERCHANT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve merchant application.",
    });
  }
};

// ==========================================
// REJECT MERCHANT APPLICATION
// ==========================================

export const rejectApplication = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    // --------------------------------------
    // CHECK REVIEWER
    // --------------------------------------

    if (!req.user?._id) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!["admin", "subadmin"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Only Admin or Subadmin can review applications.",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const application = user.merchantApplication;

    if (!application || application.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Only pending applications can be rejected.",
      });
    }

    // --------------------------------------
    // REJECTION VALIDATION
    // --------------------------------------

    const rejectionReason = normalizeText(
      req.body?.rejectionReason
    );

    if (!rejectionReason) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required.",
      });
    }

    if (rejectionReason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason cannot exceed 1000 characters.",
      });
    }

    // --------------------------------------
    // SAVE REVIEWER INFORMATION
    // --------------------------------------

    application.status = "rejected";

    application.reviewedBy = req.user._id;

    application.reviewerRole = req.user.role;

    application.reviewedAt = new Date();

    application.rejectionReason = rejectionReason;

    application.adminNote = normalizeText(
      req.body?.adminNote
    );

    // User remains a customer after rejection.
    user.role = "customer";

    await user.save();

    // --------------------------------------
    // RESPONSE
    // --------------------------------------

    return res.status(200).json({
      success: true,
      message: "Merchant application rejected successfully.",

      data: {
        userId: user._id,

        status: application.status,

        rejectionReason: application.rejectionReason,

        reviewedAt: application.reviewedAt,

        reviewer: {
          id: req.user._id,
          fullName: req.user.fullName,
          email: req.user.email,
          phone: req.user.phone,
          role: req.user.role,
        },

        adminNote: application.adminNote,
      },
    });
  } catch (error) {
    console.error("REJECT MERCHANT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject merchant application.",
    });
  }
};
