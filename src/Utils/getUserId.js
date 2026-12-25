// express-session: আপনার login যেভাবে user রাখে তার যেটা মেলে সেটা নেবে
export const getUserId = (req) =>
  req.user?._id ||
  req.user?.id ||
  req.session?.userId ||
  req.session?.user?._id ||
  req.session?.user?.id;