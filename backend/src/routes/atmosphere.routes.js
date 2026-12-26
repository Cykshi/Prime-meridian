const express = require("express");
const atmosphereController = require("../controllers/atmosphere.controller");

const router = express.Router();

router.get("/weather", atmosphereController.listWeather);
router.get("/air-quality", atmosphereController.listAirQuality);
router.get("/precipitation", atmosphereController.listPrecipitation);
router.get("/wind-grid", atmosphereController.getWindGrid);

module.exports = router;
