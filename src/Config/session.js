
import session from "express-session";
import MongoStore from "connect-mongo";

const createSession = () => {
  const mongoUrl = process.env.DB_URL;

  if (!mongoUrl) {
    throw new Error("DB_URL is missing in environment variables");
  }

  if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is missing in environment variables");
  }

  return session({
    name: process.env.SESSION_NAME || "dazzle.sid",

    secret: process.env.SESSION_SECRET,

    resave: false,

    saveUninitialized: false,

    rolling: true,

    store: MongoStore.create({
      mongoUrl,

      collectionName: "sessions",

      ttl: 7 * 24 * 60 * 60,

      autoRemove: "native",

      touchAfter: 24 * 3600,
    }),

    cookie: {
      httpOnly: true,

      secure: process.env.SESSION_SECURE === "true",

      sameSite: process.env.SESSION_SAME_SITE || "lax",

      maxAge:
        Number(process.env.SESSION_MAX_AGE) ||
        7 * 24 * 60 * 60 * 1000,

      path: "/",
    },
  });
};

export default createSession;
