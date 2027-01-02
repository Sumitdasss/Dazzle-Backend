
import mongoose from "mongoose";
import User from "../Model/User.model.js";
import cloudinary from "../Config/cloudinary.js";

// ==========================================
// HELPER FUNCTIONS
// ==========================================

// CREATE STORE SLUG
const createSlug = (value) => {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
};

// ADMIN CHECK
const isAdmin = (req) => {
  return ["admin", "subadmin"].includes(
    req.user?.role
  );
};

// ERROR RESPONSE
const sendError = (res, statusCode, message) => {
  return res.status(statusCode).json({
    success: false,
    message,
  });
};

// PARSE MULTIPART JSON FIELDS
const parseObject = (value, fallback = {}) => {
  if (!value) return fallback;

  if (typeof value === "object") {
    return value;
  }

  try {
    const parsed = JSON.parse(value);

    return parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
      ? parsed
      : fallback;
  } catch {
    return fallback;
  }
};

// DELETE CLOUDINARY IMAGE
const deleteCloudinaryImage = async (publicId) => {
  if (!publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "image",
    });
  } catch (error) {
    console.error(
      "CLOUDINARY DELETE ERROR:",
      error.message
    );
  }
};

// CLEANUP UPLOADED LOGO
const cleanupUploadedLogo = async (req) => {
  if (req.file?.filename) {
    await deleteCloudinaryImage(req.file.filename);
  }
};

// ==========================================
// 1. APPLY MERCHANT
// ==========================================

export const applyMerchant = async (req, res) => {
  let uploadedLogo = null;

  try {
    const userId = req.user?._id;

    if (!userId) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        401,
        "Please login first"
      );
    }

    const {
      storeName,
      storeDescription,
      businessType,
      businessEmail,
      businessPhone,
    } = req.body;

    const businessAddress = parseObject(
      req.body.businessAddress
    );

    const documents = parseObject(
      req.body.documents
    );

    const paymentInformation = parseObject(
      req.body.paymentInformation
    );

    // REQUIRED FIELD VALIDATION
    if (
      !storeName?.trim() ||
      !businessType ||
      !businessPhone?.trim() ||
      !businessAddress.division ||
      !businessAddress.district ||
      !businessAddress.area ||
      !businessAddress.fullAddress
    ) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        400,
        "Please provide all required business information"
      );
    }

    // LOGO REQUIRED
    if (!req.file) {
      return sendError(
        res,
        400,
        "Shop logo is required"
      );
    }

    // BUSINESS TYPE VALIDATION
    const validBusinessTypes = [
      "individual",
      "sole_proprietorship",
      "partnership",
      "company",
      "other",
    ];

    if (!validBusinessTypes.includes(businessType)) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        400,
        "Invalid business type"
      );
    }

    // FIND USER
    const user = await User.findById(userId);

    if (!user) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        404,
        "User not found"
      );
    }

    if (user.status !== "active") {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        403,
        "Your account is blocked"
      );
    }

    // ONLY CUSTOMER CAN APPLY
    if (user.role !== "customer") {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        403,
        "Only customer accounts can apply for merchant"
      );
    }

    const currentStatus =
      user.merchantApplication?.status ||
      "not_applied";

    if (
      currentStatus === "pending" ||
      currentStatus === "approved"
    ) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        400,
        `Your application is already ${currentStatus}`
      );
    }

    // STORE SLUG
    const storeSlug = createSlug(storeName);

    if (!storeSlug) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        400,
        "Invalid store name"
      );
    }

    // CHECK STORE NAME / SLUG
    const existingStore = await User.findOne({
      _id: { $ne: userId },

      "merchantApplication.storeSlug": storeSlug,

      "merchantApplication.status": {
        $in: ["pending", "approved"],
      },
    });

    if (existingStore) {
      await cleanupUploadedLogo(req);

      return sendError(
        res,
        409,
        "This store name is already taken"
      );
    }

    // CLOUDINARY LOGO INFORMATION
    uploadedLogo = {
      url: req.file.path,
      publicId: req.file.filename,
    };

    // OLD REJECTED APPLICATION LOGO
    const oldLogoPublicId =
      user.merchantApplication?.storeLogo?.publicId;

    // ======================================
    // SAVE MERCHANT APPLICATION
    // ======================================

    user.merchantApplication = {
      status: "pending",

      // STORE
      storeName: storeName.trim(),
      storeSlug,

      storeDescription:
        storeDescription?.trim() || "",

      storeLogo: {
        url: uploadedLogo.url,
        publicId: uploadedLogo.publicId,
      },

      // BUSINESS
      businessType,

      businessEmail:
        businessEmail?.trim().toLowerCase() || "",

      businessPhone: businessPhone.trim(),

      // ADDRESS
      businessAddress: {
        division: businessAddress.division,
        district: businessAddress.district,
        area: businessAddress.area,
        fullAddress: businessAddress.fullAddress,
        postalCode: businessAddress.postalCode || "",
      },

      // DOCUMENTS
      documents: {
        nidFront: documents.nidFront || "",
        nidBack: documents.nidBack || "",
        tradeLicense: documents.tradeLicense || "",
      },

      // PAYMENT
      paymentInformation: {
        accountHolderName:
          paymentInformation.accountHolderName || "",

        bankName:
          paymentInformation.bankName || "",

        accountNumber:
          paymentInformation.accountNumber || "",

        mobileBankingProvider:
          paymentInformation.mobileBankingProvider || "",

        mobileBankingNumber:
          paymentInformation.mobileBankingNumber || "",
      },

      // ADMIN REVIEW RESET
      submittedAt: new Date(),
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: "",
      adminNote: "",
    };

    await user.save();

    // DELETE PREVIOUS REJECTED APPLICATION LOGO
    if (
      oldLogoPublicId &&
      oldLogoPublicId !== uploadedLogo.publicId
    ) {
      await deleteCloudinaryImage(oldLogoPublicId);
    }

    return res.status(201).json({
      success: true,

      message:
        "Merchant application submitted successfully. Waiting for admin approval.",

      data: {
        userId: user._id,

        applicationStatus:
          user.merchantApplication.status,

        storeName:
          user.merchantApplication.storeName,

        storeSlug:
          user.merchantApplication.storeSlug,

        storeLogo:
          user.merchantApplication.storeLogo.url,

        submittedAt:
          user.merchantApplication.submittedAt,
      },
    });
  } catch (error) {
    console.error(
      "APPLY MERCHANT ERROR:",
      error
    );

    // DATABASE SAVE FAILED:
    // REMOVE NEW CLOUDINARY LOGO
    if (uploadedLogo?.publicId) {
      await deleteCloudinaryImage(
        uploadedLogo.publicId
      );
    } else {
      await cleanupUploadedLogo(req);
    }

    return sendError(
      res,
      500,
      "Failed to submit merchant application"
    );
  }
};

