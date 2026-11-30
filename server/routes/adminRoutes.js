import express from "express";
import { monitor } from "../controllers/adminController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/monitor", protect, authorize("admin"), monitor);

export default router;