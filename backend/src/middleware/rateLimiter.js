const { rateLimit } = require("express-rate-limit");

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 120, // 120 requests per IP per window
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "TooManyRequests",
    message: "Too many requests from this IP. Please try again later.",
  },
});

module.exports = apiRateLimiter;
