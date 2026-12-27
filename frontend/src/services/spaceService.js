import { apiRequest } from "./apiClient";

export function fetchIssPosition(signal) {
  return apiRequest("/space/iss", { signal });
}

export function fetchIssOrbit(signal) {
  return apiRequest("/space/iss/orbit", { signal });
}

export function fetchNearEarthObjects(signal) {
  return apiRequest("/space/asteroids", { signal });
}