// ==========================================
// 2. GET MY APPLICATION
// ==========================================

export const getMyApplication = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select(
        "fullName email phone role status merchantApplication"
      );

    if (!user) {
      return sendError(
        res,
        404,
        "User not found"
      );
    }

    return res.status(200).json({
      success: true,

      message:
        "Merchant application fetched successfully",

      data: {
        user: {
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          status: user.status,
        },

        application: user.merchantApplication,
      },
    });
  } catch (error) {
    console.error(
      "GET MY APPLICATION ERROR:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch merchant application"
    );
  }
};

// ==========================================
// 3. GET ALL APPLICATIONS
// ADMIN ONLY
// ==========================================

export const getAllApplications = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return sendError(
        res,
        403,
        "Admin access required"
      );
    }

    const {
      status = "all",
      page = 1,
      limit = 20,
      search = "",
    } = req.query;

    const pageNumber = Math.max(
      1,
      Number(page) || 1
    );

    const limitNumber = Math.min(
      100,
      Math.max(1, Number(limit) || 20)
    );

    const filter = {
      "merchantApplication.status": {
        $in: ["pending", "approved", "rejected"],
      },
    };

    if (
      ["pending", "approved", "rejected"].includes(status)
    ) {
      filter["merchantApplication.status"] = status;
    }

    if (search.trim()) {
      const safeSearch = search.trim().replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
      );

      filter.$or = [
        {
          fullName: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          email: {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          "merchantApplication.storeName": {
            $regex: safeSearch,
            $options: "i",
          },
        },
        {
          "merchantApplication.businessPhone": {
            $regex: safeSearch,
            $options: "i",
          },
        },
      ];
    }

    const [applications, total] =
      await Promise.all([
        User.find(filter)
          .select(
            "fullName email phone role status merchantApplication"
          )
          .populate(
            "merchantApplication.reviewedBy",
            "fullName email"
          )
          .sort({
            "merchantApplication.submittedAt": -1,
          })
          .skip(
            (pageNumber - 1) * limitNumber
          )
          .limit(limitNumber)
          .lean(),

        User.countDocuments(filter),
      ]);

    return res.status(200).json({
      success: true,

      message:
        "Merchant applications fetched successfully",

      data: applications,

      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "GET ALL APPLICATIONS ERROR:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch merchant applications"
    );
  }
};

// ==========================================
// 4. GET APPLICATION BY ID
// ADMIN ONLY
// ==========================================

