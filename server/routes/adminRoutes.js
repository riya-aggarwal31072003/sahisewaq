import express from "express";
import { monitor } from "../controllers/adminController.js";
import { reports, recentNotifications } from "../controllers/reportController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, authorize("admin"));

router.get("/monitor", monitor);
router.get("/reports", reports);
router.get("/notifications", recentNotifications);

export default router;