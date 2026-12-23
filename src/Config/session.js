
import session from "express-session";
import MongoStore from "connect-mongo";

const createSession = () => {
  const mongoUrl = process.env.DB_URL;
  const sessionSecret = process.env.SESSION_SECRET;

  if (!mongoUrl) {
    throw new Error("DB_URL is missing in environment variables");
  }

  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is missing in environment variables");
  }

  const isProduction = process.env.NODE_ENV === "production";

  return session({
    name: process.env.SESSION_NAME || "dazzle.sid",

    secret: sessionSecret,

    resave: false,

    saveUninitialized: false,

    rolling: true,

    proxy: isProduction,

    store: MongoStore.create({
      mongoUrl,
      collectionName: "sessions",
      ttl: 7 * 24 * 60 * 60,
      autoRemove: "native",
      touchAfter: 24 * 60 * 60,
    }),

    cookie: {
      httpOnly: true,

      secure: isProduction,

      sameSite: isProduction ? "none" : "lax",

      maxAge: 7 * 24 * 60 * 60 * 1000,

      path: "/",
    },
  });
};

export default createSession;
