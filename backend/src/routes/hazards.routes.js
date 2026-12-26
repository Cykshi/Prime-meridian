const express = require("express");
const hazardsController = require("../controllers/hazards.controller");

const router = express.Router();

router.get("/volcanoes", hazardsController.listActiveVolcanoes);
router.get("/wildfires", hazardsController.listActiveWildfires);
router.get("/storms", hazardsController.listActiveStorms);
router.get("/earthquakes", hazardsController.listRecentEarthquakes);
router.get("/details", hazardsController.getHazardDetails);

module.exports = router;
