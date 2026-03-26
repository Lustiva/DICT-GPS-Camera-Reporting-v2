const express = require("express");
const path = require("path");
const cors = require("cors");
const morgan = require("morgan");
const authRoutes = require("./routes/authRoutes");
const reportRoutes = require("./routes/reportRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const app = express();

// Make Express honor X-Forwarded-* headers when behind a reverse proxy/CDN.
// Set TRUST_PROXY=0 to disable forwarded header trust (direct LAN access).
const tp = process.env.TRUST_PROXY;
if (tp === "0" || tp === "false") {
  app.set("trust proxy", false);
} else if (tp && /^\\d+$/.test(tp)) {
  app.set("trust proxy", Number(tp));
} else {
  app.set("trust proxy", 1);
}

// CORS Configuration - Allow all origins for easier team development
// Set ALLOW_ALL_ORIGINS=true in .env to bypass origin checking
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/auth", authRoutes);
app.use("/reports", reportRoutes);
app.use("/admin", adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
