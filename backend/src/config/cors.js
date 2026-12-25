const cors = require("cors");
const env = require("./env");

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser clients (e.g., health checks, curl, server-to-server)
    if (!origin) {
      return callback(null, true);
    }

    if (env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }

    const error = new Error(`CORS policy: Origin "${origin}" is not allowed`);
    error.statusCode = 403;
    return callback(error);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: false,
};

module.exports = cors(corsOptions);
