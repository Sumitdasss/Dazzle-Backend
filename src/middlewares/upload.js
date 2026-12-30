import multer from "multer";
import { CloudinaryStorage } from "multer-storage-cloudinary";
import cloudinary from "../Config/cloudinary.js";

const allowedTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/jpg",
];

const allowedVideoTypes = ["video/mp4", "video/webm", "video/quicktime"];

const makePublicId = (file) => {
  const baseName = file.originalname
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);

  return `${baseName}-${Date.now()}-${Math.round(Math.random() * 100000)}`;
};

/* =========================================
   IMAGE UPLOAD (product, category, banner)
========================================= */

const storage = new CloudinaryStorage({
  cloudinary,

  params: async (req, file) => {
    if (!allowedTypes.includes(file.mimetype)) {
      throw new Error("Only JPG, PNG and WEBP images are allowed.");
    }

    let folder = "dazzle/products";

    if (file.fieldname === "colorImages") {
      folder = "dazzle/product-colors";
    } else if (file.fieldname === "descriptionSectionImages") {
      folder = "dazzle/product-descriptions";
    } else if (file.fieldname === "bannerImages") {
      folder = "dazzle/categories/banners";
    } else if (file.fieldname === "image") {
      if (req.originalUrl.includes("/trending/admin/banners")) {
        folder = "dazzle/banners";
      } else {
        folder = "dazzle/categories";
      }
    }

    return {
      folder,
      resource_type: "image",
      allowed_formats: ["jpg", "jpeg", "png", "webp"],
      public_id: makePublicId(file),
      overwrite: false,
    };
  },
});

const fileFilter = (req, file, cb) => {
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, PNG and WEBP images are allowed."), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 50,
  },
});

/* =========================================
   REEL UPLOAD (video + cover image)
   fields: "video", "thumbnail"
========================================= */

const reelStorage = new CloudinaryStorage({
  cloudinary,

  params: async (req, file) => {
    const isVideo = file.fieldname === "video";

    return {
      folder: isVideo ? "dazzle/reels" : "dazzle/reel-covers",
      resource_type: isVideo ? "video" : "image",
      allowed_formats: isVideo
        ? ["mp4", "webm", "mov"]
        : ["jpg", "jpeg", "png", "webp"],
      public_id: makePublicId(file),
      overwrite: false,
    };
  },
});

const reelFileFilter = (req, file, cb) => {
  const types = file.fieldname === "video" ? allowedVideoTypes : allowedTypes;

  if (types.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Video: MP4, WEBM, MOV. Cover: JPG, PNG, WEBP."), false);
  }
};

export const reelUpload = multer({
  storage: reelStorage,
  fileFilter: reelFileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 2,
  },
});

export default upload;