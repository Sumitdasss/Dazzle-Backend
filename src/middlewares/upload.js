
import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "../Config/cloudinary.js";

// ==========================================
// ALLOWED FILE TYPES
// ==========================================

const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/jpg",
];

const allowedVideoTypes = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

// ==========================================
// PUBLIC ID GENERATOR
// ==========================================

const makePublicId = (file) => {
  const baseName = file.originalname
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);

  return `${baseName}-${Date.now()}-${Math.round(
    Math.random() * 100000
  )}`;
};

// ==========================================
// IMAGE UPLOAD STORAGE
// ==========================================

const storage = new CloudinaryStorage({
  cloudinary,

  params: async (req, file) => {
    if (!allowedTypes.includes(file.mimetype)) {
      throw new Error(
        "Only JPG, PNG and WEBP images are allowed."
      );
    }

    let folder = "dazzle/products";

    // PRODUCT COLOR IMAGES
    if (file.fieldname === "colorImages") {
      folder = "dazzle/product-colors";
    }

    // PRODUCT DESCRIPTION IMAGES
    else if (
      file.fieldname === "descriptionSectionImages"
    ) {
      folder = "dazzle/product-descriptions";
    }

    // CATEGORY BANNER
    else if (file.fieldname === "bannerImages") {
      folder = "dazzle/categories/banners";
    }

    // MERCHANT SHOP LOGO
    else if (file.fieldname === "storeLogo") {
      folder = "dazzle/merchants/logos";
    }

    // CATEGORY / TRENDING IMAGE
    else if (file.fieldname === "image") {
      if (
        req.originalUrl.includes(
          "/trending/admin/banners"
        )
      ) {
        folder = "dazzle/banners";
      } else {
        folder = "dazzle/categories";
      }
    }

    return {
      folder,
      resource_type: "image",
      allowed_formats: [
        "jpg",
        "jpeg",
        "png",
        "webp",
      ],
      public_id: makePublicId(file),
      overwrite: false,
    };
  },
});

// ==========================================
// IMAGE FILE FILTER
// ==========================================

const fileFilter = (req, file, cb) => {
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Only JPG, PNG and WEBP images are allowed."
      ),
      false
    );
  }
};

// ==========================================
// GENERAL IMAGE UPLOAD
// ==========================================

const upload = multer({
  storage,
  fileFilter,

  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 50,
  },
});

// ==========================================
// MERCHANT LOGO UPLOAD
// ==========================================

// Separate limits for merchant shop logo.
// Uses the same Cloudinary storage above.

export const merchantLogoUpload = multer({
  storage,

  fileFilter,

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
});

// ==========================================
// REEL UPLOAD STORAGE
// VIDEO + COVER IMAGE
// ==========================================

const reelStorage = new CloudinaryStorage({
  cloudinary,

  params: async (req, file) => {
    const isVideo = file.fieldname === "video";

    return {
      folder: isVideo
        ? "dazzle/reels"
        : "dazzle/reel-covers",

      resource_type: isVideo
        ? "video"
        : "image",

      allowed_formats: isVideo
        ? ["mp4", "webm", "mov"]
        : ["jpg", "jpeg", "png", "webp"],

      public_id: makePublicId(file),
      overwrite: false,
    };
  },
});

// ==========================================
// REEL FILE FILTER
// ==========================================

const reelFileFilter = (req, file, cb) => {
  const types =
    file.fieldname === "video"
      ? allowedVideoTypes
      : allowedTypes;

  if (types.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        "Video: MP4, WEBM, MOV. Cover: JPG, PNG, WEBP."
      ),
      false
    );
  }
};

// ==========================================
// REEL UPLOAD
// ==========================================

export const reelUpload = multer({
  storage: reelStorage,

  fileFilter: reelFileFilter,

  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 2,
  },
});

// ==========================================
// EXPORT
// ==========================================

export default upload;
