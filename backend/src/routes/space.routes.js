const express = require("express");
const spaceController = require("../controllers/space.controller");

const router = express.Router();

router.get("/iss", spaceController.getIss);
router.get("/iss/orbit", spaceController.getIssOrbit);
router.get("/asteroids", spaceController.listAsteroids);
router.get("/tles", spaceController.listTles);
router.get("/earth-catalog", spaceController.listEarthCatalog);

module.exports = router;
