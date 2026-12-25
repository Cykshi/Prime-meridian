const http = require("http");
const app = require("./app");
const env = require("./config/env");

const server = http.createServer(app);

server.listen(env.port, () => {
  console.log(
    `Prime Meridian API listening on port ${env.port} (${env.nodeEnv})`
  );
});

function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down Prime Meridian API...`);
  server.close((err) => {
    if (err) {
      console.error("Error during server shutdown:", err);
      process.exit(1);
    }
    process.exit(0);
  });

  // Force exit if connections hang beyond 10s
  setTimeout(() => {
    console.error("Forced shutdown after timeout.");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
