const express = require("express");
const healthRoutes = require("./health.routes");

const router = express.Router();

router.use("/health", healthRoutes);

// Future modular routers:
// router.use("/earth", earthRoutes);
// router.use("/nasa", nasaRoutes);
// router.use("/isro", isroRoutes);
// router.use("/ai", aiRoutes);

module.exports = router;
