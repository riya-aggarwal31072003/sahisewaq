import express from "express";
import { login, getMe, registerUser, listUsers } from "../controllers/authController.js";
import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/login", login);
router.get("/me", protect, getMe);
router.post("/register", protect, authorize("admin"), registerUser);
router.get("/users", protect, authorize("admin"), listUsers);

export default router;