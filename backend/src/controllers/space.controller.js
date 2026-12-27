const spaceService = require("../services/space.service");

async function getIss(req, res, next) {
  try {
    const result = await spaceService.getIssPosition();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getIssOrbit(req, res, next) {
  try {
    const result = await spaceService.getIssOrbit();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listAsteroids(req, res, next) {
  try {
    const result = await spaceService.getNearEarthObjects();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listTles(req, res, next) {
  try {
    const result = await spaceService.getTrackedTles();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listEarthCatalog(req, res, next) {
  try {
    const result = await spaceService.getEarthOrbitalCatalog();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function listDiscoveries(req, res, next) {
  try {
    const result = await spaceService.getScienceDiscoveries();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getIss,
  getIssOrbit,
  listAsteroids,
  listTles,
  listEarthCatalog,
  listDiscoveries,
};
