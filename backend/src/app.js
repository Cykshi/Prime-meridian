const express = require("express");
const helmet = require("helmet");
const corsMiddleware = require("./config/cors");
const apiRateLimiter = require("./middleware/rateLimiter");
const errorHandler = require("./middleware/errorHandler");
const v1Routes = require("./routes");

const app = express();

// Trust first proxy (required for accurate IP rate limiting on Render)
app.set("trust proxy", 1);

// Core security & parsing middleware
app.use(helmet());
app.use(corsMiddleware);
app.use(express.json({ limit: "1mb" }));
app.use(apiRateLimiter);

// API v1 routes (mounted on both /api/v1 and /v1 for seamless Vercel Services & standalone Express routing)
app.use("/api/v1", v1Routes);
app.use("/v1", v1Routes);

// Express 5 safe 404 handler (no "*" wildcard route)
app.use((req, res) => {
  res.status(404).json({
    error: "NotFound",
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// Centralized error handler
app.use(errorHandler);

module.exports = app;
