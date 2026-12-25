const env = require("../config/env");

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || err.status || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);
  }

  const payload = {
    error: err.name || (isServerError ? "InternalServerError" : "RequestError"),
    message:
      env.isProduction && isServerError
        ? "An unexpected internal server error occurred."
        : err.message || "Request failed.",
  };

  if (!env.isProduction && err.stack) {
    payload.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

module.exports = errorHandler;
