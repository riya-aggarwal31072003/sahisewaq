import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";

// Importing models registers them with Mongoose
import "./models/Office.js";
import "./models/Service.js";
import "./models/Counter.js";
import "./models/User.js";
import "./models/Token.js";
import "./models/TokenSequence.js";
import "./models/Notification.js";

import authRoutes from "./routes/authRoutes.js";
import officeRoutes from "./routes/officeRoutes.js";
import serviceRoutes from "./routes/serviceRoutes.js";
import counterRoutes from "./routes/counterRoutes.js";
import tokenRoutes from "./routes/tokenRoutes.js";
import queueRoutes from "./routes/queueRoutes.js";
import staffRoutes from "./routes/staffRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

const app = express();
app.set("trust proxy", 1); // correct client IPs behind Render/Vercel proxies
app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",").map((s) => s.trim()) : true,
  })
);
app.use(express.json({ limit: "100kb" }));

const limiter = (limit, minutes, message) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.RATE_LIMIT_OFF === "true",
    message: { success: false, message },
  });

app.use("/api", limiter(1500, 15, "Too many requests. Please slow down and try again shortly."));
app.post("/api/auth/login", limiter(20, 15, "Too many login attempts. Please try again in 15 minutes."));
app.post("/api/tokens", limiter(60, 15, "Too many booking attempts. Please try again later."));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", app: "SahiSewaQ" });
});

app.use("/api/auth", authRoutes);
app.use("/api/offices", officeRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/counters", counterRoutes);
app.use("/api/tokens", tokenRoutes);
app.use("/api/queue", queueRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;