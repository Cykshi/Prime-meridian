const express = require("express");
const hazardsController = require("../controllers/hazards.controller");

const router = express.Router();

router.get("/volcanoes", hazardsController.listActiveVolcanoes);
router.get("/earthquakes", hazardsController.listRecentEarthquakes);
router.get("/details", hazardsController.getHazardDetails);

module.exports = router;
