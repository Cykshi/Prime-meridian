const express = require("express");
const healthRoutes = require("./health.routes");
const hazardsRoutes = require("./hazards.routes");
const atmosphereRoutes = require("./atmosphere.routes");
const spaceRoutes = require("./space.routes");

const router = express.Router();

router.use("/health", healthRoutes);
router.use("/hazards", hazardsRoutes);
router.use("/atmosphere", atmosphereRoutes);
router.use("/space", spaceRoutes);

// Future modular routers:
// router.use("/earth", earthRoutes);
// router.use("/nasa", nasaRoutes);
// router.use("/isro", isroRoutes);
// router.use("/ai", aiRoutes);

module.exports = router;
