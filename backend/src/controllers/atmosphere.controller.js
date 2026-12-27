const atmosphereService = require("../services/atmosphere.service");

async function listWeather(req, res, next) {
  try {
    const result = await atmosphereService.getGlobalWeather();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listAirQuality(req, res, next) {
  try {
    const result = await atmosphereService.getGlobalAirQuality();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listPrecipitation(req, res, next) {
  try {
    const result = await atmosphereService.getGlobalPrecipitation();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getWindGrid(req, res, next) {
  try {
    const result = await atmosphereService.getGlobalWindGrid();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listWeather,
  listAirQuality,
  listPrecipitation,
  getWindGrid,
};
