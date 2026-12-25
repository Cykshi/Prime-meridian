const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const nodeEnv = process.env.NODE_ENV || "development";
const rawPort = process.env.PORT || "5000";
const port = Number.parseInt(rawPort, 10);

if (Number.isNaN(port) || port <= 0 || port > 65535) {
  throw new Error(`Invalid PORT value: "${rawPort}". Expected an integer between 1 and 65535.`);
}

const defaultCorsOrigins = nodeEnv === "development" ? ["http://localhost:5173"] : [];
const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
  : defaultCorsOrigins;

const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === "production",
  port,
  corsOrigins,
});

module.exports = env;
