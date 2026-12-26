const axios = require("axios");

const httpClient = axios.create({
  timeout: 10000,
  headers: {
    Accept: "application/json",
    "User-Agent": "PrimeMeridianEdu/1.0",
  },
});

function createUpstreamError(serviceName, err) {
  const status = err?.response?.status;
  const isTimeout = err?.code === "ECONNABORTED";
  const error = new Error(
    isTimeout
      ? `${serviceName} request timed out after 10s.`
      : status
        ? `${serviceName} responded with HTTP ${status}.`
        : `Unable to reach ${serviceName}.`
  );
  error.name = "UpstreamServiceError";
  error.statusCode = isTimeout ? 504 : 502;
  return error;
}

module.exports = {
  httpClient,
  createUpstreamError,
};