export const getApplicationById = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return sendError(
        res,
        403,
        "Admin access required"
      );
    }

    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(
        res,
        400,
        "Invalid application ID"
      );
    }

    const user = await User.findOne({
      _id: id,

      "merchantApplication.status": {
        $in: ["pending", "approved", "rejected"],
      },
    })
      .select(
        "fullName email phone role status merchantApplication"
      )
      .populate(
        "merchantApplication.reviewedBy",
        "fullName email"
      );

    if (!user) {
      return sendError(
        res,
        404,
        "Application not found"
      );
    }

    return res.status(200).json({
      success: true,

      message:
        "Application details fetched successfully",

      data: user,
    });
  } catch (error) {
    console.error(
      "GET APPLICATION ERROR:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to fetch application details"
    );
  }
};

// ==========================================
// 5. APPROVE MERCHANT APPLICATION
// ADMIN ONLY
// ==========================================

export const approveApplication = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return sendError(
        res,
        403,
        "Admin access required"
      );
    }

    const { id } = req.params;

    const { adminNote = "" } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(
        res,
        400,
        "Invalid application ID"
      );
    }

    const user = await User.findById(id);

    if (!user) {
      return sendError(
        res,
        404,
        "User not found"
      );
    }

    if (user.status !== "active") {
      return sendError(
        res,
        403,
        "User account is blocked"
      );
    }

    if (
      user.merchantApplication?.status !== "pending"
    ) {
      return sendError(
        res,
        400,
        "Only pending applications can be approved"
      );
    }

    // CHECK STORE SLUG
    const existingStore = await User.findOne({
      _id: { $ne: user._id },

      role: "merchant",

      "merchantApplication.storeSlug":
        user.merchantApplication.storeSlug,
    });

    if (existingStore) {
      return sendError(
        res,
        409,
        "This store slug is already used by another merchant"
      );
    }

    // APPROVE
    user.role = "merchant";

    user.merchantApplication.status = "approved";

    user.merchantApplication.reviewedBy =
      req.user._id;

    user.merchantApplication.reviewedAt =
      new Date();

    user.merchantApplication.rejectionReason = "";

    user.merchantApplication.adminNote =
      adminNote.trim();

    await user.save();

    return res.status(200).json({
      success: true,

      message:
        "Merchant application approved successfully",

      data: {
        userId: user._id,

        fullName: user.fullName,

        email: user.email,

        role: user.role,

        applicationStatus:
          user.merchantApplication.status,

        storeName:
          user.merchantApplication.storeName,

        storeSlug:
          user.merchantApplication.storeSlug,

        storeLogo:
          user.merchantApplication.storeLogo.url,

        reviewedAt:
          user.merchantApplication.reviewedAt,
      },
    });
  } catch (error) {
    console.error(
      "APPROVE MERCHANT ERROR:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to approve merchant application"
    );
  }
};

// ==========================================
// 6. REJECT MERCHANT APPLICATION
// ADMIN ONLY
// ==========================================

export const rejectApplication = async (
  req,
  res
) => {
  try {
    if (!isAdmin(req)) {
      return sendError(
        res,
        403,
        "Admin access required"
      );
    }

    const { id } = req.params;

    const {
      rejectionReason,
      adminNote = "",
    } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(
        res,
        400,
        "Invalid application ID"
      );
    }

    if (!rejectionReason?.trim()) {
      return sendError(
        res,
        400,
        "Rejection reason is required"
      );
    }

    const user = await User.findById(id);

    if (!user) {
      return sendError(
        res,
        404,
        "User not found"
      );
    }

    if (
      user.merchantApplication?.status !== "pending"
    ) {
      return sendError(
        res,
        400,
        "Only pending applications can be rejected"
      );
    }

    // REJECT APPLICATION
    user.merchantApplication.status = "rejected";

    user.merchantApplication.reviewedBy =
      req.user._id;

    user.merchantApplication.reviewedAt =
      new Date();

    user.merchantApplication.rejectionReason =
      rejectionReason.trim();

    user.merchantApplication.adminNote =
      adminNote.trim();

    // USER ROLE REMAINS CUSTOMER
    await user.save();

    return res.status(200).json({
      success: true,

      message:
        "Merchant application rejected successfully",

      data: {
        userId: user._id,

        role: user.role,

        applicationStatus:
          user.merchantApplication.status,

        rejectionReason:
          user.merchantApplication.rejectionReason,

        reviewedAt:
          user.merchantApplication.reviewedAt,
      },
    });
  } catch (error) {
    console.error(
      "REJECT MERCHANT ERROR:",
      error
    );

    return sendError(
      res,
      500,
      "Failed to reject merchant application"
    );
  }
};
