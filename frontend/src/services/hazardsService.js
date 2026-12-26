import { apiRequest } from "./apiClient";

export function fetchActiveVolcanoes(signal) {
  return apiRequest("/hazards/volcanoes", { signal });
}

export function getActiveWildfires(signal) {
  return apiRequest("/hazards/wildfires", { signal });
}

export function getActiveStorms(signal) {
  return apiRequest("/hazards/storms", { signal });
}

export function fetchRecentEarthquakes(
  { minMagnitude = 4.0, days = 7 } = {},
  signal
) {
  const params = new URLSearchParams({
    minMagnitude: String(minMagnitude),
    days: String(days),
  });
  return apiRequest(`/hazards/earthquakes?${params.toString()}`, { signal });
}

export function getHazardDetails(event, signal) {
  const params = new URLSearchParams({
    title: event.title || "",
    category: event.category || "hazards",
  });
  if (typeof event.lat === "number") params.set("lat", String(event.lat));
  if (typeof event.lng === "number") params.set("lng", String(event.lng));

  return apiRequest(`/hazards/details?${params.toString()}`, { signal });
}
