
import { Router } from "express";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { register, login, me, updateMe } from "../controllers/authController.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authMiddleware, me);
router.get("/me", authMiddleware, me);
router.patch("/me", authMiddleware, updateMe);

export default router;
