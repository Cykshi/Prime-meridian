const hazardsService = require("../services/hazards.service");

async function listActiveVolcanoes(req, res, next) {
  try {
    const result = await hazardsService.getActiveVolcanoes();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listActiveWildfires(req, res, next) {
  try {
    const result = await hazardsService.getActiveWildfires();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listActiveStorms(req, res, next) {
  try {
    const result = await hazardsService.getActiveStormsAndFloods();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listRecentEarthquakes(req, res, next) {
  try {
    const minMagnitude =
      req.query.minMagnitude !== undefined
        ? Number(req.query.minMagnitude)
        : 4.0;
    const days = req.query.days !== undefined ? Number(req.query.days) : 7;

    if (Number.isNaN(minMagnitude) || Number.isNaN(days)) {
      const error = new Error(
        "Query parameters 'minMagnitude' and 'days' must be valid numbers."
      );
      error.statusCode = 400;
      return next(error);
    }

    const result = await hazardsService.getRecentEarthquakes({
      minMagnitude,
      days,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function getHazardDetails(req, res, next) {
  try {
    const title = String(req.query.title || "").trim();
    if (!title || title.length > 200) {
      const error = new Error(
        "Query parameter 'title' is required and must be under 200 characters."
      );
      error.statusCode = 400;
      return next(error);
    }

    const category = String(req.query.category || "hazards").trim();
    const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
    const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;

    const result = await hazardsService.getEventDetails({
      title,
      category,
      lat,
      lng,
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listActiveVolcanoes,
  listActiveWildfires,
  listActiveStorms,
  listRecentEarthquakes,
  getHazardDetails,
};
